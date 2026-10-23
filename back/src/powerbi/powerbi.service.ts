import {
  BadGatewayException,
  ForbiddenException,
  HttpException,
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';
import { resolveMicrosoftTenantId } from '../microsoft-tenant';

const PBI_API_BASE = 'https://api.powerbi.com/v1.0/myorg';

/**
 * Scope Power BI demandé lors du swap refresh-token → access-token.
 * `offline_access` pour récupérer un nouveau refresh token (rotation Entra).
 * Entra v2 émet un token PAR ressource : impossible de réutiliser le token
 * Graph caché par Better Auth, il faut faire un swap explicite.
 */
const PBI_TOKEN_SCOPE =
  'https://analysis.windows.net/powerbi/api/Report.Read.All offline_access';

export const POWER_BI_MICROSOFT_REQUIRED = 'POWER_BI_MICROSOFT_REQUIRED';
export const POWER_BI_CONSENT_REQUIRED = 'POWER_BI_CONSENT_REQUIRED';

type EntraTokenResponse = {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  scope?: string;
  token_type?: string;
  error?: string;
  error_description?: string;
};

type NodeHeaders = Record<string, string | string[] | undefined>;

type PowerBiReportResponse = {
  id: string;
  embedUrl: string;
};

type PowerBiErrorPayload = {
  error?: {
    code?: string;
    message?: string;
    'pbi.error'?: { code?: string };
  };
};

export type VasEmbedResponse = {
  accessToken: string;
  embedUrl: string;
  reportId: string;
  expiration?: string;
};

/**
 * Mappe un code d'erreur Power BI vers un message orienté utilisateur /
 * admin métier (accès workspace, licence, consentement).
 */
function explainPowerBiError(
  status: number,
  pbiCode: string | null,
): { hint: string; detail: string } {
  if (status === 401 || status === 403) {
    return {
      hint: 'Votre compte Microsoft n’a pas (encore) accès à ce rapport Power BI.',
      detail:
        '1) Cliquez sur « Se connecter avec Microsoft » pour rafraîchir vos permissions — les scopes Power BI viennent peut-être d’être ajoutés à votre session. ' +
        '2) Sinon : vérifiez avec un admin que vous êtes membre du workspace contenant le rapport VAS et que vous disposez d’une licence Power BI (Pro, PPU, ou workspace en capacité Premium / Fabric).',
    };
  }
  if (status === 404) {
    return {
      hint: 'Rapport ou workspace introuvable.',
      detail:
        'L’administrateur doit vérifier PBI_GROUP_ID et PBI_REPORT_ID dans la configuration serveur.',
    };
  }
  return {
    hint: `Erreur Power BI ${status}${pbiCode ? ` (${pbiCode})` : ''}.`,
    detail: 'Voir les logs serveur pour le détail technique.',
  };
}

@Injectable()
export class PowerbiService {
  private readonly logger = new Logger(PowerbiService.name);

  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
  ) {}

  private getReportConfig(): { groupId: string; reportId: string } {
    const groupId = this.config.get<string>('PBI_GROUP_ID')?.trim();
    const reportId = this.config.get<string>('PBI_REPORT_ID')?.trim();

    if (!groupId || !reportId) {
      throw new InternalServerErrorException(
        'Configuration Power BI incomplète (PBI_GROUP_ID, PBI_REPORT_ID).',
      );
    }

    return { groupId, reportId };
  }

  private throwMicrosoftRequired(message?: string): never {
    throw new ForbiddenException({
      statusCode: 403,
      error: 'Forbidden',
      code: POWER_BI_MICROSOFT_REQUIRED,
      message:
        message ??
        'Le rapport Power BI nécessite une connexion avec Microsoft. Utilisez « Se connecter avec Microsoft ».',
    });
  }

  private throwConsentRequired(): never {
    throw new ForbiddenException({
      statusCode: 403,
      error: 'Forbidden',
      code: POWER_BI_CONSENT_REQUIRED,
      message:
        'Les permissions Power BI n’ont pas encore été accordées. Déconnectez-vous puis reconnectez-vous avec Microsoft.',
    });
  }

  /**
   * Échange le refresh token Microsoft stocké en base contre un access token
   * **ciblant l'API Power BI** (audience `https://analysis.windows.net/powerbi/api`).
   *
   * Pourquoi pas `auth.api.getAccessToken` de Better Auth ?
   * - Better Auth 1.6.9 ne permet pas de spécifier des scopes à l'appel ;
   * - il refresh donc avec les scopes OIDC par défaut → Entra renvoie un token
   *   Microsoft Graph (aud `00000003-...`), refusé 403 par api.powerbi.com.
   *
   * Entra v2 émet un token PAR ressource, mais le refresh token reste
   * réutilisable pour toute ressource déjà consentie par l'utilisateur. On
   * fait donc un swap explicite avec `scope=...powerbi.../Report.Read.All`.
   *
   * Public pour le controller debug (`PowerbiDebugController`).
   *
   * @param _reqHeaders kept for signature compat (plus utilisé)
   */
  async fetchUserMicrosoftAccessToken(
    userId: string,
    _reqHeaders: NodeHeaders,
  ): Promise<{ accessToken: string; expiresAt?: Date }> {
    const microsoftAccount = await this.prisma.account.findFirst({
      where: { userId, providerId: 'microsoft' },
    });
    if (!microsoftAccount) {
      this.throwMicrosoftRequired();
    }

    const refreshToken = microsoftAccount.refreshToken;
    if (!refreshToken) {
      this.logger.warn(
        `Aucun refresh_token Microsoft stocké pour userId=${userId} → reconnexion requise.`,
      );
      this.throwConsentRequired();
    }

    const clientId = this.config.get<string>('MICROSOFT_CLIENT_ID')?.trim();
    const clientSecret = this.config
      .get<string>('MICROSOFT_CLIENT_SECRET')
      ?.trim();
    if (!clientId || !clientSecret) {
      throw new InternalServerErrorException(
        'Configuration SSO Microsoft incomplète (MICROSOFT_CLIENT_ID / MICROSOFT_CLIENT_SECRET).',
      );
    }
    const tenantId = resolveMicrosoftTenantId({
      MICROSOFT_TENANT_ID: this.config.get<string>('MICROSOFT_TENANT_ID'),
      MICROSOFT_ALLOW_ANY_TENANT: this.config.get<string>(
        'MICROSOFT_ALLOW_ANY_TENANT',
      ),
    });
    const authority =
      this.config.get<string>('MICROSOFT_AUTHORITY')?.trim() ||
      'https://login.microsoftonline.com';

    const tokenUrl = `${authority}/${tenantId}/oauth2/v2.0/token`;
    const formBody = new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
      scope: PBI_TOKEN_SCOPE,
    });

    let res: Response;
    try {
      res = await fetch(tokenUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: formBody.toString(),
      });
    } catch (e) {
      this.logger.warn(`Entra token swap : erreur réseau (${String(e)})`);
      throw new BadGatewayException(
        'Impossible de joindre Microsoft Entra pour le swap de token Power BI.',
      );
    }

    const text = await res.text();
    let parsed: EntraTokenResponse = {};
    try {
      parsed = JSON.parse(text) as EntraTokenResponse;
    } catch {
      /* parsed reste vide */
    }

    if (!res.ok || !parsed.access_token) {
      // invalid_grant / interaction_required / consent_required → refresh
      // token périmé ou ne couvrant pas le scope Power BI. L'utilisateur doit
      // se reconnecter (le bouton « Se connecter avec Microsoft » du front le
      // déclenche).
      this.logger.warn(
        `Entra token swap PBI échoué pour userId=${userId} (${res.status} ${parsed.error ?? ''}): ${parsed.error_description ?? text.slice(0, 200)}`,
      );
      this.throwConsentRequired();
    }

    // Rotation : Entra retourne souvent un NOUVEAU refresh token. On le
    // persiste pour que la prochaine demande de token PBI fonctionne aussi.
    if (parsed.refresh_token && parsed.refresh_token !== refreshToken) {
      await this.prisma.account
        .update({
          where: { id: microsoftAccount.id },
          data: { refreshToken: parsed.refresh_token },
        })
        .catch((e) => {
          this.logger.warn(
            `Rotation refresh_token échouée pour userId=${userId}: ${String(e)}`,
          );
        });
    }

    const expiresAt = parsed.expires_in
      ? new Date(Date.now() + parsed.expires_in * 1000)
      : undefined;

    return { accessToken: parsed.access_token, expiresAt };
  }

  private extractPbiErrorCode(text: string): string | null {
    try {
      const parsed = JSON.parse(text) as PowerBiErrorPayload;
      return parsed.error?.['pbi.error']?.code ?? parsed.error?.code ?? null;
    } catch {
      return null;
    }
  }

  private throwPowerBiError(status: number, body: string): never {
    const pbiCode = this.extractPbiErrorCode(body);
    const { hint, detail } = explainPowerBiError(status, pbiCode);
    const message = `${hint} ${detail}`.trim();
    // 424 (Failed Dependency) plutôt que 502 : Cloudflare intercepte les 502/504
    // d’origine et remplace la réponse par sa page HTML « Bad gateway », ce qui
    // masque le message applicatif. Les 4xx sont relayés tels quels.
    throw new HttpException(
      {
        statusCode: 424,
        error: 'Failed Dependency',
        message,
        powerBi: {
          step: 'getReport',
          status,
          code: pbiCode,
        },
      },
      424,
    );
  }

  private async powerBiGet<T>(path: string, aadToken: string): Promise<T> {
    const url = `${PBI_API_BASE}${path}`;
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${aadToken}`,
      },
    });

    const text = await res.text();
    if (!res.ok) {
      this.logger.warn(`Power BI GET ${path}: ${res.status} ${text}`);
      this.throwPowerBiError(res.status, text);
    }

    try {
      return JSON.parse(text) as T;
    } catch {
      throw new BadGatewayException('Réponse Power BI invalide.');
    }
  }

  async getVasEmbedConfig(
    userId: string,
    reqHeaders: NodeHeaders,
  ): Promise<VasEmbedResponse> {
    const { groupId, reportId } = this.getReportConfig();
    const { accessToken, expiresAt } = await this.fetchUserMicrosoftAccessToken(
      userId,
      reqHeaders,
    );

    const report = await this.powerBiGet<PowerBiReportResponse>(
      `/groups/${groupId}/reports/${reportId}`,
      accessToken,
    );

    if (!report.embedUrl) {
      throw new BadGatewayException(
        'URL d’intégration du rapport Power BI absente.',
      );
    }

    return {
      accessToken,
      embedUrl: report.embedUrl,
      reportId,
      ...(expiresAt ? { expiration: expiresAt.toISOString() } : {}),
    };
  }
}

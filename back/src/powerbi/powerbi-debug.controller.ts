import {
  Controller,
  Get,
  Logger,
  NotFoundException,
  Req,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';
import { AuthScopeService } from '../auth-scope/auth-scope.service';
import { PowerbiService } from './powerbi.service';

const PBI_API_BASE = 'https://api.powerbi.com/v1.0/myorg';

type JwtClaims = {
  aud?: string;
  scp?: string;
  roles?: string[];
  upn?: string;
  unique_name?: string;
  oid?: string;
  tid?: string;
  iss?: string;
  appid?: string;
  exp?: number;
  iat?: number;
};

type ProbeResult = {
  status: number;
  ok: boolean;
  body?: unknown;
};

/**
 * Endpoint de diagnostic Power BI — DÉSACTIVÉ par défaut.
 *
 * Activation : `PBI_DEBUG_TOKEN=1` dans `back/.env` (jamais en prod), puis
 * appeler depuis le navigateur connecté SSO :
 *   GET https://vas-staging.comexposium.com/api/powerbi/_debug/token
 *
 * Retourne les claims du JWT délégué effectivement envoyé à Power BI
 * (`aud`, `scp`, `upn`, `tid`, `exp`) + le résultat des probes
 * `/myorg/groups` et `/myorg/groups/{groupId}/reports/{reportId}` + une
 * analyse texte (`diagnosis`) pour trancher entre scope manquant,
 * workspace non accessible, ou licence absente.
 *
 * À retirer (ou laisser disabled) une fois le diagnostic terminé.
 */
@Controller('api/powerbi/_debug')
export class PowerbiDebugController {
  private readonly logger = new Logger(PowerbiDebugController.name);

  constructor(
    private readonly config: ConfigService,
    private readonly authScopeService: AuthScopeService,
    private readonly powerbiService: PowerbiService,
  ) {}

  @Get('token')
  async token(@Req() req: Request) {
    if (this.config.get<string>('PBI_DEBUG_TOKEN')?.trim() !== '1') {
      throw new NotFoundException();
    }

    const scope = await this.authScopeService.resolveScope(req.headers);
    if (!scope) {
      throw new UnauthorizedException('Authentification requise');
    }

    const { accessToken, expiresAt } =
      await this.powerbiService.fetchUserMicrosoftAccessToken(
        scope.user.id,
        req.headers,
      );

    const claims = decodeJwtClaims(accessToken);
    const groupId = this.config.get<string>('PBI_GROUP_ID')?.trim() ?? '';
    const reportId = this.config.get<string>('PBI_REPORT_ID')?.trim() ?? '';

    const [groupsProbe, reportProbe] = await Promise.all([
      probe(`${PBI_API_BASE}/groups`, accessToken),
      groupId && reportId
        ? probe(
            `${PBI_API_BASE}/groups/${groupId}/reports/${reportId}`,
            accessToken,
          )
        : Promise.resolve<ProbeResult>({
            status: 0,
            ok: false,
            body: 'PBI_GROUP_ID / PBI_REPORT_ID absents en config serveur.',
          }),
    ]);

    const visibleGroups = extractGroups(groupsProbe.body);
    const workspaceVisible = visibleGroups
      ? visibleGroups.some((g) => g.id === groupId)
      : null;

    this.logger.warn(
      `[DEBUG-PBI] user=${scope.user.email} groupsStatus=${groupsProbe.status} reportStatus=${reportProbe.status}`,
    );

    return {
      user: { id: scope.user.id, email: scope.user.email },
      config: { groupId, reportId },
      token: {
        length: accessToken.length,
        expiresAt: expiresAt?.toISOString() ?? null,
        claims,
      },
      probes: {
        listGroups: {
          status: groupsProbe.status,
          visibleWorkspaces: visibleGroups?.length ?? null,
          targetWorkspaceVisible: workspaceVisible,
        },
        getReport: {
          status: reportProbe.status,
          body: reportProbe.body,
        },
      },
      diagnosis: diagnose({
        claims,
        groupsStatus: groupsProbe.status,
        reportStatus: reportProbe.status,
        workspaceVisible,
      }),
    };
  }
}

function decodeJwtClaims(token: string): JwtClaims | { error: string } {
  const parts = token.split('.');
  if (parts.length !== 3) {
    return { error: 'Token n’est pas un JWT à 3 segments (peut-être opaque).' };
  }
  try {
    const payload = Buffer.from(parts[1], 'base64url').toString('utf8');
    const j = JSON.parse(payload) as JwtClaims;
    return {
      aud: j.aud,
      scp: j.scp,
      roles: j.roles,
      upn: j.upn,
      unique_name: j.unique_name,
      oid: j.oid,
      tid: j.tid,
      iss: j.iss,
      appid: j.appid,
      exp: j.exp,
      iat: j.iat,
    };
  } catch (e) {
    return { error: `Décodage JWT impossible : ${String(e)}` };
  }
}

async function probe(url: string, token: string): Promise<ProbeResult> {
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const text = await res.text();
  let body: unknown = text;
  try {
    body = JSON.parse(text);
  } catch {
    /* keep raw text */
  }
  return { status: res.status, ok: res.ok, body };
}

function extractGroups(
  body: unknown,
): Array<{ id: string; name?: string }> | null {
  if (!body || typeof body !== 'object') return null;
  const value = (body as { value?: unknown }).value;
  if (!Array.isArray(value)) return null;
  return value
    .filter((v): v is { id: string; name?: string } =>
      Boolean(
        v &&
        typeof v === 'object' &&
        typeof (v as { id?: unknown }).id === 'string',
      ),
    )
    .map((g) => ({ id: g.id, name: g.name }));
}

function diagnose(args: {
  claims: JwtClaims | { error: string };
  groupsStatus: number;
  reportStatus: number;
  workspaceVisible: boolean | null;
}): string[] {
  const out: string[] = [];

  if ('error' in args.claims) {
    out.push(`KO: ${args.claims.error}`);
    return out;
  }

  const c = args.claims;
  const aud = typeof c.aud === 'string' ? c.aud : '';
  const isPbiAud =
    aud === 'https://analysis.windows.net/powerbi/api' ||
    aud === '00000009-0000-0000-c000-000000000000' ||
    aud.startsWith('https://analysis.windows.net/powerbi/api');
  out.push(
    isPbiAud
      ? `OK: aud="${aud}" cible bien l'API Power BI.`
      : `KO: aud="${aud}" ≠ Power BI. Token pour une autre API (Graph ?) → refresh sans scope PBI ; reconnexion Microsoft requise.`,
  );

  const scp = typeof c.scp === 'string' ? c.scp : '';
  out.push(
    /\bReport\.Read(\.All)?\b/.test(scp)
      ? `OK: scp contient Report.Read.All (scp="${scp}").`
      : `KO: scp="${scp}" ne contient pas Report.Read.All → reconnexion Microsoft, ou admin consent manquant sur l'App Registration.`,
  );

  // /myorg/groups exige Workspace.Read.All ; avec seulement Report.Read.All
  // il renvoie légitimement 401/403, ce n'est PAS un signal d'erreur si le
  // GET report direct passe (cas nominal de notre flux embed).
  if (args.groupsStatus === 200) {
    if (args.workspaceVisible === false) {
      out.push(
        `KO: workspace cible non visible dans /myorg/groups → utilisateur pas membre du workspace, OU workspace sans capacité Premium/Fabric et utilisateur sans licence Pro/PPU.`,
      );
    } else if (args.workspaceVisible === true) {
      out.push(`OK: workspace cible visible par l'utilisateur.`);
    } else {
      out.push(`INFO: PBI_GROUP_ID non défini, impossible de comparer.`);
    }
  } else if (args.reportStatus === 200) {
    out.push(
      `INFO: /myorg/groups=${args.groupsStatus} (attendu, exige Workspace.Read.All que nous ne demandons pas).`,
    );
  } else {
    out.push(
      `KO: /myorg/groups a renvoyé ${args.groupsStatus} ET le GET report a échoué → token ou licence invalide globalement.`,
    );
  }

  if (args.reportStatus === 200) {
    out.push(`OK: GET report 200 → le rapport devrait s'afficher.`);
  } else if (args.reportStatus === 401 || args.reportStatus === 403) {
    out.push(
      `KO: GET report ${args.reportStatus} → accès refusé spécifiquement sur le rapport (item-level / workspace).`,
    );
  } else if (args.reportStatus === 404) {
    out.push(
      `KO: GET report 404 → PBI_GROUP_ID/PBI_REPORT_ID incorrects, ou rapport supprimé.`,
    );
  } else if (args.reportStatus !== 0) {
    out.push(
      `WARN: GET report ${args.reportStatus} (inattendu) → voir body dans probes.getReport.`,
    );
  }

  return out;
}

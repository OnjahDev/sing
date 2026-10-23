import { Injectable, Logger } from '@nestjs/common';
import { GaiaAuthService } from './gaia-auth.service';
import { buildGaiaServiceUrl } from './klipso.config';
import { describeUnparsableBody, parseGaiaBody } from './gaia-response';
import type { GaiaApiResponse, GaiaInstanceContext } from './klipso.types';

@Injectable()
export class GaiaClientService {
  private readonly logger = new Logger(GaiaClientService.name);

  constructor(private readonly auth: GaiaAuthService) {}

  async postJson<T>(
    ctx: GaiaInstanceContext,
    service: string,
    verb: string,
    body: unknown,
    fetchImpl: typeof fetch = fetch,
  ): Promise<T> {
    const authorization = this.auth.getAuthorizationHeader(ctx);
    const url = buildGaiaServiceUrl(ctx, service, verb);
    const headers = {
      Authorization: authorization,
      'Content-Type': 'application/json',
      'X-GAIA-EventId': ctx.eventId,
      'X-GAIA-ClientApp': process.env.KLIPSO_CLIENT_APP?.trim() || 'ApiWsBO',
    };

    this.logRequest(service, verb, url, headers, body);

    const res = await fetchImpl(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    });
    // Le corps est lu en texte d'abord : Gaia répond 401 avec un corps VIDE, et un
    // `res.json()` direct lève alors « Unexpected end of JSON input », ce qui efface le
    // code HTTP et rend l'erreur indiagnosticable. Même chose pour une page d'erreur
    // HTML renvoyée par un proxy en amont.
    const raw = await res.text();
    const json = parseGaiaBody<T>(raw);
    if (!res.ok) {
      throw new Error(
        `Appel Gaia ${service}/${verb} échoué (${res.status} ${res.statusText}) : ${
          json
            ? formatGaiaError(json, res.statusText)
            : describeUnparsableBody(raw)
        }`,
      );
    }
    if (!json) {
      throw new Error(
        `Appel Gaia ${service}/${verb} : réponse ${res.status} illisible — ${describeUnparsableBody(raw)}`,
      );
    }
    if (json.isValid === false) {
      this.logger.warn(
        `Réponse Gaia ${service}/${verb} isValid=false : ${JSON.stringify(json)}`,
      );
      throw new Error(
        `Appel Gaia ${service}/${verb} invalide : ${formatGaiaError(json, 'erreur inconnue')}`,
      );
    }
    return (json.data ?? json) as T;
  }

  private logRequest(
    service: string,
    verb: string,
    url: string,
    headers: Record<string, string>,
    body: unknown,
  ): void {
    const safeHeaders = { ...headers };
    if (safeHeaders.Authorization) {
      const [scheme] = safeHeaders.Authorization.split(' ');
      safeHeaders.Authorization = `${scheme ?? 'Authorization'} <masqué>`;
    }
    this.logger.log(
      [
        `Appel Klipso Gaia ${service}/${verb}`,
        `POST ${url}`,
        `Headers: ${JSON.stringify(safeHeaders, null, 2)}`,
        `Body: ${JSON.stringify(body, null, 2)}`,
      ].join('\n'),
    );
  }
}

function formatGaiaError(
  json: GaiaApiResponse<unknown>,
  fallback: string,
): string {
  const err = json.error as unknown;
  if (Array.isArray(err)) {
    const messages = err
      .map((item) => {
        if (item && typeof item === 'object' && 'message' in item) {
          const message = (item as { message?: unknown }).message;
          return typeof message === 'string' ? message : '';
        }
        return '';
      })
      .filter(Boolean);
    if (messages.length > 0) {
      return messages.join(' ; ');
    }
  }
  if (
    err &&
    typeof err === 'object' &&
    'message' in err &&
    typeof (err as { message?: unknown }).message === 'string'
  ) {
    return (err as { message: string }).message;
  }
  return fallback;
}

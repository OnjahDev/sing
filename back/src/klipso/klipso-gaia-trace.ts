import type { Logger } from '@nestjs/common';
import { buildGaiaServiceUrl } from './klipso.config';
import type { GaiaInstanceContext, GaiaPlannedCall } from './klipso.types';

/**
 * Le jeton de session n'apparaît jamais dans la trace. L'authentification Gaia est
 * exclusivement Basic, sans appel préalable : la trace ne comporte donc que les
 * appels métier.
 */
const AUTHORIZATION_PLACEHOLDER = 'Basic <jeton session>';

export function buildGaiaPostTraceCall(params: {
  ctx: GaiaInstanceContext;
  step: number;
  name: string;
  service: string;
  verb: string;
  clientApp: string;
  body: unknown;
  note?: string;
}): GaiaPlannedCall {
  return {
    step: params.step,
    name: params.name,
    method: 'POST',
    url: buildGaiaServiceUrl(params.ctx, params.service, params.verb),
    headers: {
      Authorization: AUTHORIZATION_PLACEHOLDER,
      'Content-Type': 'application/json',
      'X-GAIA-EventId': params.ctx.eventId,
      'X-GAIA-ClientApp': params.clientApp,
    },
    body: params.body,
    note: params.note,
  };
}

export function logKlipsoGaiaTrace(
  logger: Logger,
  reason: string,
  calls: GaiaPlannedCall[],
): void {
  logger.log(
    `Klipso export — trace dry-run (${reason}) — ${calls.length} appel(s) Gaia planifié(s)`,
  );
  for (const call of calls) {
    const lines = [
      `[${call.step}] ${call.name}`,
      `POST ${call.url}`,
      `Headers: ${JSON.stringify(call.headers, null, 2)}`,
      `Body: ${JSON.stringify(call.body, null, 2)}`,
    ];
    if (call.note) {
      lines.push(`Note: ${call.note}`);
    }
    logger.log(lines.join('\n'));
  }
}

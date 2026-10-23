/**
 * Helpers legacy pour scripts CLI sans injection NestJS.
 * En runtime GraphQL, préférer `SessionService.resolve(sessionId)`.
 *
 * Le libellé/slug de session par défaut vit dans `data-paths` (source unique du
 * littéral `FALLBACK_SESSION_LABEL`) ; on le réexporte ici pour ne pas casser
 * les imports historiques `from './current-datalake-session'`.
 */
import {
  defaultSessionLabelFromEnv,
  defaultSessionIdFromEnv,
} from './data-paths';

const FALLBACK_CODE_ANALYTIQUE = 'ASILMO26';

export { defaultSessionLabelFromEnv, defaultSessionIdFromEnv };

/** @deprecated Utiliser SessionService.resolve(sessionId).dataLakeSessionLabel */
export function currentDataLakeSession(): string {
  return defaultSessionLabelFromEnv();
}

/** @deprecated Utiliser SessionService.resolve(sessionId).codeAnalytique */
export function currentSessionCodeAnalytique(): string {
  return (
    process.env.COMEXPOSIUM_SESSION_CODE_ANALYTIQUE?.trim() ||
    FALLBACK_CODE_ANALYTIQUE
  );
}

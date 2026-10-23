import type { Exhibitor } from '@prisma/client';

/** Locale normalisée pour la génération du plan. */
export type OutputLocale = 'fr-FR' | 'en-GB';

/** Locale du brief d'appel (Brief 3) : français si pays exposant FR, sinon anglais. */
export function resolveCallBriefLocale(
  exhibitor: Pick<Exhibitor, 'country' | 'affiliatedCountry'>,
): OutputLocale {
  const code = (
    exhibitor.affiliatedCountry?.trim() ||
    exhibitor.country?.trim() ||
    ''
  ).toUpperCase();
  return code === 'FR' ? 'fr-FR' : 'en-GB';
}

/** Normalise une locale applicative vers fr-FR ou en-GB pour la génération du plan. */
export function resolveOutputLocale(locale?: string): OutputLocale {
  if (locale?.toLowerCase().startsWith('en')) {
    return 'en-GB';
  }
  return 'fr-FR';
}

/** Libellé lisible injecté dans les prompts via `{sortie.langue}`. */
export function formatOutputLanguageForPrompt(locale?: string): string {
  const code = resolveOutputLocale(locale);
  return code === 'en-GB' ? 'anglais (en-GB)' : 'français (fr-FR)';
}

/** Lit `Accept-Language` sur la requête HTTP GraphQL (si présent). */
export function localeFromHttpRequest(req: unknown): string | undefined {
  if (!req || typeof req !== 'object' || !('headers' in req)) {
    return undefined;
  }
  const headers = (
    req as { headers?: Record<string, string | string[] | undefined> }
  ).headers;
  const raw =
    headers?.['accept-language'] ?? headers?.['Accept-Language'] ?? undefined;
  const first = Array.isArray(raw) ? raw[0] : raw;
  return typeof first === 'string' ? first : undefined;
}

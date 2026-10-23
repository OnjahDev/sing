/**
 * Extraction des URLs http(s) d'un texte libre (markdown ou prose).
 *
 * Sert à compléter les candidats de la Phase 1 : en plus des références
 * structurées (`tool_reference`), on récupère les URLs citées dans le texte du
 * brouillon rédigé par le modèle, au cas où certaines n'apparaîtraient pas comme
 * références.
 */

const URL_REGEX = /https?:\/\/[^\s)<>"'`]+/gi;

/** Ponctuation de fin à retirer (cas markdown `(url)` ou phrase « …url. »). */
const TRAILING_PUNCTUATION = /[.,;:!?)\]]+$/;

export function extractHttpUrls(text: string | null | undefined): string[] {
  if (!text) {
    return [];
  }
  const matches = text.match(URL_REGEX) ?? [];
  return matches.map((url) => url.replace(TRAILING_PUNCTUATION, ''));
}

/** Déduplique en préservant l'ordre de première apparition. */
export function uniqueStrings(values: ReadonlyArray<string>): string[] {
  return [...new Set(values)];
}

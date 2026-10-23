/** Extrait la première année sur 4 chiffres d’un libellé de session lake. */
export function extractSessionYear(sessionLabel: string): number | null {
  const match = sessionLabel.match(/(\d{4})/);
  if (!match) {
    return null;
  }
  const year = Number.parseInt(match[1], 10);
  return Number.isFinite(year) ? year : null;
}

/** Nom de salon sans l’année finale (ex. « SILMO PARIS 2026 » → « SILMO PARIS »). */
export function parseSalonNameFromSessionLabel(sessionLabel: string): string {
  const trimmed = sessionLabel.trim();
  const withoutYear = trimmed.replace(/\s+\d{4}\s*$/, '').trim();
  return withoutYear.length > 0 ? withoutYear : trimmed;
}

export function isSessionYearCurrentOrFuture(
  sessionLabel: string,
  referenceYear = new Date().getFullYear(),
): boolean {
  const year = extractSessionYear(sessionLabel);
  return year != null && year >= referenceYear;
}

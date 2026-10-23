/**
 * Ratio d’évolution du CA entre deux montants (chaînes décimales GraphQL).
 * @returns ratio (ex. 0.34 pour +34 %) ou `null` si non calculable.
 */
export function sessionRevenueVariationRatio(
  currentHt: string,
  previousHt: string,
): number | null {
  const current = Number(currentHt);
  const previous = Number(previousHt);
  if (Number.isNaN(current) || Number.isNaN(previous) || previous === 0) {
    return null;
  }
  return (current - previous) / previous;
}

export function formatRevenueVariationPercent(
  ratio: number,
  locale: string,
): string {
  return new Intl.NumberFormat(locale, {
    style: "percent",
    maximumFractionDigits: 1,
    signDisplay: "exceptZero",
  }).format(ratio);
}

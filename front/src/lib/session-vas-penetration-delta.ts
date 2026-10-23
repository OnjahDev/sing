/**
 * Écart de taux de pénétration en **points de pourcentage**
 * (différence des ratios 0–1, exprimée en « pts »).
 */
export function penetrationPointsDelta(
  currentRateStr: string,
  previousRateStr: string,
): number | null {
  const c = Number(currentRateStr);
  const p = Number(previousRateStr);
  if (Number.isNaN(c) || Number.isNaN(p)) {
    return null;
  }
  return (c - p) * 100;
}

export function formatPenetrationPointsDeltaLabel(
  deltaPts: number,
  locale: string,
  pointsSuffix: string,
): string {
  const num = new Intl.NumberFormat(locale, {
    maximumFractionDigits: 1,
    signDisplay: "exceptZero",
  }).format(deltaPts);
  return `${num}${pointsSuffix}`;
}

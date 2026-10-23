/** Affiche un ratio 0–1 issu du back comme pourcentage localisé. */
export function formatPenetrationPercentLabel(
  rateStr: string,
  locale: string,
): string {
  const n = Number(rateStr);
  if (Number.isNaN(n)) {
    return "—";
  }
  return new Intl.NumberFormat(locale, {
    style: "percent",
    maximumFractionDigits: 1,
  }).format(n);
}

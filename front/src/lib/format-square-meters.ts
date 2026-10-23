/** Affiche une surface en m² à partir d’un décimal sérialisé (GraphQL). */
export function formatSquareMetersFromDecimalString(
  value: string,
  locale: string,
): string {
  const n = Number(value);
  if (!Number.isFinite(n)) {
    return "—";
  }
  return `${n.toLocaleString(locale, { maximumFractionDigits: 2 })} m²`;
}

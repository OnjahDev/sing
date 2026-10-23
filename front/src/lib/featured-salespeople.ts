/** Commerciaux mis en avant sur la page Équipe commerciale (couleur d'avatar fixe). */
export const FEATURED_SALESPERSON_EMAILS = [
  "bettina.lancereau@comexposium.com",
  "fabrice.esso@comexposium.com",
] as const;

export type FeaturedSalespersonEmail =
  (typeof FEATURED_SALESPERSON_EMAILS)[number];

export function normalizeSalespersonEmail(
  email: string | null | undefined,
): string {
  return (email ?? "").trim().toLowerCase();
}

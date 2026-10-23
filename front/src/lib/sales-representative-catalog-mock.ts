/**
 * Agrégats mock déterministes pour la carte commercial du catalogue (CA attendu).
 */

export function pseudo01(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 2 ** 32;
}

export type SalesRepresentativeCatalogMock = {
  expectedRevenueEur: number;
};

export function getSalesRepresentativeCatalogMock(
  salespersonId: string,
): SalesRepresentativeCatalogMock {
  const expectedRevenueEur =
    18_000 + Math.round(pseudo01(`${salespersonId}:rev`) * 420_000);

  return { expectedRevenueEur };
}

/**
 * Pourcentages mock pour la colonne « Score » de la liste produits recommandés.
 * Déterministes (même entrée → même valeur), strictement décroissants avec le rang.
 * Aligné sur front/src/lib/mock-exhibitor-scored-product-percent.ts
 */

function pseudo01(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 2 ** 32;
}

export function mockOrderedScorePercentsByRank(
  edges: ReadonlyArray<{ rank: number; product: { id: string } }>,
  exhibitorId: string,
): Map<number, number> {
  if (edges.length === 0) {
    return new Map();
  }
  const sorted = [...edges].sort((a, b) => a.rank - b.rank);
  const map = new Map<number, number>();

  let ceiling = 97.2 + pseudo01(`${exhibitorId}:mockScoreHead`) * 2.6;
  ceiling = Math.round(ceiling * 10) / 10;

  for (let i = 0; i < sorted.length; i++) {
    const e = sorted[i];
    const assigned = Math.round(ceiling * 10) / 10;
    map.set(e.rank, assigned);
    if (i < sorted.length - 1) {
      const drop =
        0.5 + pseudo01(`${exhibitorId}|${e.rank}|${e.product.id}|${i}`) * 4.5;
      ceiling = assigned - drop;
      ceiling = Math.max(ceiling, 3.2);
    }
  }

  return map;
}

export function formatMockScorePercent(locale: string, value: number): string {
  const n = new Intl.NumberFormat(locale, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(value);
  return `${n}\u00A0%`;
}

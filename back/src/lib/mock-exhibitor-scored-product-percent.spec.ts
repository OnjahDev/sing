import {
  formatMockScorePercent,
  mockOrderedScorePercentsByRank,
} from './mock-exhibitor-scored-product-percent';

describe('mock-exhibitor-scored-product-percent', () => {
  const edges = [
    { rank: 1, product: { id: 'p1' } },
    { rank: 2, product: { id: 'p2' } },
    { rank: 3, product: { id: 'p3' } },
  ];

  it('produit des % déterministes et décroissants par rang', () => {
    const exhibitorId = 'C00106700';
    const map = mockOrderedScorePercentsByRank(edges, exhibitorId);
    const map2 = mockOrderedScorePercentsByRank(edges, exhibitorId);

    expect(map.size).toBe(3);
    expect(map.get(1)).toBe(map2.get(1));
    expect(map.get(1)!).toBeGreaterThan(map.get(2)!);
    expect(map.get(2)!).toBeGreaterThan(map.get(3)!);
    expect(map.get(1)!).toBeGreaterThanOrEqual(97.2);
    expect(map.get(1)!).toBeLessThanOrEqual(99.8);
  });

  it('formate le pourcentage selon la locale', () => {
    expect(formatMockScorePercent('en', 97.2)).toMatch(/97\.2/);
    expect(formatMockScorePercent('fr', 97.2)).toMatch(/97,2/);
  });
});

import { buildRecommendedProductsDescriptionContent } from './recommended-products-description-lines';

describe('buildRecommendedProductsDescriptionContent', () => {
  it('trie par score décroissant et localise les libellés', () => {
    const content = buildRecommendedProductsDescriptionContent({
      exhibitorCompanyName: 'ACME',
      salesRepEmail: 'rep@example.com',
      locale: 'en',
      maxScore: 10,
      products: [
        {
          productId: 'p2',
          score: 3,
          nameFr: 'Produit B',
          nameEn: 'Product B',
        },
        {
          productId: 'p1',
          score: 9,
          nameFr: 'Produit A',
          nameEn: 'Product A',
        },
      ],
    });

    expect(content.title).toBe('Recommended Products:');
    expect(content.lines).toHaveLength(2);
    expect(content.lines[0]?.name).toBe('Product A');
    expect(content.lines[1]?.name).toBe('Product B');
    expect(content.lines[0]?.scoreLabel).toBe('90.0\u00A0%');
  });
});

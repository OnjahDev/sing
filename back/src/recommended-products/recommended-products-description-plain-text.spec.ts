import { buildRecommendedProductsDescriptionPlainText } from './recommended-products-description-plain-text';

describe('buildRecommendedProductsDescriptionPlainText', () => {
  const baseParams = {
    exhibitorCompanyName: 'ACME',
    salesRepEmail: 'rep@example.com',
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
  };

  it('génère une liste numérotée sans balises HTML', () => {
    const text = buildRecommendedProductsDescriptionPlainText({
      ...baseParams,
      locale: 'fr',
    });
    expect(text).toMatch(/^Produits recommandés :\n/);
    expect(text).toContain('1. Produit A');
    expect(text).toContain('2. Produit B');
    expect(text).not.toContain('<');
  });
});

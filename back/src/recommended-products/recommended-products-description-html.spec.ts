import { buildRecommendedProductsDescriptionHtml } from './recommended-products-description-html';

describe('buildRecommendedProductsDescriptionHtml', () => {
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

  it('génère une liste ordonnée par score décroissant', () => {
    const html = buildRecommendedProductsDescriptionHtml({
      ...baseParams,
      locale: 'en',
    });
    expect(html).toContain('<p>Recommended Products:</p>');
    expect(html).toContain('<ol>');
    const idxA = html.indexOf('Product A');
    const idxB = html.indexOf('Product B');
    expect(idxA).toBeGreaterThan(-1);
    expect(idxB).toBeGreaterThan(idxA);
  });

  it('échappe les caractères HTML dans les noms', () => {
    const html = buildRecommendedProductsDescriptionHtml({
      ...baseParams,
      locale: 'fr',
      products: [
        {
          productId: 'x',
          score: 5,
          nameFr: 'A & B <script>',
          nameEn: 'A & B <script>',
        },
      ],
    });
    expect(html).toContain('A &amp; B &lt;script&gt;');
    expect(html).not.toContain('<script>');
  });
});

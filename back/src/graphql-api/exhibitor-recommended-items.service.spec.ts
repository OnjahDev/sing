import { Prisma, type ProductType } from '@prisma/client';
import {
  buildRecommendedItemsForSection,
  buildRecommendedItemsFromEdges,
  mergeSalonPriorityEdges,
} from './exhibitor-recommended-items.service';
import { SALON_PRIORITIES_LOGIC } from './exhibitor-scored-product.service';
import type {
  ScoredProductEdgeWithGroup,
  ProductWithGroup,
} from './exhibitor-scored-product.service';

const TEST_SESSION_ID = 'silmo-paris-2026';

function makeProduct(
  id: string,
  groupId: string | null,
  groupProducts: unknown[] = [],
) {
  return {
    id,
    sessionId: TEST_SESSION_ID,
    code: id,
    nameFr: `Produit ${id}`,
    nameEn: `Product ${id}`,
    descriptionFr: null,
    descriptionEn: null,
    familyShort: null,
    categoryPath: null,
    basePrice: new Prisma.Decimal('100'),
    currency: 'EUR',
    type: 'VAS' as ProductType,
    isActive: true,
    hiddenInBackOffice: false,
    stock: null,
    stockDisponible: null,
    dateLimiteCommandeVas: null,
    kpiDigitaux: null,
    margeInterneVas: null,
    imageId: null,
    categoryId: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    image: null,
    productGroupId: groupId,
    productGroup:
      groupId == null
        ? null
        : {
            id: groupId,
            sessionId: TEST_SESSION_ID,
            key: groupId,
            nameFr: `Groupe ${groupId}`,
            nameEn: null,
            descriptionFr: null,
            descriptionEn: null,
            descriptionSource: null,
            familyShort: 'Communication et Promotion',
            sousFamille: 'Business',
            sousSousFamille: 'Signalétique',
            imageId: null,
            image: null,
            isActive: true,
            sortOrder: 0,
            createdAt: new Date(),
            updatedAt: new Date(),
            products: groupProducts.length > 0 ? groupProducts : [],
          },
  } as ProductWithGroup;
}

function makeEdge(
  productId: string,
  score: number,
  logic: string,
  groupId: string | null,
  groupMembers: string[] = [],
  category: {
    sousFamille: string | null;
    sousSousFamille: string | null;
  } = { sousFamille: 'Business', sousSousFamille: 'Signalétique' },
): ScoredProductEdgeWithGroup {
  const products = groupMembers.map((memberId) =>
    makeProduct(memberId, groupId, []),
  );
  const product = makeProduct(productId, groupId, products);
  if (product.productGroup && products.length > 0) {
    product.productGroup.products = products;
  }

  return {
    cursor: `${score}-${productId}`,
    score,
    codeMarketingEnriched: productId,
    frequency: null,
    recency: null,
    logic,
    sousFamille: category.sousFamille,
    sousSousFamille: category.sousSousFamille,
    product,
  };
}

describe('buildRecommendedItemsForSection', () => {
  it('regroupe 2 produits du même groupe avec le même score', () => {
    const edges = [
      makeEdge('p1', 5.66, 'achat_historique', 'g1', ['p1', 'p2', 'p3']),
      makeEdge('p2', 5.66, 'achat_historique', 'g1', ['p1', 'p2', 'p3']),
    ];

    const items = buildRecommendedItemsForSection(edges);

    expect(items).toHaveLength(1);
    expect(items[0].__typename).toBe('ExhibitorRecommendedGroupItem');
    if (items[0].__typename === 'ExhibitorRecommendedGroupItem') {
      expect(items[0].rank).toBe(1);
      expect(items[0].scoredProductIds).toEqual(['p1', 'p2']);
      expect(items[0].group.id).toBe('g1');
      expect(items[0].familyShort).toBe('Communication et Promotion');
    }
  });

  it('laisse 2 produits séparés si scores différents dans le même groupe', () => {
    const edges = [
      makeEdge('p1', 5.66, 'achat_historique', 'g1', ['p1', 'p2']),
      makeEdge('p2', 2.83, 'achat_historique', 'g1', ['p1', 'p2']),
    ];

    const items = buildRecommendedItemsForSection(edges);

    expect(items).toHaveLength(2);
    expect(
      items.every(
        (item) => item.__typename === 'ExhibitorRecommendedProductItem',
      ),
    ).toBe(true);
    expect(items.map((item) => item.rank)).toEqual([1, 2]);
  });

  it('laisse un produit sans groupe en item produit', () => {
    const edges = [makeEdge('solo', 4.2, 'achat_historique', null)];

    const items = buildRecommendedItemsForSection(edges);

    expect(items).toHaveLength(1);
    expect(items[0].__typename).toBe('ExhibitorRecommendedProductItem');
    if (items[0].__typename === 'ExhibitorRecommendedProductItem') {
      expect(items[0].product.id).toBe('solo');
      expect(items[0].familyShort).toBeNull();
    }
  });

  it('retombe sur la sous-famille du groupe catalogue quand le score n’en a aucune', () => {
    const edges = [
      makeEdge('p1', 5.66, 'achat_historique', 'g1', ['p1', 'p2', 'p3'], {
        sousFamille: null,
        sousSousFamille: null,
      }),
      makeEdge('p2', 5.66, 'achat_historique', 'g1', ['p1', 'p2', 'p3'], {
        sousFamille: null,
        sousSousFamille: null,
      }),
    ];

    const items = buildRecommendedItemsForSection(edges);

    expect(items).toHaveLength(1);
    expect(items[0].sousFamille).toBe('Business');
    expect(items[0].sousSousFamille).toBe('Signalétique');
  });

  it('retombe sur la sous-famille du groupe catalogue pour un item produit isolé', () => {
    const edges = [
      makeEdge('p1', 5.66, 'achat_historique', 'g1', [], {
        sousFamille: null,
        sousSousFamille: null,
      }),
    ];

    const items = buildRecommendedItemsForSection(edges);

    expect(items).toHaveLength(1);
    expect(items[0].__typename).toBe('ExhibitorRecommendedProductItem');
    expect(items[0].sousFamille).toBe('Business');
    expect(items[0].sousSousFamille).toBe('Signalétique');
  });

  it('laisse la catégorie vide quand ni le score ni le groupe catalogue ne la renseignent', () => {
    const edges = [
      makeEdge('solo', 4.2, 'achat_historique', null, [], {
        sousFamille: null,
        sousSousFamille: null,
      }),
    ];

    const items = buildRecommendedItemsForSection(edges);

    expect(items[0].sousFamille).toBeNull();
    expect(items[0].sousSousFamille).toBeNull();
  });
});

describe('mergeSalonPriorityEdges', () => {
  it('injecte les produits priorité salon pour tous les exposants', () => {
    const salonProduct = makeProduct('salon-1', null);
    const edges = [makeEdge('p1', 5, 'achat_historique', null)];

    const merged = mergeSalonPriorityEdges(edges, [salonProduct]);

    expect(merged).toHaveLength(2);
    const salonEdge = merged.find((edge) => edge.product.id === 'salon-1');
    expect(salonEdge?.logic).toBe(SALON_PRIORITIES_LOGIC);
    expect(salonEdge?.score).toBe(0);
  });

  it('réutilise le score exposant×produit existant pour le classement', () => {
    const salonProduct = makeProduct('p1', null);
    const edges = [makeEdge('p1', 2.5, 'achat_historique', null)];

    const merged = mergeSalonPriorityEdges(edges, [salonProduct]);

    const salonEdges = merged.filter(
      (edge) => edge.logic === SALON_PRIORITIES_LOGIC,
    );
    expect(salonEdges).toHaveLength(1);
    expect(salonEdges[0].score).toBe(2.5);
    expect(
      merged.filter((edge) => edge.logic === 'achat_historique'),
    ).toHaveLength(1);
  });

  it('ne duplique pas une ligne CSV déjà en priorites_salon', () => {
    const salonProduct = makeProduct('p1', null);
    const edges = [makeEdge('p1', 1, SALON_PRIORITIES_LOGIC, null)];

    const merged = mergeSalonPriorityEdges(edges, [salonProduct]);

    expect(merged.filter((edge) => edge.product.id === 'p1')).toHaveLength(1);
    expect(merged[0].logic).toBe(SALON_PRIORITIES_LOGIC);
  });
});

describe('buildRecommendedItemsFromEdges', () => {
  it('conserve le sectionnement par logic', () => {
    const edges = [
      makeEdge('p1', 5, 'achat_historique', null),
      makeEdge('p2', 3, 'hors_salon', null),
    ];

    const items = buildRecommendedItemsFromEdges(edges);

    expect(items).toHaveLength(2);
    expect(items.map((item) => item.logic).sort()).toEqual([
      'achat_historique',
      'hors_salon',
    ]);
  });

  it('place les produits priorité salon dans leur section', () => {
    const salonProduct = makeProduct('salon-1', null);
    const edges = mergeSalonPriorityEdges(
      [makeEdge('p1', 5, 'achat_historique', null)],
      [salonProduct],
    );

    const items = buildRecommendedItemsFromEdges(edges);

    expect(
      items.filter((item) => item.logic === SALON_PRIORITIES_LOGIC),
    ).toHaveLength(1);
  });
});

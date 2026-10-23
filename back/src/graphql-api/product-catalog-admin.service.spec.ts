import { Prisma, type ProductType } from '@prisma/client';
import { mapProductToAdmin } from './product-catalog-admin.service';

function makeProduct(
  productGroup: {
    sousFamille: string | null;
    sousSousFamille: string | null;
  } | null,
) {
  return {
    id: 'p1',
    sessionId: 'silmo-paris-2026',
    code: 'PUBOBJ_001',
    klipsoProduitId: null,
    nameFr: 'Echantillonnage',
    nameEn: 'Sampling',
    descriptionFr: null,
    descriptionEn: null,
    familyShort: 'Communication et Promotion',
    categoryPath:
      'Communication et Promotion > Visibilité > Opération de promotion sur salon',
    basePrice: new Prisma.Decimal('100'),
    currency: 'EUR',
    type: 'VAS' as ProductType,
    isActive: true,
    hiddenInBackOffice: false,
    stock: null,
    stockDisponible: null,
    qteMaxi: null,
    dateLimiteCommandeVas: null,
    kpiDigitaux: null,
    margeInterneVas: null,
    imageId: null,
    categoryId: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    productGroupId: productGroup ? 'g1' : null,
    productGroup,
  };
}

describe('mapProductToAdmin', () => {
  it('utilise la sous-famille de la dernière génération de scores quand elle existe', () => {
    const product = makeProduct({
      sousFamille: 'Visibilité',
      sousSousFamille: 'Opération de promotion sur salon',
    });

    const payload = mapProductToAdmin(product, undefined, {
      sousFamille: 'Business',
      sousSousFamille: 'Signalétique',
    });

    expect(payload.sousFamille).toBe('Business');
    expect(payload.sousSousFamille).toBe('Signalétique');
  });

  it('retombe sur la sous-famille du groupe catalogue quand la génération de scores n’en a aucune', () => {
    const product = makeProduct({
      sousFamille: 'Visibilité',
      sousSousFamille: 'Opération de promotion sur salon',
    });

    const payload = mapProductToAdmin(product, undefined, undefined);

    expect(payload.sousFamille).toBe('Visibilité');
    expect(payload.sousSousFamille).toBe('Opération de promotion sur salon');
  });

  it('laisse la catégorie vide quand ni les scores ni le groupe catalogue ne la renseignent', () => {
    const product = makeProduct(null);

    const payload = mapProductToAdmin(product, undefined, undefined);

    expect(payload.sousFamille).toBeNull();
    expect(payload.sousSousFamille).toBeNull();
  });
});

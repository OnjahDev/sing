import {
  findKlipsoQuantityViolations,
  formatKlipsoQuantityViolations,
  resolveAvailableQuantity,
} from './klipso-quantity-rules';
import type { KlipsoProductLimits } from './klipso-product-limits.query';

function limits(
  entries: Record<string, KlipsoProductLimits>,
): Map<string, KlipsoProductLimits> {
  return new Map(Object.entries(entries));
}

function availability(
  entries: Record<string, number | null>,
): Map<string, number | null> {
  return new Map(Object.entries(entries));
}

const line = (
  overrides: Partial<
    Parameters<typeof findKlipsoQuantityViolations>[0][number]
  > = {},
) => ({
  productId: 'prod-1',
  klipsoProduitId: 'guid-1',
  code: 'STAND01',
  nameFr: 'Stand équipé',
  quantity: 1,
  ...overrides,
});

describe('findKlipsoQuantityViolations', () => {
  it('laisse passer une quantité couverte par le stock', () => {
    const violations = findKlipsoQuantityViolations(
      [line({ quantity: 3 })],
      limits({ 'guid-1': { qteDisponible: 5, qteMaxi: null } }),
    );

    expect(violations).toEqual([]);
  });

  it('bloque un produit en rupture', () => {
    const violations = findKlipsoQuantityViolations(
      [line()],
      limits({ 'guid-1': { qteDisponible: 0, qteMaxi: null } }),
    );

    expect(violations).toEqual([
      expect.objectContaining({ reason: 'OUT_OF_STOCK', available: 0 }),
    ]);
  });

  it('bloque une quantité supérieure au stock disponible', () => {
    const violations = findKlipsoQuantityViolations(
      [line({ quantity: 4 })],
      limits({ 'guid-1': { qteDisponible: 3, qteMaxi: null } }),
    );

    expect(violations).toEqual([
      expect.objectContaining({
        reason: 'INSUFFICIENT_STOCK',
        available: 3,
        quantity: 4,
      }),
    ]);
  });

  it('bloque un dépassement de QteMaxi même avec du stock', () => {
    const violations = findKlipsoQuantityViolations(
      [line({ quantity: 12 })],
      limits({ 'guid-1': { qteDisponible: 100, qteMaxi: 10 } }),
    );

    expect(violations).toEqual([
      expect.objectContaining({
        reason: 'ABOVE_MAX_QUANTITY',
        maxQuantity: 10,
      }),
    ]);
  });

  it('signale le stock plutôt que le plafond quand les deux sont dépassés', () => {
    const violations = findKlipsoQuantityViolations(
      [line({ quantity: 12 })],
      limits({ 'guid-1': { qteDisponible: 2, qteMaxi: 10 } }),
    );

    expect(violations).toHaveLength(1);
    expect(violations[0].reason).toBe('INSUFFICIENT_STOCK');
  });

  it('ne contraint pas un produit sans gestion de stock ni plafond', () => {
    // Cas majoritaire : seuls ~37 700 des 259 000 produits du lake ont un IdStock.
    const violations = findKlipsoQuantityViolations(
      [line({ quantity: 999 })],
      limits({ 'guid-1': { qteDisponible: null, qteMaxi: null } }),
    );

    expect(violations).toEqual([]);
  });

  it('ne contraint pas un produit absent du datalake', () => {
    const violations = findKlipsoQuantityViolations([line()], limits({}));

    expect(violations).toEqual([]);
  });

  it('ignore une ligne sans GUID Klipso', () => {
    const violations = findKlipsoQuantityViolations(
      [line({ klipsoProduitId: null, quantity: 99 })],
      limits({ 'guid-1': { qteDisponible: 0, qteMaxi: null } }),
    );

    expect(violations).toEqual([]);
  });

  it('bloque un produit épuisé au catalogue que Klipso annonce disponible', () => {
    // Le cas du ticket #7 : PUBEDIT_009, la 4ème de couverture du guide de visite.
    // Quota 1, déjà vendue, donc `stockDisponible = 0` au catalogue. Klipso ne réserve
    // pas sur SILMO, sa ligne de stock reste à `QteDisponible = 1`. Un guide n'a pas
    // deux quatrièmes de couverture : c'est le catalogue qui fait foi.
    const violations = findKlipsoQuantityViolations(
      [line({ code: 'PUBEDIT_009', nameFr: '4ème de couverture' })],
      limits({ 'guid-1': { qteDisponible: 1, qteMaxi: null } }),
      availability({ 'prod-1': 0 }),
    );

    expect(violations).toEqual([
      expect.objectContaining({ reason: 'OUT_OF_STOCK', available: 0 }),
    ]);
  });

  it('retient la plus basse des deux disponibilités', () => {
    const klipsoPlusStrict = findKlipsoQuantityViolations(
      [line({ quantity: 4 })],
      limits({ 'guid-1': { qteDisponible: 2, qteMaxi: null } }),
      availability({ 'prod-1': 9 }),
    );
    const cataloguePlusStrict = findKlipsoQuantityViolations(
      [line({ quantity: 4 })],
      limits({ 'guid-1': { qteDisponible: 9, qteMaxi: null } }),
      availability({ 'prod-1': 2 }),
    );

    for (const violations of [klipsoPlusStrict, cataloguePlusStrict]) {
      expect(violations).toEqual([
        expect.objectContaining({ reason: 'INSUFFICIENT_STOCK', available: 2 }),
      ]);
    }
  });

  it('contrôle le stock catalogue même sans ligne de stock Klipso', () => {
    // PUBEDIT_010 et WEBEDIT_001 n'ont aucune ligne `klipso.stock` : absence de
    // contrainte côté Klipso ne veut pas dire stock infini, leur quota vient du CSV
    // métier. Sans le stock catalogue, le garde-fou les laissait passer sans limite.
    const violations = findKlipsoQuantityViolations(
      [line({ klipsoProduitId: null, quantity: 3 })],
      limits({}),
      availability({ 'prod-1': 1 }),
    );

    expect(violations).toEqual([
      expect.objectContaining({ reason: 'INSUFFICIENT_STOCK', available: 1 }),
    ]);
  });

  it('ne contraint pas un produit sans stock catalogue renseigné', () => {
    const violations = findKlipsoQuantityViolations(
      [line({ quantity: 999 })],
      limits({ 'guid-1': { qteDisponible: null, qteMaxi: null } }),
      availability({ 'prod-1': null }),
    );

    expect(violations).toEqual([]);
  });

  it('collecte une violation par produit fautif', () => {
    const violations = findKlipsoQuantityViolations(
      [
        line({ klipsoProduitId: 'guid-1', code: 'A', quantity: 5 }),
        line({ klipsoProduitId: 'guid-2', code: 'B', quantity: 5 }),
        line({ klipsoProduitId: 'guid-3', code: 'C', quantity: 5 }),
      ],
      limits({
        'guid-1': { qteDisponible: 0, qteMaxi: null },
        'guid-2': { qteDisponible: 50, qteMaxi: null },
        'guid-3': { qteDisponible: null, qteMaxi: 2 },
      }),
    );

    expect(violations.map((v) => v.code)).toEqual(['A', 'C']);
  });
});

describe('resolveAvailableQuantity', () => {
  it('prend le minimum des deux sources renseignées', () => {
    expect(resolveAvailableQuantity(3, 7)).toBe(3);
    expect(resolveAvailableQuantity(7, 3)).toBe(3);
  });

  it('prend la seule source renseignée', () => {
    expect(resolveAvailableQuantity(5, null)).toBe(5);
    expect(resolveAvailableQuantity(null, 5)).toBe(5);
    expect(resolveAvailableQuantity(undefined, 0)).toBe(0);
  });

  it('ne contraint rien sans source', () => {
    expect(resolveAvailableQuantity(null, null)).toBeNull();
    expect(resolveAvailableQuantity(undefined, undefined)).toBeNull();
  });

  it('ne cumule pas les deux sources', () => {
    // Sur un salon où Klipso réserve ET où le catalogue déduit les ventes, sommer les
    // deux décomptes ferait disparaître un produit encore vendable.
    expect(resolveAvailableQuantity(8, 8)).toBe(8);
  });
});

describe('formatKlipsoQuantityViolations', () => {
  it('nomme chaque produit et la contrainte atteinte', () => {
    const message = formatKlipsoQuantityViolations([
      {
        code: 'STAND01',
        nameFr: 'Stand équipé',
        quantity: 4,
        reason: 'INSUFFICIENT_STOCK',
        available: 3,
      },
      {
        code: 'BADGE02',
        nameFr: 'Badges',
        quantity: 12,
        reason: 'ABOVE_MAX_QUANTITY',
        maxQuantity: 10,
      },
    ]);

    expect(message).toContain(
      'Stand équipé (STAND01) : 4 demandé(s), 3 en stock',
    );
    expect(message).toContain(
      'Badges (BADGE02) : 12 demandé(s), 10 au maximum par commande',
    );
  });
});

function pending(entries: Record<string, number>): Map<string, number> {
  return new Map(Object.entries(entries));
}

describe('findKlipsoQuantityViolations — devis déjà engagés', () => {
  it('déduit du stock les quantités engagées par d’autres devis actifs', () => {
    // Le cas qui motive tout : quota 3, un confrère en a déjà poussé 2 sur un devis
    // que ni le catalogue ni Klipso ne voient. Il n'en reste qu'un.
    const violations = findKlipsoQuantityViolations(
      [line({ quantity: 2 })],
      limits({ 'guid-1': { qteDisponible: 3, qteMaxi: null } }),
      availability({ 'prod-1': 3 }),
      pending({ 'prod-1': 2 }),
    );

    expect(violations).toEqual([
      expect.objectContaining({
        reason: 'INSUFFICIENT_STOCK',
        available: 1,
        pending: 2,
      }),
    ]);
  });

  it('bascule en rupture quand les devis en cours épuisent le stock', () => {
    // Le dernier exemplaire de la 4ème de couverture est déjà sur un devis.
    const violations = findKlipsoQuantityViolations(
      [line({ quantity: 1 })],
      limits({ 'guid-1': { qteDisponible: 1, qteMaxi: null } }),
      availability({ 'prod-1': 1 }),
      pending({ 'prod-1': 1 }),
    );

    expect(violations).toEqual([
      expect.objectContaining({
        reason: 'OUT_OF_STOCK',
        available: 0,
        pending: 1,
      }),
    ]);
  });

  it('laisse passer ce qui reste réellement disponible', () => {
    const violations = findKlipsoQuantityViolations(
      [line({ quantity: 1 })],
      limits({ 'guid-1': { qteDisponible: 3, qteMaxi: null } }),
      availability({ 'prod-1': 3 }),
      pending({ 'prod-1': 2 }),
    );

    expect(violations).toEqual([]);
  });

  it('ne crée pas de plafond sur un produit sans contrainte de stock connue', () => {
    // La majorité des produits Klipso n'a aucune gestion de stock : un engagement en
    // cours n'a alors rien sur quoi s'imputer.
    const violations = findKlipsoQuantityViolations(
      [line({ quantity: 50 })],
      limits({ 'guid-1': { qteDisponible: null, qteMaxi: null } }),
      availability({ 'prod-1': null }),
      pending({ 'prod-1': 10 }),
    );

    expect(violations).toEqual([]);
  });

  it('ne descend pas sous zéro quand les engagements dépassent le stock', () => {
    const violations = findKlipsoQuantityViolations(
      [line({ quantity: 1 })],
      limits({ 'guid-1': { qteDisponible: 2, qteMaxi: null } }),
      availability({ 'prod-1': 2 }),
      pending({ 'prod-1': 7 }),
    );

    expect(violations).toEqual([
      expect.objectContaining({ reason: 'OUT_OF_STOCK', available: 0 }),
    ]);
  });

  it('n’altère rien quand aucun devis n’est en cours', () => {
    const violations = findKlipsoQuantityViolations(
      [line({ quantity: 3 })],
      limits({ 'guid-1': { qteDisponible: 3, qteMaxi: null } }),
      availability({ 'prod-1': 3 }),
      pending({}),
    );

    expect(violations).toEqual([]);
  });

  it('explique au commercial la part engagée ailleurs', () => {
    // Sans ce détail, le message contredit le catalogue affiché à l'écran.
    const message = formatKlipsoQuantityViolations(
      findKlipsoQuantityViolations(
        [line({ quantity: 2 })],
        limits({ 'guid-1': { qteDisponible: 3, qteMaxi: null } }),
        availability({ 'prod-1': 3 }),
        pending({ 'prod-1': 2 }),
      ),
    );

    expect(message).toContain(
      "Stand équipé (STAND01) : 2 demandé(s), 1 en stock (dont 2 déjà engagé(s) sur d'autres devis en cours)",
    );
  });
});

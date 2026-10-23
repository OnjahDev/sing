import type { PrismaClient } from '@prisma/client';
import {
  dedupeGroupRows,
  deactivateAbsentGroups,
} from './product-groups-import';
import type { ProductGroupCsvRow } from './product-group-csv';

describe('dedupeGroupRows', () => {
  it('conserve la ligne avec le plus de codes produit', () => {
    const rows: ProductGroupCsvRow[] = [
      {
        groupKey: 'evenement',
        productCodes: 'PRODSPEC_001',
        needsReview: 'true',
      },
      {
        groupKey: 'evenement',
        productCodes: 'PRODSPEC_001;PRODSPEC_003;PRODSPEC_005',
        needsReview: 'false',
      },
    ];

    const deduped = dedupeGroupRows(rows);
    expect(deduped).toHaveLength(1);
    expect(deduped[0]?.productCodes).toBe(
      'PRODSPEC_001;PRODSPEC_003;PRODSPEC_005',
    );
  });
});

describe('deactivateAbsentGroups', () => {
  it('désactive les groupes absents et détache leurs produits', async () => {
    const updateManyProduct = jest.fn().mockResolvedValue({ count: 2 });
    const updateManyGroup = jest.fn().mockResolvedValue({ count: 1 });
    const findMany = jest
      .fn()
      .mockResolvedValue([{ id: 'grp-soiree', key: 'soiree' }]);

    const prisma = {
      productGroup: { findMany, updateMany: updateManyGroup },
      product: { updateMany: updateManyProduct },
    } as unknown as PrismaClient;

    const deactivated = await deactivateAbsentGroups(
      prisma,
      new Set(['evenement']),
      'silmo-paris-2026',
    );

    expect(deactivated).toBe(1);
    expect(findMany).toHaveBeenCalledWith({
      where: {
        sessionId: 'silmo-paris-2026',
        key: { notIn: ['evenement'] },
        isActive: true,
      },
      select: { id: true, key: true },
    });
    expect(updateManyProduct).toHaveBeenCalledWith({
      where: {
        sessionId: 'silmo-paris-2026',
        productGroupId: { in: ['grp-soiree'] },
      },
      data: { productGroupId: null },
    });
    expect(updateManyGroup).toHaveBeenCalledWith({
      where: { id: { in: ['grp-soiree'] } },
      data: { isActive: false },
    });
  });

  it('ne désactive rien si aucun groupe actif hors du CSV courant', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const updateManyGroup = jest.fn();
    const updateManyProduct = jest.fn();
    const prisma = {
      productGroup: { findMany, updateMany: updateManyGroup },
      product: { updateMany: updateManyProduct },
    } as unknown as PrismaClient;

    const deactivated = await deactivateAbsentGroups(
      prisma,
      new Set(['evenement', 'soiree']),
      'silmo-paris-2026',
    );

    expect(deactivated).toBe(0);
    expect(findMany).toHaveBeenCalled();
    expect(updateManyGroup).not.toHaveBeenCalled();
    expect(updateManyProduct).not.toHaveBeenCalled();
  });
});

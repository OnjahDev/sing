import { BadRequestException } from '@nestjs/common';
import type { DatalakeSqlService } from '../datalake-sql/datalake-sql.service';
import type { PrismaService } from '../prisma/prisma.service';
import { KlipsoQuantityGuardService } from './klipso-quantity-guard.service';

const LINE = {
  productId: 'prod-1',
  klipsoProduitId: 'guid-1',
  code: 'STAND01',
  nameFr: 'Stand équipé',
  quantity: 4,
};

/** Catalogue VAS : par défaut aucun stock renseigné, donc aucune contrainte locale. */
function createPrisma(
  products: Array<{ id: string; stockDisponible: number | null }> = [],
) {
  const findMany = jest.fn().mockResolvedValue(products);
  return {
    prisma: { product: { findMany } } as unknown as PrismaService,
    findMany,
  };
}

function createGuard(
  datalake: Partial<DatalakeSqlService>,
  products?: Array<{ id: string; stockDisponible: number | null }>,
) {
  const { prisma, findMany } = createPrisma(products);
  const guard = new KlipsoQuantityGuardService(
    datalake as DatalakeSqlService,
    prisma,
  );
  return { guard, findMany };
}

describe('KlipsoQuantityGuardService', () => {
  it('laisse passer une quantité disponible', async () => {
    const { guard } = createGuard({
      isConfigured: () => true,
      runQuery: jest
        .fn()
        .mockResolvedValue([
          { klipsoProduitId: 'guid-1', qteDisponible: 10, qteMaxi: null },
        ]),
    });

    await expect(
      guard.assertQuantitiesAllowed([LINE], 'export'),
    ).resolves.toBeUndefined();
  });

  it('refuse une quantité supérieure au stock, au panier comme à l’export', async () => {
    for (const checkpoint of ['cart', 'export'] as const) {
      const { guard } = createGuard({
        isConfigured: () => true,
        runQuery: jest
          .fn()
          .mockResolvedValue([
            { klipsoProduitId: 'guid-1', qteDisponible: 2, qteMaxi: null },
          ]),
      });

      await expect(
        guard.assertQuantitiesAllowed([LINE], checkpoint),
      ).rejects.toThrow(BadRequestException);
    }
  });

  it('refuse un produit épuisé au catalogue que Klipso annonce disponible', async () => {
    // Ticket #7 : Klipso ne réserve pas sur SILMO, son `QteDisponible` affiche le quota
    // brut d'un produit déjà vendu. Le serveur doit dire non comme l'UI le fait déjà.
    const { guard } = createGuard(
      {
        isConfigured: () => true,
        runQuery: jest
          .fn()
          .mockResolvedValue([
            { klipsoProduitId: 'guid-1', qteDisponible: 1, qteMaxi: null },
          ]),
      },
      [{ id: 'prod-1', stockDisponible: 0 }],
    );

    await expect(
      guard.assertQuantitiesAllowed([{ ...LINE, quantity: 1 }], 'export'),
    ).rejects.toThrow(/rupture de stock/);
  });

  it('bloque l’export quand le datalake configuré est injoignable', async () => {
    const { guard } = createGuard({
      isConfigured: () => true,
      runQuery: jest.fn().mockRejectedValue(new Error('ECONNREFUSED')),
    });

    await expect(
      guard.assertQuantitiesAllowed([LINE], 'export'),
    ).rejects.toThrow(/datalake injoignable/);
  });

  it('laisse passer la mise au panier quand le datalake est injoignable', async () => {
    const { guard } = createGuard({
      isConfigured: () => true,
      runQuery: jest.fn().mockRejectedValue(new Error('ECONNREFUSED')),
    });

    await expect(
      guard.assertQuantitiesAllowed([LINE], 'cart'),
    ).resolves.toBeUndefined();
  });

  it('oppose le stock catalogue même quand le datalake est indisponible', async () => {
    // Le fail-open ne porte que sur la partie Klipso : Postgres, lui, répond toujours.
    for (const datalake of [
      { isConfigured: () => false, runQuery: jest.fn() },
      {
        isConfigured: () => true,
        runQuery: jest.fn().mockRejectedValue(new Error('ECONNREFUSED')),
      },
    ]) {
      const { guard } = createGuard(datalake, [
        { id: 'prod-1', stockDisponible: 1 },
      ]);

      await expect(
        guard.assertQuantitiesAllowed([LINE], 'cart'),
      ).rejects.toThrow(/4 demandé\(s\), 1 en stock/);
    }
  });

  it('ignore le contrôle Klipso sans configuration datalake (dev, CI)', async () => {
    const runQuery = jest.fn();
    const { guard } = createGuard({ isConfigured: () => false, runQuery });

    await expect(
      guard.assertQuantitiesAllowed([LINE], 'export'),
    ).resolves.toBeUndefined();
    expect(runQuery).not.toHaveBeenCalled();
  });

  it('n’interroge pas le datalake sans GUID Klipso à contrôler', async () => {
    const runQuery = jest.fn();
    const { guard, findMany } = createGuard({
      isConfigured: () => true,
      runQuery,
    });

    await guard.assertQuantitiesAllowed([], 'export');
    expect(findMany).not.toHaveBeenCalled();

    await guard.assertQuantitiesAllowed(
      [{ ...LINE, klipsoProduitId: null }],
      'export',
    );

    expect(runQuery).not.toHaveBeenCalled();
    // Le stock catalogue, lui, est bien lu : un produit sans GUID Klipso peut avoir un
    // quota métier (PUBEDIT_010, WEBEDIT_001).
    expect(findMany).toHaveBeenCalledTimes(1);
  });
});

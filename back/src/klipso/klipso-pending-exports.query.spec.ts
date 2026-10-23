import type { PrismaService } from '../prisma/prisma.service';
import { fetchPendingExportedQuantities } from './klipso-pending-exports.query';

type ExportRow = {
  exhibitorId?: string | null;
  salespersonId?: string | null;
  lines: unknown;
};

/**
 * Prisma simulé : rejoue un horodatage de recalcul reco et un jeu de devis, et laisse
 * le test inspecter le `where` construit. C'est là que vit la correction, le reste
 * n'étant qu'une somme.
 */
function fakePrisma(params: { importedAt: Date | null; rows: ExportRow[] }): {
  prisma: PrismaService;
  findManyArgs: () => {
    where: Record<string, unknown>;
    orderBy: Record<string, unknown>;
  };
} {
  const calls: Array<{
    where: Record<string, unknown>;
    orderBy: Record<string, unknown>;
  }> = [];
  const prisma = {
    recoJob: {
      findFirst: jest.fn(() =>
        Promise.resolve(
          params.importedAt ? { importedAt: params.importedAt } : null,
        ),
      ),
    },
    klipsoBasketExport: {
      findMany: jest.fn(
        (args: {
          where: Record<string, unknown>;
          orderBy: Record<string, unknown>;
        }) => {
          calls.push(args);
          return Promise.resolve(params.rows);
        },
      ),
    },
  } as unknown as PrismaService;
  return { prisma, findManyArgs: () => calls[0] };
}

const SCOPE = {
  sessionId: 'session-1',
  exhibitorId: 'expo-courant',
  salespersonId: 'commercial-courant',
};

function line(productId: string, quantity?: number) {
  return {
    productId,
    code: productId.toUpperCase(),
    nameFr: productId,
    basePrice: '100',
    currency: 'EUR',
    ...(quantity === undefined ? {} : { quantity }),
  };
}

describe('fetchPendingExportedQuantities', () => {
  it('additionne les quantités des devis actifs, par produit', async () => {
    const { prisma } = fakePrisma({
      importedAt: new Date('2026-09-01T00:00:00Z'),
      rows: [
        {
          exhibitorId: 'expo-a',
          salespersonId: 'sp-1',
          lines: [line('p1', 2), line('p2', 1)],
        },
        {
          exhibitorId: 'expo-b',
          salespersonId: 'sp-1',
          lines: [line('p1', 3)],
        },
      ],
    });

    const pending = await fetchPendingExportedQuantities(prisma, SCOPE);

    expect(pending.get('p1')).toBe(5);
    expect(pending.get('p2')).toBe(1);
  });

  it('exclut la lignée en cours : le commercial ne se bloque pas lui-même', async () => {
    const { prisma, findManyArgs } = fakePrisma({
      importedAt: new Date('2026-09-01T00:00:00Z'),
      rows: [],
    });

    await fetchPendingExportedQuantities(prisma, SCOPE);

    expect(findManyArgs().where.NOT).toEqual({
      exhibitorId: 'expo-courant',
      salespersonId: 'commercial-courant',
    });
  });

  it('ne retient que les devis réels, actifs et réussis', async () => {
    const { prisma, findManyArgs } = fakePrisma({
      importedAt: new Date('2026-09-01T00:00:00Z'),
      rows: [],
    });

    await fetchPendingExportedQuantities(prisma, SCOPE);

    const where = findManyArgs().where;
    expect(where.sessionId).toBe('session-1');
    expect(where.status).toBe('SUCCESS');
    // Une simulation n'a rien créé chez Klipso.
    expect(where.simulated).toBe(false);
    // Volontairement PAS de filtre sur `supersededByExportId` : mesuré le 18/09,
    // la colonne pointait à l'envers sur tout l'historique de staging. On repart du
    // plus récent par lignée, qui ne dépend d'aucune écriture passée.
    expect(where.supersededByExportId).toBeUndefined();
  });

  it('coupe au dernier recalcul reco : avant, le stock catalogue compte déjà les ventes', async () => {
    const importedAt = new Date('2026-09-15T10:00:00Z');
    const { prisma, findManyArgs } = fakePrisma({ importedAt, rows: [] });

    await fetchPendingExportedQuantities(prisma, SCOPE);

    expect(findManyArgs().where.exportedAt).toEqual({ gt: importedAt });
  });

  it('sans recalcul reco connu, décompte tous les devis actifs (fail-closed)', async () => {
    const { prisma, findManyArgs } = fakePrisma({ importedAt: null, rows: [] });

    await fetchPendingExportedQuantities(prisma, SCOPE);

    // Aucune borne de date : on ne peut rien affirmer sur la fraîcheur du stock.
    expect(findManyArgs().where.exportedAt).toBeUndefined();
  });

  it('compte un exemplaire pour un ancien snapshot sans quantité', async () => {
    const { prisma } = fakePrisma({
      importedAt: new Date('2026-09-01T00:00:00Z'),
      rows: [{ lines: [line('p1')] }],
    });

    const pending = await fetchPendingExportedQuantities(prisma, SCOPE);

    expect(pending.get('p1')).toBe(1);
  });

  it('ignore les lignes illisibles sans perdre les autres', async () => {
    const { prisma } = fakePrisma({
      importedAt: new Date('2026-09-01T00:00:00Z'),
      rows: [
        { lines: [null, 'bruit', { code: 'SANS_PRODUCT_ID' }, line('p1', 4)] },
        { lines: 'pas un tableau' },
      ],
    });

    const pending = await fetchPendingExportedQuantities(prisma, SCOPE);

    expect(pending.get('p1')).toBe(4);
    expect(pending.size).toBe(1);
  });
});

describe('fetchPendingExportedQuantities — une seule fois par lignée', () => {
  it('ne retient que le devis le plus récent de chaque exposant', () => {
    // Régression : se fier à `supersededByExportId` comptait le mauvais devis, la
    // colonne ayant été écrite à l'envers (cf. `persistExport`). Pire, elle aurait
    // pu additionner deux versions successives d'un même panier.
    const { prisma } = fakePrisma({
      importedAt: new Date('2026-09-01T00:00:00Z'),
      rows: [
        // Rendus par exportedAt décroissant, comme le fait la requête.
        {
          exhibitorId: 'expo-a',
          salespersonId: 'sp-1',
          lines: [line('p1', 3)],
        },
        {
          exhibitorId: 'expo-a',
          salespersonId: 'sp-1',
          lines: [line('p1', 9)],
        },
        {
          exhibitorId: 'expo-b',
          salespersonId: 'sp-1',
          lines: [line('p1', 2)],
        },
      ],
    });

    return fetchPendingExportedQuantities(prisma, SCOPE).then((pending) => {
      // 3 du dernier devis d'expo-a, 2 de celui d'expo-b. Jamais les 9 remplacés.
      expect(pending.get('p1')).toBe(5);
    });
  });

  it('demande les devis du plus récent au plus ancien', () => {
    const { prisma, findManyArgs } = fakePrisma({
      importedAt: new Date('2026-09-01T00:00:00Z'),
      rows: [],
    });

    return fetchPendingExportedQuantities(prisma, SCOPE).then(() => {
      // Sans ce tri, « le premier de chaque lignée » ne serait pas le plus récent.
      expect(findManyArgs().orderBy).toEqual({ exportedAt: 'desc' });
    });
  });

  it('distingue deux commerciaux sur le même exposant', () => {
    const { prisma } = fakePrisma({
      importedAt: new Date('2026-09-01T00:00:00Z'),
      rows: [
        {
          exhibitorId: 'expo-a',
          salespersonId: 'sp-1',
          lines: [line('p1', 1)],
        },
        {
          exhibitorId: 'expo-a',
          salespersonId: 'sp-2',
          lines: [line('p1', 1)],
        },
      ],
    });

    return fetchPendingExportedQuantities(prisma, SCOPE).then((pending) => {
      expect(pending.get('p1')).toBe(2);
    });
  });
});

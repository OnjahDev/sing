import { KlipsoExportStateService } from './klipso-export-state.service';

type FakeExport = {
  id: string;
  contentHash: string;
  simulated: boolean;
  exportedAt: Date;
};

function createService(exports: FakeExport[]) {
  const prisma = {
    klipsoBasketExport: {
      findFirst: ({
        where,
        orderBy,
      }: {
        where: {
          contentHash?: string;
          status?: string;
          simulated?: boolean;
        };
        orderBy:
          | { exportedAt: 'desc' }
          | Array<{ simulated?: 'asc' | 'desc'; exportedAt?: 'desc' }>;
      }) => {
        let rows = exports.filter(
          () => where.status === 'SUCCESS' || !where.status,
        );
        if (where.contentHash) {
          rows = rows.filter((row) => row.contentHash === where.contentHash);
        }
        if (where.simulated !== undefined) {
          rows = rows.filter((row) => row.simulated === where.simulated);
        }
        const order = Array.isArray(orderBy) ? orderBy : [orderBy];
        rows = [...rows].sort((a, b) => {
          for (const key of order) {
            if ('simulated' in key && key.simulated) {
              const av = a.simulated ? 1 : 0;
              const bv = b.simulated ? 1 : 0;
              if (av !== bv) {
                return key.simulated === 'asc' ? av - bv : bv - av;
              }
            }
            if ('exportedAt' in key && key.exportedAt) {
              const diff = a.exportedAt.getTime() - b.exportedAt.getTime();
              if (diff !== 0) {
                return key.exportedAt === 'desc' ? -diff : diff;
              }
            }
          }
          return 0;
        });
        return Promise.resolve(rows[0] ?? null);
      },
    },
  };
  return new KlipsoExportStateService(prisma as never);
}

describe('KlipsoExportStateService.resolveExportState', () => {
  const scope = {
    sessionId: 'session-1',
    exhibitorId: 'expo-1',
    salespersonId: 'sp-1',
  };

  it('NEVER_PUSHED s’il n’y a aucun export SUCCESS', async () => {
    const service = createService([]);
    await expect(
      service.resolveExportState({ ...scope, currentHash: 'hash-a' }),
    ).resolves.toBe('NEVER_PUSHED');
  });

  it('PUSHED si le hash correspond à un devis plus ancien que le dernier', async () => {
    const service = createService([
      {
        id: 'old',
        contentHash: 'hash-a',
        simulated: false,
        exportedAt: new Date('2026-08-01'),
      },
      {
        id: 'new',
        contentHash: 'hash-b',
        simulated: false,
        exportedAt: new Date('2026-08-28'),
      },
    ]);
    await expect(
      service.resolveExportState({ ...scope, currentHash: 'hash-a' }),
    ).resolves.toBe('PUSHED');
    await expect(
      service.findSuccessfulExportByContentHash({
        ...scope,
        contentHash: 'hash-a',
      }),
    ).resolves.toMatchObject({ id: 'old' });
  });

  it('MODIFIED_SINCE_PUSH si aucun devis n’a ce hash', async () => {
    const service = createService([
      {
        id: 'only',
        contentHash: 'hash-b',
        simulated: false,
        exportedAt: new Date('2026-08-28'),
      },
    ]);
    await expect(
      service.resolveExportState({ ...scope, currentHash: 'hash-a' }),
    ).resolves.toBe('MODIFIED_SINCE_PUSH');
  });

  it('NEVER_PUSHED si seule une simulation porte ce hash', async () => {
    // Une simulation n'a rien créé côté Klipso : la compter comme un devis poussé
    // masquerait le bouton d'export et empêcherait de pousser le devis pour de bon.
    const service = createService([
      {
        id: 'sim',
        contentHash: 'hash-a',
        simulated: true,
        exportedAt: new Date('2026-09-14'),
      },
    ]);
    await expect(
      service.resolveExportState({ ...scope, currentHash: 'hash-a' }),
    ).resolves.toBe('NEVER_PUSHED');
  });

  it('getLastRealExport ignore les simulations', async () => {
    const service = createService([
      {
        id: 'sim',
        contentHash: 'hash-b',
        simulated: true,
        exportedAt: new Date('2026-09-14'),
      },
      {
        id: 'real',
        contentHash: 'hash-c',
        simulated: false,
        exportedAt: new Date('2026-08-01'),
      },
    ]);
    await expect(service.getLastRealExport(scope)).resolves.toMatchObject({
      id: 'real',
    });
    await expect(
      service.findRealExportByContentHash({ ...scope, contentHash: 'hash-b' }),
    ).resolves.toBeNull();
  });

  it('préfère un devis réel à une simulation de même hash', async () => {
    const service = createService([
      {
        id: 'sim',
        contentHash: 'hash-a',
        simulated: true,
        exportedAt: new Date('2026-08-28'),
      },
      {
        id: 'real',
        contentHash: 'hash-a',
        simulated: false,
        exportedAt: new Date('2026-08-01'),
      },
    ]);
    await expect(
      service.findSuccessfulExportByContentHash({
        ...scope,
        contentHash: 'hash-a',
      }),
    ).resolves.toMatchObject({ id: 'real' });
  });
});

import { ConflictException } from '@nestjs/common';
import { KlipsoExportLockService } from './klipso-export-lock.service';

type RawCall = { sql: string; values: unknown[] };

/**
 * Faux `$executeRaw` : il enregistre le SQL aplati et les paramètres liés, et rend le
 * nombre de lignes affectées dicté par le test. `1` = verrou pris, `0` = déjà tenu.
 */
function createPrisma(acquireResults: number[]) {
  const calls: RawCall[] = [];
  const remaining = [...acquireResults];

  const executeRaw = jest.fn(
    (strings: TemplateStringsArray, ...values: unknown[]) => {
      const sql = strings.join(' ? ');
      calls.push({ sql, values });
      if (sql.includes('INSERT INTO expo_klipso_export_lock')) {
        return Promise.resolve(remaining.shift() ?? 0);
      }
      return Promise.resolve(1);
    },
  );

  return { prisma: { $executeRaw: executeRaw }, calls };
}

const acquires = (calls: RawCall[]) =>
  calls.filter((c) => c.sql.includes('INSERT INTO'));
const releases = (calls: RawCall[]) =>
  calls.filter((c) => c.sql.includes('DELETE FROM'));

describe('KlipsoExportLockService', () => {
  it('prend le verrou, exécute, puis le relâche', async () => {
    const { prisma, calls } = createPrisma([1]);
    const service = new KlipsoExportLockService(prisma as never);

    const result = await service.runExclusively(
      { sessionId: 'session-1', holder: 'panier exposant expo-1' },
      () => Promise.resolve('exporté'),
    );

    expect(result).toBe('exporté');
    expect(acquires(calls)).toHaveLength(1);
    expect(releases(calls)).toHaveLength(1);
  });

  it('relâche le verrou même quand l’export échoue', async () => {
    // Sans ce `finally`, un seul export en erreur condamnerait le salon jusqu'à la
    // péremption — deux minutes pendant lesquelles plus personne ne peut exporter.
    const { prisma, calls } = createPrisma([1]);
    const service = new KlipsoExportLockService(prisma as never);

    await expect(
      service.runExclusively({ sessionId: 'session-1', holder: 'x' }, () =>
        Promise.reject(new Error('Gaia KO')),
      ),
    ).rejects.toThrow('Gaia KO');

    expect(releases(calls)).toHaveLength(1);
  });

  it('refuse l’export quand le verrou reste tenu', async () => {
    const { prisma, calls } = createPrisma([0]);
    const service = new KlipsoExportLockService(prisma as never);
    const fn = jest.fn();

    await expect(
      service.runExclusively(
        { sessionId: 'session-1', holder: 'x', waitMs: 0 },
        fn,
      ),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(fn).not.toHaveBeenCalled();
    // Rien à relâcher : on n'a jamais tenu le verrou de l'autre.
    expect(releases(calls)).toHaveLength(0);
  });

  it('réessaie tant que le délai d’attente n’est pas écoulé', async () => {
    // Un export réel enchaîne deux appels Gaia : sans réessai, une collision de
    // quelques centaines de millisecondes remonterait une erreur au commercial.
    const { prisma, calls } = createPrisma([0, 0, 1]);
    const service = new KlipsoExportLockService(prisma as never);

    const result = await service.runExclusively(
      { sessionId: 'session-1', holder: 'x', waitMs: 5_000 },
      () => Promise.resolve('exporté'),
    );

    expect(result).toBe('exporté');
    expect(acquires(calls)).toHaveLength(3);
  });

  it('ne relâche que sa propre prise', async () => {
    // Le `owner` empêche une requête revenue après péremption de libérer le verrou
    // repris entre-temps par un autre export.
    const { prisma, calls } = createPrisma([1]);
    const service = new KlipsoExportLockService(prisma as never);

    await service.runExclusively({ sessionId: 'session-1', holder: 'x' }, () =>
      Promise.resolve(null),
    );

    const owner = acquires(calls)[0].values[1];
    expect(typeof owner).toBe('string');
    expect(releases(calls)[0].values).toEqual(['session-1', owner]);
  });

  it('n’enterre pas le résultat de l’export si la libération échoue', async () => {
    const { prisma } = createPrisma([1]);
    prisma.$executeRaw.mockImplementation(
      (strings: TemplateStringsArray, ..._values: unknown[]) =>
        strings.join(' ? ').includes('DELETE FROM')
          ? Promise.reject(new Error('connexion perdue'))
          : Promise.resolve(1),
    );
    const service = new KlipsoExportLockService(prisma as never);

    await expect(
      service.runExclusively({ sessionId: 'session-1', holder: 'x' }, () =>
        Promise.resolve('exporté'),
      ),
    ).resolves.toBe('exporté');
  });
});

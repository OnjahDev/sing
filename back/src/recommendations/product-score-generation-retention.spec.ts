import type { PrismaClient } from '@prisma/client';
import {
  DEFAULT_KEEP_SCORE_GENERATIONS,
  deleteScoreGeneration,
  keepScoreGenerationsFromEnv,
  purgeOldScoreGenerations,
} from './product-score-generation-retention';

type Gen = { id: string; sessionId: string; createdAt: Date };
type Task = {
  firstProductScoreGenerationId: string;
  lastProductScoreGenerationId: string;
};

/** Base en mémoire : générations, lignes de score (par génération) et tâches SF. */
function fakeDb(
  gens: Gen[],
  scoresPerGen: Record<string, number>,
  tasks: Task[] = [],
) {
  const generations = [...gens];
  const scores = { ...scoresPerGen };
  const batches: { generationId: string; limit: number; deleted: number }[] =
    [];
  const prisma = {
    $executeRaw: jest.fn(
      (_sql: TemplateStringsArray, generationId: string, limit: number) => {
        const deleted = Math.min(scores[generationId] ?? 0, limit);
        scores[generationId] = (scores[generationId] ?? 0) - deleted;
        batches.push({ generationId, limit, deleted });
        return Promise.resolve(deleted);
      },
    ),
    productScoreGeneration: {
      findMany: jest.fn(({ where }: { where: { sessionId: string } }) =>
        Promise.resolve(
          generations
            .filter((g) => g.sessionId === where.sessionId)
            .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
            .map((g) => ({ id: g.id })),
        ),
      ),
      deleteMany: jest.fn(
        ({ where }: { where: { id: string; sessionId: string } }) => {
          const index = generations.findIndex(
            (g) => g.id === where.id && g.sessionId === where.sessionId,
          );
          if (index >= 0) {
            generations.splice(index, 1);
          }
          return Promise.resolve({ count: index >= 0 ? 1 : 0 });
        },
      ),
    },
    tacheSF: {
      findMany: jest.fn(
        ({
          where,
        }: {
          where: {
            OR: [
              { firstProductScoreGenerationId: { in: string[] } },
              { lastProductScoreGenerationId: { in: string[] } },
            ];
          };
        }) => {
          const firstIn = where.OR[0].firstProductScoreGenerationId.in;
          const lastIn = where.OR[1].lastProductScoreGenerationId.in;
          return Promise.resolve(
            tasks.filter(
              (t) =>
                firstIn.includes(t.firstProductScoreGenerationId) ||
                lastIn.includes(t.lastProductScoreGenerationId),
            ),
          );
        },
      ),
    },
  };
  return {
    prisma: prisma as unknown as PrismaClient,
    generations,
    scores,
    batches,
  };
}

function day(n: number): Date {
  return new Date(Date.UTC(2026, 9, n));
}

/** 5 générations SIAL (j1 → j5) + 2 générations SILMO plus anciennes. */
function twoSessions() {
  const gens: Gen[] = [
    ...[1, 2, 3, 4, 5].map((n) => ({
      id: `sial-${n}`,
      sessionId: 'sial-paris-2026',
      createdAt: day(n),
    })),
    { id: 'silmo-1', sessionId: 'silmo-paris-2026', createdAt: day(1) },
    { id: 'silmo-2', sessionId: 'silmo-paris-2026', createdAt: day(2) },
  ];
  const scores: Record<string, number> = Object.fromEntries(
    gens.map((g) => [g.id, 120]),
  );
  return { gens, scores };
}

describe('keepScoreGenerationsFromEnv', () => {
  beforeEach(() => {
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  });
  afterEach(() => jest.restoreAllMocks());

  it('vaut 3 par défaut', () => {
    expect(keepScoreGenerationsFromEnv({})).toBe(3);
    expect(DEFAULT_KEEP_SCORE_GENERATIONS).toBe(3);
  });

  it('lit RECO_SCORE_KEEP_GENERATIONS', () => {
    expect(
      keepScoreGenerationsFromEnv({ RECO_SCORE_KEEP_GENERATIONS: ' 5 ' }),
    ).toBe(5);
  });

  it('relève 1 au minimum de 2 (imports concurrents du même salon)', () => {
    expect(
      keepScoreGenerationsFromEnv({ RECO_SCORE_KEEP_GENERATIONS: '1' }),
    ).toBe(2);
  });

  it.each(['0', '-2', 'abc', '2.5'])(
    'retombe sur le défaut pour une valeur invalide (%s)',
    (raw) => {
      expect(
        keepScoreGenerationsFromEnv({ RECO_SCORE_KEEP_GENERATIONS: raw }),
      ).toBe(3);
    },
  );
});

describe('purgeOldScoreGenerations', () => {
  it('garde les N dernières générations du salon et purge les autres', async () => {
    const { gens, scores } = twoSessions();
    const db = fakeDb(gens, scores);

    const result = await purgeOldScoreGenerations(
      db.prisma,
      'sial-paris-2026',
      { keep: 3, batchSize: 50 },
    );

    expect(result.purgedGenerationIds).toEqual(['sial-1', 'sial-2']);
    expect(result.deletedScoreCount).toBe(240);
    expect(db.generations.map((g) => g.id)).toEqual([
      'sial-3',
      'sial-4',
      'sial-5',
      'silmo-1',
      'silmo-2',
    ]);
    expect(db.scores['sial-1']).toBe(0);
    expect(db.scores['sial-2']).toBe(0);
    expect(db.scores['sial-5']).toBe(120);
  });

  it('ne touche jamais aux générations des autres salons', async () => {
    const { gens, scores } = twoSessions();
    const db = fakeDb(gens, scores);

    await purgeOldScoreGenerations(db.prisma, 'sial-paris-2026', {
      keep: 1,
      batchSize: 50,
    });

    expect(db.scores['silmo-1']).toBe(120);
    expect(db.scores['silmo-2']).toBe(120);
    expect(
      db.generations.filter((g) => g.sessionId === 'silmo-paris-2026'),
    ).toHaveLength(2);
    expect(db.batches.every((b) => b.generationId.startsWith('sial-'))).toBe(
      true,
    );
  });

  it('garde toujours la génération active (la plus récente), même avec keep < 1', async () => {
    const { gens, scores } = twoSessions();
    const db = fakeDb(gens, scores);

    await purgeOldScoreGenerations(db.prisma, 'sial-paris-2026', {
      keep: 0,
      batchSize: 50,
    });

    expect(db.scores['sial-5']).toBe(120);
    expect(db.generations.some((g) => g.id === 'sial-5')).toBe(true);
  });

  it.each([Number.NaN, 2.5, -1, Number.POSITIVE_INFINITY])(
    'retombe sur le défaut (3) pour keep invalide (%s), sans tout purger',
    async (keep) => {
      jest.spyOn(console, 'warn').mockImplementation(() => undefined);
      const { gens, scores } = twoSessions();
      const db = fakeDb(gens, scores);

      const result = await purgeOldScoreGenerations(
        db.prisma,
        'sial-paris-2026',
        { keep, batchSize: 50 },
      );

      expect(result.purgedGenerationIds).toEqual(['sial-1', 'sial-2']);
      expect(db.scores['sial-5']).toBe(120);
      jest.restoreAllMocks();
    },
  );

  it('relève keep = 1 à 2', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { gens, scores } = twoSessions();
    const db = fakeDb(gens, scores);

    await purgeOldScoreGenerations(db.prisma, 'sial-paris-2026', {
      keep: 1,
      batchSize: 50,
    });

    expect(db.scores['sial-4']).toBe(120);
    expect(db.scores['sial-3']).toBe(0);
    jest.restoreAllMocks();
  });

  it('garde la génération protégée (celle qui vient d’être importée), même hors fenêtre', async () => {
    const { gens, scores } = twoSessions();
    const db = fakeDb(gens, scores);

    await purgeOldScoreGenerations(db.prisma, 'sial-paris-2026', {
      keep: 1,
      protectedGenerationIds: ['sial-2'],
      batchSize: 50,
    });

    expect(db.scores['sial-2']).toBe(120);
    expect(db.generations.map((g) => g.id)).toContain('sial-2');
    expect(db.scores['sial-1']).toBe(0);
  });

  it('garde l’en-tête d’une génération référencée par une tâche SF (FK Restrict)', async () => {
    const { gens, scores } = twoSessions();
    const db = fakeDb(gens, scores, [
      {
        firstProductScoreGenerationId: 'sial-1',
        lastProductScoreGenerationId: 'sial-5',
      },
    ]);

    const result = await purgeOldScoreGenerations(
      db.prisma,
      'sial-paris-2026',
      { keep: 3, batchSize: 50 },
    );

    expect(result.keptHeaderIds).toEqual(['sial-1']);
    expect(db.generations.map((g) => g.id)).toContain('sial-1');
    expect(db.generations.map((g) => g.id)).not.toContain('sial-2');
    // Les lignes de score, jamais lues pour une génération ancienne, sont purgées.
    expect(db.scores['sial-1']).toBe(0);
  });

  it('supprime par lots, jusqu’au lot incomplet', async () => {
    const { gens, scores } = twoSessions();
    const db = fakeDb(gens, scores);

    await purgeOldScoreGenerations(db.prisma, 'sial-paris-2026', {
      keep: 4,
      batchSize: 50,
    });

    // 120 lignes, lots de 50 : 50 + 50 + 20.
    expect(db.batches).toEqual([
      { generationId: 'sial-1', limit: 50, deleted: 50 },
      { generationId: 'sial-1', limit: 50, deleted: 50 },
      { generationId: 'sial-1', limit: 50, deleted: 20 },
    ]);
  });

  it('ne fait rien quand le salon a au plus N générations', async () => {
    const { gens, scores } = twoSessions();
    const db = fakeDb(gens, scores);

    const result = await purgeOldScoreGenerations(
      db.prisma,
      'silmo-paris-2026',
      { keep: 3 },
    );

    expect(result.purgedGenerationIds).toEqual([]);
    expect(db.batches).toEqual([]);
  });
});

describe('deleteScoreGeneration', () => {
  it('supprime les lignes par lots puis l’en-tête, scopé session', async () => {
    const { gens, scores } = twoSessions();
    const db = fakeDb(gens, scores);

    const deleted = await deleteScoreGeneration(
      db.prisma,
      'sial-paris-2026',
      'sial-5',
      50,
    );

    expect(deleted).toBe(120);
    expect(db.scores['sial-5']).toBe(0);
    expect(db.generations.map((g) => g.id)).not.toContain('sial-5');
  });
});

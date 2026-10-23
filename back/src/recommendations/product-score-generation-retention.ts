import type { PrismaClient } from '@prisma/client';

/** Variable d'env : nombre de générations de scores gardées par salon (ticket #56). */
export const KEEP_SCORE_GENERATIONS_ENV = 'RECO_SCORE_KEEP_GENERATIONS';
export const DEFAULT_KEEP_SCORE_GENERATIONS = 3;

/**
 * Lignes supprimées par requête. Chaque lot est sa propre transaction implicite :
 * pas de transaction longue (cf. #39, timeout Prisma de 5 s), verrous courts.
 */
export const SCORE_DELETE_BATCH_SIZE = 50_000;

type RetentionPrisma = Pick<
  PrismaClient,
  '$executeRaw' | 'productScoreGeneration' | 'tacheSF'
>;

export type ScoreGenerationPurgeResult = {
  /** Générations dont les lignes de score ont été supprimées. */
  purgedGenerationIds: string[];
  /** En-têtes conservés (référencés par une tâche SF), scores vidés. */
  keptHeaderIds: string[];
  deletedScoreCount: number;
};

/**
 * Plancher de rétention : 2. Deux imports concurrents du même salon (ex. CLI
 * `data:import` pendant un run) créent chacun leur génération ; avec 1, le premier
 * à finir purgerait la génération de l'autre, encore en cours d'écriture.
 */
export const MIN_KEEP_SCORE_GENERATIONS = 2;

/**
 * Normalise une rétention : non entier ou < 1 → défaut (3) ; sinon au moins 2
 * (`MIN_KEEP_SCORE_GENERATIONS`). Ne renvoie jamais NaN : un `slice(0, NaN)`
 * viderait la fenêtre gardée et purgerait la génération active.
 */
export function normalizeKeepScoreGenerations(
  value: number | undefined,
  source = 'keep',
): number {
  if (value === undefined) {
    return DEFAULT_KEEP_SCORE_GENERATIONS;
  }
  if (!Number.isInteger(value) || value < 1) {
    console.warn(
      `[warn] ${source}=${value} invalide (entier >= ${MIN_KEEP_SCORE_GENERATIONS} attendu) : défaut ${DEFAULT_KEEP_SCORE_GENERATIONS}.`,
    );
    return DEFAULT_KEEP_SCORE_GENERATIONS;
  }
  if (value < MIN_KEEP_SCORE_GENERATIONS) {
    console.warn(
      `[warn] ${source}=${value} relevé à ${MIN_KEEP_SCORE_GENERATIONS} (imports concurrents du même salon).`,
    );
    return MIN_KEEP_SCORE_GENERATIONS;
  }
  return value;
}

/** Lit `RECO_SCORE_KEEP_GENERATIONS` (absent → 3, invalide → 3, minimum 2). */
export function keepScoreGenerationsFromEnv(
  env: NodeJS.ProcessEnv = process.env,
): number {
  const raw = env[KEEP_SCORE_GENERATIONS_ENV]?.trim();
  return normalizeKeepScoreGenerations(
    raw ? Number(raw) : undefined,
    KEEP_SCORE_GENERATIONS_ENV,
  );
}

/**
 * Supprime les lignes de score d'une génération par lots de `batchSize`.
 * Le sous-select passe par la clé primaire (`productScoreGenerationId` en tête) et
 * `ctid = ANY(ARRAY(...))` garantit un accès direct aux lignes (TID scan), sans
 * balayer la table. Retourne le nombre de lignes supprimées.
 */
export async function deleteGenerationScoresInBatches(
  prisma: Pick<PrismaClient, '$executeRaw'>,
  generationId: string,
  batchSize = SCORE_DELETE_BATCH_SIZE,
): Promise<number> {
  let total = 0;
  for (;;) {
    const deleted = await prisma.$executeRaw`
      DELETE FROM expo_exhibitor_product_score
      WHERE ctid = ANY(ARRAY(
        SELECT ctid FROM expo_exhibitor_product_score
        WHERE "productScoreGenerationId" = ${generationId}
        LIMIT ${batchSize}::int
      ))`;
    total += deleted;
    if (deleted < batchSize) {
      return total;
    }
  }
}

/** Ids, parmi `generationIds`, référencés par une tâche SF (FK `Restrict`). */
export async function findGenerationIdsReferencedByTasks(
  prisma: Pick<PrismaClient, 'tacheSF'>,
  generationIds: string[],
): Promise<Set<string>> {
  const tasks = await prisma.tacheSF.findMany({
    where: {
      OR: [
        { firstProductScoreGenerationId: { in: generationIds } },
        { lastProductScoreGenerationId: { in: generationIds } },
      ],
    },
    select: {
      firstProductScoreGenerationId: true,
      lastProductScoreGenerationId: true,
    },
  });
  const ids = new Set(generationIds);
  return new Set(
    tasks
      .flatMap((t) => [
        t.firstProductScoreGenerationId,
        t.lastProductScoreGenerationId,
      ])
      .filter((id) => ids.has(id)),
  );
}

/**
 * Supprime une génération (scores par lots, puis en-tête). Sert au nettoyage
 * d'un import en échec : la génération partielle ne doit laisser aucune ligne,
 * ni devenir la « dernière génération » lue par le catalogue.
 */
export async function deleteScoreGeneration(
  prisma: Pick<RetentionPrisma, '$executeRaw' | 'productScoreGeneration'>,
  sessionId: string,
  generationId: string,
  batchSize = SCORE_DELETE_BATCH_SIZE,
): Promise<number> {
  const deleted = await deleteGenerationScoresInBatches(
    prisma,
    generationId,
    batchSize,
  );
  await prisma.productScoreGeneration.deleteMany({
    where: { id: generationId, sessionId },
  });
  return deleted;
}

/**
 * Rétention des générations de scores d'UN salon (ticket #56).
 *
 * - Garde les `keep` générations les plus récentes de la session (dont l'active,
 *   la plus récente, lue par le catalogue, les priorités et la synchro SF) et
 *   toujours `protectedGenerationIds` (la génération qui vient d'être importée).
 * - Pour les autres : supprime les lignes de score par lots, puis l'en-tête.
 * - Une génération référencée par une tâche SF (`firstProductScoreGenerationId` /
 *   `lastProductScoreGenerationId`, FK `Restrict`) garde son en-tête : la tâche n'en
 *   lit que l'id et la date, jamais les scores (les snapshots lisent la dernière).
 * - Les `RecoJob` terminés qui pointaient vers une génération supprimée passent à
 *   `null` (FK `SetNull`) : historique du job conservé, scores non.
 *
 * Strictement scopé : seules les générations de `sessionId` sont considérées.
 * Aucune transaction englobante : chaque lot est autonome.
 */
export async function purgeOldScoreGenerations(
  prisma: RetentionPrisma,
  sessionId: string,
  options: {
    keep?: number;
    protectedGenerationIds?: string[];
    batchSize?: number;
  } = {},
): Promise<ScoreGenerationPurgeResult> {
  const keep =
    options.keep === undefined
      ? keepScoreGenerationsFromEnv()
      : normalizeKeepScoreGenerations(options.keep);
  const batchSize = options.batchSize ?? SCORE_DELETE_BATCH_SIZE;

  const generations = await prisma.productScoreGeneration.findMany({
    where: { sessionId },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    select: { id: true },
  });
  const kept = new Set([
    ...generations.slice(0, keep).map((g) => g.id),
    ...(options.protectedGenerationIds ?? []),
  ]);
  // Plus anciennes d'abord : si la purge s'arrête en route, il reste les récentes.
  const candidates = generations
    .filter((g) => !kept.has(g.id))
    .map((g) => g.id)
    .reverse();

  const result: ScoreGenerationPurgeResult = {
    purgedGenerationIds: [],
    keptHeaderIds: [],
    deletedScoreCount: 0,
  };
  if (candidates.length === 0) {
    return result;
  }

  const referencedByTask = await findGenerationIdsReferencedByTasks(
    prisma,
    candidates,
  );

  for (const generationId of candidates) {
    result.deletedScoreCount += await deleteGenerationScoresInBatches(
      prisma,
      generationId,
      batchSize,
    );
    result.purgedGenerationIds.push(generationId);
    if (referencedByTask.has(generationId)) {
      result.keptHeaderIds.push(generationId);
      continue;
    }
    await prisma.productScoreGeneration.deleteMany({
      where: { id: generationId, sessionId },
    });
  }
  return result;
}

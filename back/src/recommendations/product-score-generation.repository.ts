import type { PrismaClient } from '@prisma/client';

export type RecoSnapshotItem = { productId: string; score: number };

export async function getLatestProductScoreGenerationId(
  prisma: PrismaClient,
  sessionId: string,
): Promise<string | null> {
  // `sessionId` est requis : une génération « la plus récente » non scopée
  // mélangerait les salons (cloisonnement multi-session).
  const row = await prisma.productScoreGeneration.findFirst({
    where: { sessionId },
    orderBy: { createdAt: 'desc' },
    select: { id: true },
  });
  return row?.id ?? null;
}

export async function getExhibitorSnapshot(
  prisma: PrismaClient,
  productScoreGenerationId: string,
  exhibitorId: string,
): Promise<RecoSnapshotItem[]> {
  const rows = await prisma.exhibitorProductScore.findMany({
    where: { productScoreGenerationId, exhibitorId },
    orderBy: [{ score: 'desc' }, { productId: 'asc' }],
    select: { productId: true, score: true },
  });
  return rows.map((r) => ({ productId: r.productId, score: r.score }));
}

/** Tous les snapshots d’une génération, indexés par exposant (une requête SQL). */
export async function loadSnapshotsByExhibitorForGeneration(
  prisma: PrismaClient,
  productScoreGenerationId: string,
): Promise<Map<string, RecoSnapshotItem[]>> {
  const rows = await prisma.exhibitorProductScore.findMany({
    where: { productScoreGenerationId },
    orderBy: [{ exhibitorId: 'asc' }, { score: 'desc' }, { productId: 'asc' }],
    select: { exhibitorId: true, productId: true, score: true },
  });

  const byExhibitor = new Map<string, RecoSnapshotItem[]>();
  for (const row of rows) {
    const list = byExhibitor.get(row.exhibitorId);
    const item = { productId: row.productId, score: row.score };
    if (list) {
      list.push(item);
    } else {
      byExhibitor.set(row.exhibitorId, [item]);
    }
  }
  return byExhibitor;
}

/** Exposants avec au moins un score dans la dernière génération (de la session) et un email commercial. */
export async function listEligibleExhibitorIdsForLatestGeneration(
  prisma: PrismaClient,
  sessionId: string,
): Promise<string[]> {
  const latestId = await getLatestProductScoreGenerationId(prisma, sessionId);
  if (!latestId) {
    return [];
  }
  const rows = await prisma.exhibitorProductScore.findMany({
    where: {
      productScoreGenerationId: latestId,
      exhibitor: {
        OR: [
          { opportunityOwnerEmail: { not: null } },
          { salesRepEmail: { not: null } },
        ],
      },
    },
    select: { exhibitorId: true },
    distinct: ['exhibitorId'],
  });
  return rows.map((r) => r.exhibitorId);
}

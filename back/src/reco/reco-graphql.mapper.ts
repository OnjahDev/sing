import type { RecoJob } from '@prisma/client';

/** Mappe un RecoJob Prisma → forme GraphQL (URLs de download calculées si DONE). */
export function normalizeRecoJob(job: RecoJob) {
  const done = job.status === 'DONE';
  return {
    id: job.id,
    sessionId: job.sessionId,
    status: job.status,
    triggeredBy: job.triggeredBy,
    phase: job.phase,
    percent: job.percent,
    message: job.message,
    error: job.error,
    createdAt: job.createdAt,
    startedAt: job.startedAt,
    finishedAt: job.finishedAt,
    importedAt: job.importedAt,
    productScoreGenerationId: job.productScoreGenerationId,
    exhibitorCount: job.exhibitorCount,
    recommendationCount: job.recommendationCount,
    sfSyncStatus: job.sfSyncStatus,
    sfSyncMessage: job.sfSyncMessage,
    sfSyncStartedAt: job.sfSyncStartedAt,
    sfSyncFinishedAt: job.sfSyncFinishedAt,
    sfTasksCreated: job.sfTasksCreated,
    sfTasksUpdated: job.sfTasksUpdated,
    sfTasksSkipped: job.sfTasksSkipped,
    recommendationsDownloadUrl:
      done && job.recommendationsPath
        ? `/api/reco-jobs/${job.id}/recommendations.csv`
        : null,
    priorisationDownloadUrl:
      done && job.priorisationPath
        ? `/api/reco-jobs/${job.id}/priorisation.csv`
        : null,
  };
}

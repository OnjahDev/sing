import { normalizeRecoJob } from './reco-graphql.mapper';

const baseJobFields = {
  sessionId: 'silmo-paris-2026',
  engineJobId: 'eng-1',
  triggeredByUserId: null,
  updatedAt: new Date('2026-05-26T10:05:30Z'),
  sfSyncStatus: null,
  sfSyncMessage: null,
  sfSyncStartedAt: null,
  sfSyncFinishedAt: null,
  sfTasksCreated: null,
  sfTasksUpdated: null,
  sfTasksSkipped: null,
};

describe('normalizeRecoJob', () => {
  it('expose les compteurs et les URLs de téléchargement si DONE', () => {
    const job = {
      ...baseJobFields,
      id: 'job-1',
      status: 'DONE',
      triggeredBy: 'ADMIN',
      phase: 'done',
      percent: 100,
      message: null,
      error: null,
      createdAt: new Date('2026-05-26T10:00:00Z'),
      startedAt: new Date('2026-05-26T10:01:00Z'),
      finishedAt: new Date('2026-05-26T10:05:00Z'),
      importedAt: new Date('2026-05-26T10:05:30Z'),
      productScoreGenerationId: 'gen-1',
      exhibitorCount: 42,
      recommendationCount: 1200,
      recommendationsPath: '/tmp/recommendations.csv',
      priorisationPath: '/tmp/priorisation.csv',
    };

    expect(normalizeRecoJob(job)).toMatchObject({
      exhibitorCount: 42,
      recommendationCount: 1200,
      recommendationsDownloadUrl: '/api/reco-jobs/job-1/recommendations.csv',
      priorisationDownloadUrl: '/api/reco-jobs/job-1/priorisation.csv',
    });
  });

  it('expose les champs de sync SF', () => {
    const job = {
      ...baseJobFields,
      id: 'job-sf',
      status: 'DONE',
      triggeredBy: 'ADMIN',
      phase: 'done',
      percent: 100,
      message: null,
      error: null,
      createdAt: new Date('2026-06-01T16:13:00Z'),
      startedAt: new Date('2026-06-01T16:13:00Z'),
      finishedAt: new Date('2026-06-01T16:13:17Z'),
      importedAt: new Date('2026-06-01T16:13:17Z'),
      productScoreGenerationId: 'gen-1',
      exhibitorCount: 455,
      recommendationCount: 7414,
      recommendationsPath: '/tmp/recommendations.csv',
      priorisationPath: '/tmp/priorisation.csv',
      sfSyncStatus: 'DONE',
      sfSyncMessage: '10 créée(s), 0 mise(s) à jour, 445 ignorée(s)',
      sfSyncStartedAt: new Date('2026-06-01T16:13:17Z'),
      sfSyncFinishedAt: new Date('2026-06-01T16:13:50Z'),
      sfTasksCreated: 10,
      sfTasksUpdated: 0,
      sfTasksSkipped: 445,
    };

    expect(normalizeRecoJob(job)).toMatchObject({
      sfSyncStatus: 'DONE',
      sfSyncMessage: '10 créée(s), 0 mise(s) à jour, 445 ignorée(s)',
      sfTasksCreated: 10,
      sfTasksUpdated: 0,
      sfTasksSkipped: 445,
    });
  });

  it('ne renvoie pas de compteurs ni de download si le job est en cours', () => {
    const job = {
      ...baseJobFields,
      id: 'job-2',
      status: 'RUNNING',
      triggeredBy: 'CRON',
      phase: 'pipeline',
      percent: 30,
      message: 'Calcul…',
      error: null,
      createdAt: new Date(),
      startedAt: new Date(),
      finishedAt: null,
      importedAt: null,
      productScoreGenerationId: null,
      exhibitorCount: null,
      recommendationCount: null,
      recommendationsPath: null,
      priorisationPath: null,
    };

    expect(normalizeRecoJob(job)).toMatchObject({
      exhibitorCount: null,
      recommendationCount: null,
      recommendationsDownloadUrl: null,
      priorisationDownloadUrl: null,
      sfSyncStatus: null,
    });
  });
});

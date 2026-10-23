import { RecoJobService } from './reco-job.service';
import type { RecoImportService } from './reco-import.service';
import type { SfTaskAutoSyncService } from '../salesforce/sf-task-auto-sync.service';
import type { RecoJobConfig } from './reco-job.config';
import {
  generateTaxonomyArtifact,
  upsertTaxonomyArtifact,
  writeTaxonomyArtifactFile,
} from '../session/provisioning/taxonomy-provisioning.service';

jest.mock('../session/provisioning/taxonomy-provisioning.service', () => ({
  generateTaxonomyArtifact: jest.fn(),
  upsertTaxonomyArtifact: jest.fn(),
  writeTaxonomyArtifactFile: jest.fn(),
}));

const generateMock = generateTaxonomyArtifact as jest.Mock;
const upsertMock = upsertTaxonomyArtifact as jest.Mock;
const writeMock = writeTaxonomyArtifactFile as jest.Mock;

beforeEach(() => {
  generateMock.mockReset().mockResolvedValue({
    sessionId: 'silmo-paris-2026',
    generatedAt: '2026-06-16T00:00:00.000Z',
    dimensions: {},
  });
  upsertMock.mockReset().mockResolvedValue(39);
  writeMock.mockReset();
});

/** Stub minimal : pas de moteur configuré → `hasEngine()` renvoie false. */
function mockRecoConfig(): RecoJobConfig {
  return {
    recommenderUrl: undefined,
    callbackUrl: undefined,
    timeoutMs: 30000,
    hasEngine: () => false,
  } as unknown as RecoJobConfig;
}

function buildPrisma() {
  return {
    recoJob: {
      findUnique: jest.fn().mockResolvedValue({
        id: 'job-1',
        sessionId: 'silmo-paris-2026',
        status: 'RUNNING',
        engineJobId: 'eng-1',
        phase: 'running',
        percent: 50,
      }),
      update: jest.fn().mockResolvedValue({}),
    },
    expoSession: {
      // `sfTaskSyncEnabled: true` = salon autorisé à pousser : c'est l'hypothèse par défaut
      // des tests de synchro ci-dessous. Le cas « non autorisé » a son propre test.
      findUnique: jest.fn().mockResolvedValue({
        dataLakeSessionLabel: 'SILMO PARIS 2026',
        sfTaskSyncEnabled: true,
      }),
    },
  };
}

/** Saut de synchro, forme rendue par `SfTaskAutoSyncService.syncForLatestGeneration`. */
const NOT_CONFIGURED_OUTCOME = {
  status: 'skipped',
  reason: 'salesforce-not-configured',
  message: 'Salesforce non configuré',
} as const;

describe('RecoJobService — refresh taxonomie avant import', () => {
  it('rafraîchit la taxonomie de la session AVANT l’import des exposants', async () => {
    const prisma = buildPrisma();
    const importFromDir = jest.fn().mockResolvedValue({
      generationId: 'gen-1',
      exhibitorCount: 3,
      recommendationCount: 12,
      productCount: 100,
    });
    const importer = {
      importFromDir,
    } as unknown as RecoImportService;
    const sfAutoSync = {
      syncForLatestGeneration: jest
        .fn()
        .mockResolvedValue(NOT_CONFIGURED_OUTCOME),
    } as unknown as SfTaskAutoSyncService;

    const service = new RecoJobService(
      prisma as never,
      importer,
      sfAutoSync,
      mockRecoConfig(),
    );

    await service.applyEngineResult('job-1', {
      status: 'DONE',
      recommendationsPath: '/tmp/run/recommendations.csv',
    });

    const anyFunction: unknown = expect.any(Function);
    expect(generateMock).toHaveBeenCalledWith(
      'silmo-paris-2026',
      'SILMO PARIS 2026',
      expect.objectContaining({ onLog: anyFunction }),
    );
    expect(upsertMock).toHaveBeenCalledWith(prisma, expect.anything());
    // Option 1 : on upsert la table mais on ne RÉÉCRIT PAS l’artefact versionné.
    expect(writeMock).not.toHaveBeenCalled();
    // Ordre : upsert taxonomie strictement avant l’import des exposants.
    expect(upsertMock.mock.invocationCallOrder[0]).toBeLessThan(
      importFromDir.mock.invocationCallOrder[0],
    );
  });

  it('reste DONE et importe quand même si le refresh taxonomie échoue (best-effort)', async () => {
    generateMock.mockRejectedValue(new Error('DataLake indisponible'));
    const prisma = buildPrisma();
    const importFromDir = jest.fn().mockResolvedValue({
      generationId: 'gen-1',
      exhibitorCount: 3,
      recommendationCount: 12,
      productCount: 100,
    });
    const importer = {
      importFromDir,
    } as unknown as RecoImportService;
    const sfAutoSync = {
      syncForLatestGeneration: jest
        .fn()
        .mockResolvedValue(NOT_CONFIGURED_OUTCOME),
    } as unknown as SfTaskAutoSyncService;

    const service = new RecoJobService(
      prisma as never,
      importer,
      sfAutoSync,
      mockRecoConfig(),
    );

    await service.applyEngineResult('job-1', {
      status: 'DONE',
      recommendationsPath: '/tmp/run/recommendations.csv',
    });

    // L’import a tourné malgré l’échec du refresh…
    expect(importFromDir).toHaveBeenCalledTimes(1);
    // …et le job ne bascule pas en ERROR.
    const updates = prisma.recoJob.update.mock.calls.map(
      ([arg]: [{ data: Record<string, unknown> }]) => arg.data,
    );
    expect(updates.some((d) => d.status === 'DONE')).toBe(true);
    expect(updates.some((d) => d.status === 'ERROR')).toBe(false);
  });
});

describe('RecoJobService — sync SF post-import', () => {
  it('reste DONE même si la sync des tâches SF échoue', async () => {
    const prisma = buildPrisma();
    const importer = {
      importFromDir: jest.fn().mockResolvedValue({
        generationId: 'gen-1',
        exhibitorCount: 3,
        recommendationCount: 12,
        productCount: 100,
      }),
    } as unknown as RecoImportService;
    const syncForLatestGeneration = jest
      .fn()
      .mockRejectedValue(new Error('Salesforce indisponible'));
    const sfAutoSync = {
      syncForLatestGeneration,
    } as unknown as SfTaskAutoSyncService;

    const service = new RecoJobService(
      prisma as never,
      importer,
      sfAutoSync,
      mockRecoConfig(),
    );

    await service.applyEngineResult('job-1', {
      status: 'DONE',
      recommendationsPath: '/tmp/run/recommendations.csv',
    });

    expect(syncForLatestGeneration).toHaveBeenCalledTimes(1);

    const updates = prisma.recoJob.update.mock.calls.map(
      ([arg]: [{ data: Record<string, unknown> }]) => arg.data,
    );
    expect(updates.some((d) => d.status === 'DONE')).toBe(true);
    expect(updates.some((d) => d.sfSyncStatus === 'RUNNING')).toBe(true);
    expect(updates.some((d) => d.sfSyncStatus === 'ERROR')).toBe(true);
    expect(updates.some((d) => d.status === 'ERROR')).toBe(false);
  });

  it('enregistre DONE et les compteurs après sync SF réussie', async () => {
    const prisma = buildPrisma();
    const importer = {
      importFromDir: jest.fn().mockResolvedValue({
        generationId: 'gen-1',
        exhibitorCount: 455,
        recommendationCount: 7414,
        productCount: 200,
      }),
    } as unknown as RecoImportService;
    const sfAutoSync = {
      syncForLatestGeneration: jest.fn().mockResolvedValue({
        status: 'done',
        result: {
          dryRun: false,
          exhibitorCount: 455,
          summary: { created: 10, updated: 0, unchanged: 0, skipped: 445 },
          exhibitors: [],
        },
      }),
    } as unknown as SfTaskAutoSyncService;

    const service = new RecoJobService(
      prisma as never,
      importer,
      sfAutoSync,
      mockRecoConfig(),
    );

    await service.applyEngineResult('job-1', {
      status: 'DONE',
      recommendationsPath: '/tmp/run/recommendations.csv',
    });

    const updates = prisma.recoJob.update.mock.calls.map(
      ([arg]: [{ data: Record<string, unknown> }]) => arg.data,
    );
    expect(updates).toContainEqual(
      expect.objectContaining({
        sfSyncStatus: 'DONE',
        sfTasksCreated: 10,
        sfTasksUpdated: 0,
        sfTasksSkipped: 445,
      }),
    );
  });

  it('marque SKIPPED si Salesforce non configuré', async () => {
    const prisma = buildPrisma();
    const importer = {
      importFromDir: jest.fn().mockResolvedValue({
        generationId: 'gen-1',
        exhibitorCount: 1,
        recommendationCount: 1,
        productCount: 1,
      }),
    } as unknown as RecoImportService;
    const sfAutoSync = {
      syncForLatestGeneration: jest
        .fn()
        .mockResolvedValue(NOT_CONFIGURED_OUTCOME),
    } as unknown as SfTaskAutoSyncService;

    const service = new RecoJobService(
      prisma as never,
      importer,
      sfAutoSync,
      mockRecoConfig(),
    );

    await service.applyEngineResult('job-1', {
      status: 'DONE',
      recommendationsPath: '/tmp/run/recommendations.csv',
    });

    const updates = prisma.recoJob.update.mock.calls.map(
      ([arg]: [{ data: Record<string, unknown> }]) => arg.data,
    );
    expect(updates).toContainEqual(
      expect.objectContaining({
        sfSyncStatus: 'SKIPPED',
        sfSyncMessage: 'Salesforce non configuré',
      }),
    );
  });

  // Le cœur du correctif : c'est ce test qui aurait empêché les 6285 tâches créées en
  // production le 28/07/2026 par un simple clic « Ajouter » sur GOURMET SELECTION 2027.
  it('ne pousse aucune tâche si le salon n’a pas autorisé la synchro', async () => {
    const prisma = buildPrisma();
    prisma.expoSession.findUnique.mockResolvedValue({
      dataLakeSessionLabel: 'GOURMET SELECTION 2027',
      sfTaskSyncEnabled: false,
    });
    const importer = {
      importFromDir: jest.fn().mockResolvedValue({
        generationId: 'gen-1',
        exhibitorCount: 6285,
        recommendationCount: 90000,
        productCount: 200,
      }),
    } as unknown as RecoImportService;
    const syncForLatestGeneration = jest.fn();
    const sfAutoSync = {
      syncForLatestGeneration,
    } as unknown as SfTaskAutoSyncService;

    const service = new RecoJobService(
      prisma as never,
      importer,
      sfAutoSync,
      mockRecoConfig(),
    );

    await service.applyEngineResult('job-1', {
      status: 'DONE',
      recommendationsPath: '/tmp/run/recommendations.csv',
    });

    // Aucun appel à Salesforce, et l'import des scores reste un succès.
    expect(syncForLatestGeneration).not.toHaveBeenCalled();
    const updates = prisma.recoJob.update.mock.calls.map(
      ([arg]: [{ data: Record<string, unknown> }]) => arg.data,
    );
    expect(updates.some((d) => d.status === 'DONE')).toBe(true);
    expect(updates.some((d) => d.sfSyncStatus === 'RUNNING')).toBe(false);
    // La raison est écrite : un saut silencieux serait aussi grave que la pousse.
    expect(
      updates.some(
        (d) =>
          d.sfSyncStatus === 'SKIPPED' &&
          typeof d.sfSyncMessage === 'string' &&
          d.sfSyncMessage.includes('désactivée'),
      ),
    ).toBe(true);
  });

  it('ne déclenche pas la sync SF si aucune génération importée', async () => {
    const prisma = buildPrisma();
    const importer = {
      importFromDir: jest.fn().mockResolvedValue({
        generationId: null,
        exhibitorCount: 0,
        recommendationCount: 0,
        productCount: 0,
      }),
    } as unknown as RecoImportService;
    const syncForLatestGeneration = jest.fn();
    const sfAutoSync = {
      syncForLatestGeneration,
    } as unknown as SfTaskAutoSyncService;

    const service = new RecoJobService(
      prisma as never,
      importer,
      sfAutoSync,
      mockRecoConfig(),
    );

    await service.applyEngineResult('job-1', {
      status: 'DONE',
      recommendationsPath: '/tmp/run/recommendations.csv',
    });

    expect(syncForLatestGeneration).not.toHaveBeenCalled();
  });
});

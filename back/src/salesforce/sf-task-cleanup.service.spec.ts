import { BadRequestException } from '@nestjs/common';
import { parseSalesforceConfig } from './salesforce.config';
import { listEligibleExhibitorIdsForLatestGeneration } from '../recommendations/product-score-generation.repository';
import { SfTaskCleanupService } from './sf-task-cleanup.service';

jest.mock('./salesforce.config', () => ({
  parseSalesforceConfig: jest.fn(),
}));
jest.mock('../recommendations/product-score-generation.repository', () => ({
  listEligibleExhibitorIdsForLatestGeneration: jest.fn(),
}));

const mockedParseConfig = parseSalesforceConfig as jest.MockedFunction<
  typeof parseSalesforceConfig
>;
const mockedEligible =
  listEligibleExhibitorIdsForLatestGeneration as jest.MockedFunction<
    typeof listEligibleExhibitorIdsForLatestGeneration
  >;

const INTEGRATION_USER = 'vasintegration@comexposium.com';

type TacheRow = {
  sfTaskId: string;
  exhibitorId: string;
  exhibitor: { companyName: string };
};

function buildPrisma(options: {
  sfTaskSyncEnabled?: boolean;
  tasks?: TacheRow[];
  runningDeletion?: boolean;
}) {
  const tasks = options.tasks ?? [];
  return {
    expoSession: {
      findUnique: jest.fn().mockResolvedValue({
        sfTaskSyncEnabled: options.sfTaskSyncEnabled ?? false,
        displayName: 'Gourmet Selection 2027',
      }),
    },
    tacheSF: {
      findMany: jest.fn().mockResolvedValue(tasks),
      deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
    },
    sfTaskSyncRun: {
      findFirst: jest
        .fn()
        .mockResolvedValue(options.runningDeletion ? { id: 'run-0' } : null),
      create: jest
        .fn()
        .mockImplementation(({ data }: { data: Record<string, unknown> }) =>
          Promise.resolve({
            id: 'run-1',
            sessionId: data.sessionId,
            status: 'RUNNING',
            processed: 0,
            total: data.total,
            deleted: 0,
            skipped: 0,
            error: null,
            startedAt: new Date(0),
            finishedAt: null,
          }),
        ),
      update: jest.fn().mockResolvedValue({}),
      updateMany: jest.fn().mockResolvedValue({ count: 0 }),
    },
    sfTaskSyncRunItem: { createMany: jest.fn().mockResolvedValue({}) },
  };
}

function buildSalesforce(overrides: Record<string, unknown> = {}) {
  return {
    getTasksByIds: jest.fn().mockResolvedValue([]),
    deleteTasks: jest.fn().mockResolvedValue([]),
    ...overrides,
  };
}

/** Attend que le job lancé en arrière-plan par `startDeletion` ait fini son cycle. */
async function flushBackgroundJob(): Promise<void> {
  for (let i = 0; i < 20; i += 1) {
    await Promise.resolve();
  }
}

describe('SfTaskCleanupService', () => {
  const originalDryRun = process.env.SF_TASK_SYNC_DRY_RUN;

  beforeEach(() => {
    mockedParseConfig.mockReset();
    mockedEligible.mockReset();
    mockedParseConfig.mockReturnValue({ username: INTEGRATION_USER } as never);
    mockedEligible.mockResolvedValue([]);
    // Défaut des tests : écriture réelle (comportement prod). Le cas dry-run est explicite.
    delete process.env.SF_TASK_SYNC_DRY_RUN;
  });

  afterAll(() => {
    if (originalDryRun === undefined) {
      delete process.env.SF_TASK_SYNC_DRY_RUN;
    } else {
      process.env.SF_TASK_SYNC_DRY_RUN = originalDryRun;
    }
  });

  describe('previewSync', () => {
    it('sépare les tâches à créer de celles à mettre à jour', async () => {
      mockedEligible.mockResolvedValue(['exh-1', 'exh-2', 'exh-3']);
      const prisma = buildPrisma({
        tasks: [
          {
            sfTaskId: '00T1',
            exhibitorId: 'exh-1',
            exhibitor: { companyName: 'A' },
          },
        ],
      });
      const service = new SfTaskCleanupService(
        prisma as never,
        buildSalesforce() as never,
      );

      const preview = await service.previewSync('gourmet-selection-2027');

      expect(preview.eligibleExhibitorCount).toBe(3);
      // Le chiffre qui doit apparaître dans la modale avant d'autoriser la synchro.
      expect(preview.tasksToCreate).toBe(2);
      expect(preview.tasksToUpdate).toBe(1);
      expect(preview.existingTaskCount).toBe(1);
    });
  });

  describe('previewDeletion', () => {
    it('exclut des supprimables les tâches créées par un humain et compte celles déjà traitées', async () => {
      const prisma = buildPrisma({
        tasks: [
          {
            sfTaskId: '00T1',
            exhibitorId: 'exh-1',
            exhibitor: { companyName: 'A' },
          },
          {
            sfTaskId: '00T2',
            exhibitorId: 'exh-2',
            exhibitor: { companyName: 'B' },
          },
          {
            sfTaskId: '00T3',
            exhibitorId: 'exh-3',
            exhibitor: { companyName: 'C' },
          },
        ],
      });
      const salesforce = buildSalesforce({
        getTasksByIds: jest.fn().mockResolvedValue([
          {
            Id: '00T1',
            Status: 'Not Started',
            Statut_VAS__c: 'Non contacté',
            CreatedBy: { Username: INTEGRATION_USER },
          },
          // Travaillée par un commercial : supprimable, mais on doit l'annoncer.
          {
            Id: '00T2',
            Status: 'Completed',
            Statut_VAS__c: 'Vendu',
            CreatedBy: { Username: INTEGRATION_USER },
          },
          // Créée à la main : jamais supprimée.
          {
            Id: '00T3',
            Status: 'Not Started',
            CreatedBy: { Username: 'commercial@comexposium.com' },
          },
        ]),
      });
      const service = new SfTaskCleanupService(
        prisma as never,
        salesforce as never,
      );

      const preview = await service.previewDeletion('gourmet-selection-2027');

      expect(preview.deletable).toBe(2);
      expect(preview.foreign).toBe(1);
      expect(preview.handledBySalesRep).toBe(1);
      expect(preview.alreadyAbsent).toBe(0);
    });

    it('compte comme déjà absentes les tâches introuvables dans Salesforce', async () => {
      const prisma = buildPrisma({
        tasks: [
          {
            sfTaskId: '00T1',
            exhibitorId: 'exh-1',
            exhibitor: { companyName: 'A' },
          },
        ],
      });
      const service = new SfTaskCleanupService(
        prisma as never,
        buildSalesforce() as never,
      );

      const preview = await service.previewDeletion('gourmet-selection-2027');

      expect(preview.localTaskCount).toBe(1);
      expect(preview.presentInSalesforce).toBe(0);
      expect(preview.alreadyAbsent).toBe(1);
      expect(preview.deletable).toBe(0);
    });
  });

  describe('startDeletion', () => {
    it('refuse tant que la synchro du salon est active', async () => {
      const prisma = buildPrisma({ sfTaskSyncEnabled: true });
      const service = new SfTaskCleanupService(
        prisma as never,
        buildSalesforce() as never,
      );

      // Sinon le recalcul suivant recréerait tout : une suppression pour rien.
      await expect(
        service.startDeletion(
          'gourmet-selection-2027',
          'admin@comexposium.com',
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(prisma.sfTaskSyncRun.create).not.toHaveBeenCalled();
    });

    // Le périmètre ne doit jamais être dérivé de Salesforce : il vient des TacheSF du
    // salon, et l'instruction destructrice locale reporte elle aussi le filtre session.
    it('ne sort jamais du périmètre du salon', async () => {
      const prisma = buildPrisma({
        tasks: [
          {
            sfTaskId: '00T1',
            exhibitorId: 'exh-1',
            exhibitor: { companyName: 'A' },
          },
        ],
      });
      const salesforce = buildSalesforce({
        getTasksByIds: jest
          .fn()
          .mockResolvedValue([
            { Id: '00T1', CreatedBy: { Username: INTEGRATION_USER } },
          ]),
        deleteTasks: jest
          .fn()
          .mockResolvedValue([{ id: '00T1', success: true }]),
      });
      const service = new SfTaskCleanupService(
        prisma as never,
        salesforce as never,
      );

      await service.startDeletion('gourmet-selection-2027', 'admin@x.fr');
      await flushBackgroundJob();

      // Les candidates sont lues via la relation exposant → session.
      expect(prisma.tacheSF.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { exhibitor: { sessionId: 'gourmet-selection-2027' } },
        }),
      );
      // Salesforce n'est interrogé que sur ces ids-là, jamais par requête ouverte.
      expect(salesforce.getTasksByIds).toHaveBeenCalledWith(['00T1']);
      // Et la purge locale reste bornée au même salon.
      expect(prisma.tacheSF.deleteMany).toHaveBeenCalledWith({
        where: {
          sfTaskId: { in: ['00T1'] },
          exhibitor: { sessionId: 'gourmet-selection-2027' },
        },
      });
    });

    // Staging partage l'org Salesforce de PRODUCTION : `SF_TASK_SYNC_DRY_RUN` est sa seule
    // protection, et la synchro la respecte déjà. Une suppression est une écriture comme
    // une autre — sans ce test, l'écran laisserait croire au dry-run tout en supprimant
    // pour de vrai des tâches de production.
    it('ne touche ni Salesforce ni la base en dry-run', async () => {
      process.env.SF_TASK_SYNC_DRY_RUN = 'true';
      const prisma = buildPrisma({
        tasks: [
          {
            sfTaskId: '00T1',
            exhibitorId: 'exh-1',
            exhibitor: { companyName: 'A' },
          },
        ],
      });
      const salesforce = buildSalesforce({
        getTasksByIds: jest
          .fn()
          .mockResolvedValue([
            { Id: '00T1', CreatedBy: { Username: INTEGRATION_USER } },
          ]),
      });
      const service = new SfTaskCleanupService(
        prisma as never,
        salesforce as never,
      );

      await service.startDeletion('gourmet-selection-2027', 'admin@x.fr');
      await flushBackgroundJob();

      expect(salesforce.deleteTasks).not.toHaveBeenCalled();
      // Les lignes locales restent : la manip doit pouvoir être rejouée à l'identique.
      expect(prisma.tacheSF.deleteMany).not.toHaveBeenCalled();
      // Le run est marqué en simulation, et annonce ce qu'il AURAIT supprimé.
      const markedDryRun: unknown = expect.objectContaining({ dryRun: true });
      const finishedAsSimulation: unknown = expect.objectContaining({
        status: 'DONE',
        deleted: 1,
      });
      expect(prisma.sfTaskSyncRun.create).toHaveBeenCalledWith(
        expect.objectContaining({ data: markedDryRun }),
      );
      expect(prisma.sfTaskSyncRun.update).toHaveBeenCalledWith(
        expect.objectContaining({ data: finishedAsSimulation }),
      );
    });

    it('ne supprime jamais une tâche créée par un humain', async () => {
      const prisma = buildPrisma({
        tasks: [
          {
            sfTaskId: '00T1',
            exhibitorId: 'exh-1',
            exhibitor: { companyName: 'A' },
          },
          {
            sfTaskId: '00T2',
            exhibitorId: 'exh-2',
            exhibitor: { companyName: 'B' },
          },
        ],
      });
      const deleteTasks = jest
        .fn()
        .mockResolvedValue([{ id: '00T1', success: true }]);
      const salesforce = buildSalesforce({
        getTasksByIds: jest.fn().mockResolvedValue([
          { Id: '00T1', CreatedBy: { Username: INTEGRATION_USER } },
          { Id: '00T2', CreatedBy: { Username: 'commercial@comexposium.com' } },
        ]),
        deleteTasks,
      });
      const service = new SfTaskCleanupService(
        prisma as never,
        salesforce as never,
      );

      const job = await service.startDeletion(
        'gourmet-selection-2027',
        'admin@comexposium.com',
      );
      await flushBackgroundJob();

      expect(job.status).toBe('RUNNING');
      expect(deleteTasks).toHaveBeenCalledTimes(1);
      expect(deleteTasks).toHaveBeenCalledWith(['00T1']);
      // La ligne locale ne part que pour la tâche réellement supprimée côté Salesforce.
      expect(prisma.tacheSF.deleteMany).toHaveBeenCalledWith({
        where: {
          sfTaskId: { in: ['00T1'] },
          exhibitor: { sessionId: 'gourmet-selection-2027' },
        },
      });
    });
  });
});

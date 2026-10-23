import { parseSalesforceConfig } from './salesforce.config';
import { parseSfTaskSyncConfig } from './sf-task-sync.config';
import { updateSFTasksLifecycle } from './sf-tasks.service';
import { SfTaskAutoSyncService } from './sf-task-auto-sync.service';

jest.mock('./salesforce.config', () => ({
  parseSalesforceConfig: jest.fn(),
}));
jest.mock('./sf-task-sync.config', () => ({
  parseSfTaskSyncConfig: jest.fn(),
}));
jest.mock('./sf-tasks.service', () => ({
  updateSFTasksLifecycle: jest.fn(),
}));

const mockedParseConfig = parseSalesforceConfig as jest.MockedFunction<
  typeof parseSalesforceConfig
>;
const mockedParseSyncConfig = parseSfTaskSyncConfig as jest.MockedFunction<
  typeof parseSfTaskSyncConfig
>;
const mockedLifecycle = updateSFTasksLifecycle as jest.MockedFunction<
  typeof updateSFTasksLifecycle
>;

function buildService(sfTaskSyncEnabled = true) {
  const prisma = {
    expoSession: {
      findUnique: jest.fn().mockResolvedValue({ sfTaskSyncEnabled }),
    },
  } as never;
  const datalake = {
    getSalesforceUserIdByEmail: jest.fn(),
    getSalesforceAccountIdByCompanyName: jest.fn(),
    getSalesforceOpportunityIdByCompanyName: jest.fn(),
  } as never;
  const salesforce = {
    getTask: jest.fn(),
    updateTask: jest.fn(),
  } as never;
  return new SfTaskAutoSyncService(prisma, datalake, salesforce);
}

describe('SfTaskAutoSyncService', () => {
  beforeEach(() => {
    mockedParseConfig.mockReset();
    mockedParseSyncConfig.mockReset();
    mockedLifecycle.mockReset();
    mockedParseSyncConfig.mockReturnValue({ dryRun: false });
  });

  it('saute si Salesforce non configuré', async () => {
    mockedParseConfig.mockImplementation(() => {
      throw new Error('config absente');
    });
    const outcome = await buildService().syncForLatestGeneration();
    expect(outcome).toEqual({
      status: 'skipped',
      reason: 'salesforce-not-configured',
      message: 'Salesforce non configuré',
    });
    expect(mockedLifecycle).not.toHaveBeenCalled();
  });

  // Seconde garde, volontairement redondante avec celle de `RecoJobService` : c'est le
  // dernier point commun à tous les déclencheurs de synchro.
  it('saute si le salon n’a pas autorisé la synchro', async () => {
    mockedParseConfig.mockReturnValue({} as never);
    const outcome = await buildService(false).syncForLatestGeneration({
      sessionId: 'gourmet-selection-2027',
    });
    expect(outcome).toMatchObject({
      status: 'skipped',
      reason: 'session-sync-disabled',
    });
    expect(mockedLifecycle).not.toHaveBeenCalled();
  });

  it('lance le cycle de vie si Salesforce configuré et salon autorisé', async () => {
    mockedParseConfig.mockReturnValue({} as never);
    mockedParseSyncConfig.mockReturnValue({ dryRun: false });
    mockedLifecycle.mockResolvedValue({
      dryRun: false,
      exhibitorCount: 0,
      summary: { created: 0, updated: 0, unchanged: 0, skipped: 0 },
      exhibitors: [],
    });
    const outcome = await buildService().syncForLatestGeneration();
    expect(mockedLifecycle).toHaveBeenCalledTimes(1);
    expect(outcome.status).toBe('done');
  });
});

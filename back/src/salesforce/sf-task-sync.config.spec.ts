import { parseSfTaskSyncConfig } from './sf-task-sync.config';

describe('parseSfTaskSyncConfig', () => {
  it('retourne dryRun=false si vars absentes', () => {
    expect(parseSfTaskSyncConfig({})).toEqual({ dryRun: false });
  });

  it('active le dry-run via SF_TASK_SYNC_DRY_RUN', () => {
    expect(
      parseSfTaskSyncConfig({ SF_TASK_SYNC_DRY_RUN: 'true' }),
    ).toMatchObject({ dryRun: true });
    expect(parseSfTaskSyncConfig({ SF_TASK_SYNC_DRY_RUN: '1' })).toMatchObject({
      dryRun: true,
    });
    expect(
      parseSfTaskSyncConfig({ SF_TASK_SYNC_DRY_RUN: 'false' }),
    ).toMatchObject({ dryRun: false });
  });
});

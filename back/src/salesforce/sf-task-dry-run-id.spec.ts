import {
  buildDryRunSfTaskId,
  DRY_RUN_SF_TASK_ID_PREFIX,
  DRY_RUN_SF_TASK_ID_SUFFIX_LENGTH,
  isDryRunSfTaskId,
} from './sf-task-dry-run-id';

describe('sf-task-dry-run-id', () => {
  it('buildDryRunSfTaskId = préfixe + suffixe de 5 caractères', () => {
    const id = buildDryRunSfTaskId();
    expect(id.startsWith(DRY_RUN_SF_TASK_ID_PREFIX)).toBe(true);
    expect(id).toHaveLength(
      DRY_RUN_SF_TASK_ID_PREFIX.length + DRY_RUN_SF_TASK_ID_SUFFIX_LENGTH,
    );
    expect(id.slice(DRY_RUN_SF_TASK_ID_PREFIX.length)).toMatch(/^[0-9a-f]{5}$/);
  });

  it('isDryRunSfTaskId détecte les ids simulés', () => {
    expect(isDryRunSfTaskId('00TDRYRUN_abc123')).toBe(true);
    expect(isDryRunSfTaskId('00TREAL000001')).toBe(false);
  });
});

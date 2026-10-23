import { randomBytes } from 'node:crypto';

/** Préfixe des Task Salesforce simulées (dry-run, base locale uniquement). */
export const DRY_RUN_SF_TASK_ID_PREFIX = '00TDRYRUN_';

/** Longueur du suffixe aléatoire après le préfixe (ex. `00TDRYRUN_a1b2c`). */
export const DRY_RUN_SF_TASK_ID_SUFFIX_LENGTH = 5;

export const SF_TASK_STATUS_DRY_RUN = 'Dry Run';

export function buildDryRunSfTaskId(): string {
  const suffix = randomBytes(8)
    .toString('hex')
    .slice(0, DRY_RUN_SF_TASK_ID_SUFFIX_LENGTH);
  return `${DRY_RUN_SF_TASK_ID_PREFIX}${suffix}`;
}

export function isDryRunSfTaskId(sfTaskId: string): boolean {
  return sfTaskId.trim().startsWith(DRY_RUN_SF_TASK_ID_PREFIX);
}

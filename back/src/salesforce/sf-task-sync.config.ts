export type SfTaskSyncConfig = {
  /**
   * Dry-run : joue tout le pipeline (auth, queries, calcul du cycle de vie) mais
   * n'écrit jamais sur Salesforce. Pour staging, qui partage la prod SF (pas de
   * SF de staging) : `SF_TASK_SYNC_DRY_RUN=true` évite de polluer la prod.
   * Absent/invalide = `false` (écriture réelle, comportement prod par défaut).
   */
  dryRun: boolean;
};

function parseBool(raw: string | undefined): boolean {
  if (raw == null) {
    return false;
  }
  return ['1', 'true', 'yes', 'on'].includes(raw.trim().toLowerCase());
}

/** Parse les variables d'env du batch auto-sync post-reco (pas la CLI). */
export function parseSfTaskSyncConfig(
  env: NodeJS.ProcessEnv = process.env,
): SfTaskSyncConfig {
  return {
    dryRun: parseBool(env.SF_TASK_SYNC_DRY_RUN),
  };
}

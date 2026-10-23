import { parseSfTaskSyncConfig } from './sf-task-sync.config';

/**
 * Écriture Salesforce tentée alors que l'environnement est en dry-run.
 *
 * Classe dédiée pour être reconnaissable dans les logs : si elle apparaît, ce n'est pas
 * une panne, c'est un chemin de code qui a oublié de tenir compte du dry-run.
 */
export class SalesforceDryRunWriteError extends Error {
  constructor(operation: string) {
    super(
      `Écriture Salesforce « ${operation} » refusée : cet environnement est en dry-run ` +
        '(SF_TASK_SYNC_DRY_RUN). Staging partage l’org Salesforce de PRODUCTION, aucune ' +
        'écriture ne doit en partir. Pour une intervention délibérée, relancer la commande ' +
        'avec --force.',
    );
    this.name = 'SalesforceDryRunWriteError';
  }
}

/**
 * Dernier rempart avant toute écriture Salesforce (création, mise à jour, suppression).
 *
 * Il n'existe pas d'org Salesforce de dev : staging pointe sur la PRODUCTION et ne s'en
 * protège que par `SF_TASK_SYNC_DRY_RUN`. Ce drapeau était jusqu'ici appliqué chez les
 * appelants — cinq endroits, dont un (`scripts/salesforce-task.ts`) qui l'ignorait, si
 * bien que `task:rm` supprimait de vraies tâches de production depuis staging.
 *
 * En le plaçant sur les fonctions qui émettent réellement la requête HTTP, la question ne
 * se repose plus à chaque nouvel appelant : oublier le dry-run devient impossible plutôt
 * qu'improbable. Les chemins légitimes court-circuitent tous bien en amont, donc ceci ne
 * doit jamais lever en fonctionnement normal.
 */
export function assertSalesforceWriteAllowed(operation: string): void {
  if (parseSfTaskSyncConfig(process.env).dryRun) {
    throw new SalesforceDryRunWriteError(operation);
  }
}

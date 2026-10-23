import { stdout } from 'node:process';

import { SfReportApp } from '../ui/SfReportApp.js';
import { renderWizard } from '../ui/renderWizard.js';
import type { SfReportState } from '../state/sfReportState.js';

const RED = '\x1b[31m';
const DIM = '\x1b[2m';
const RESET = '\x1b[0m';

/**
 * Wizard d'audit des tâches Salesforce : liste des batchs de synchronisation
 * (recalculs ayant créé/mis à jour des tâches), récap d'un batch, puis détail
 * filtrable (action + recherche exposant), toujours scopé au batch.
 */
export async function runSfReportWizard(): Promise<void> {
  const finalState = await renderWizard<SfReportState>((onExit) => (
    <SfReportApp onExit={onExit} />
  ));

  if (finalState.step === 'error' && finalState.error) {
    stdout.write(`${RED}✗ Audit SF : ${finalState.error}${RESET}\n`);
  } else {
    stdout.write(`${DIM}Audit SF terminé.${RESET}\n`);
  }
}

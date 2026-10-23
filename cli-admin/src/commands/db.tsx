import { stdout } from 'node:process';

import { DbApp } from '../ui/DbApp.js';
import { renderWizard } from '../ui/renderWizard.js';
import type { DbWizardState } from '../state/dbWizardState.js';

const GREEN = '\x1b[32m';
const RED = '\x1b[31m';
const DIM = '\x1b[2m';
const RESET = '\x1b[0m';

export async function runDbWizard(): Promise<void> {
  const finalState = await renderWizard<DbWizardState>((onExit) => <DbApp onExit={onExit} />);

  switch (finalState.step) {
    case 'done': {
      const code = finalState.exitCode ?? -1;
      if (code === 0) {
        const verb = finalState.action === 'restore' ? 'Restore' : 'Dump';
        stdout.write(`${GREEN}✓ ${verb} ${finalState.env} OK${RESET}\n`);
        stdout.write(`${DIM}  dumps : /srv/vas-dumps${RESET}\n`);
      } else {
        stdout.write(`${RED}✗ ${finalState.action} ${finalState.env} échoué (exit ${code})${RESET}\n`);
      }
      break;
    }
    case 'error': {
      const [head, ...rest] = (finalState.runError ?? 'erreur inconnue').split('\n');
      stdout.write(`${RED}✗ ${finalState.action} interrompu : ${head}${RESET}\n`);
      for (const line of rest) {
        stdout.write(`${RED}  ${line}${RESET}\n`);
      }
      break;
    }
    case 'cancelled':
      stdout.write(`${DIM}Wizard annulé.${RESET}\n`);
      break;
    default:
      stdout.write(`Wizard terminé dans l'état ${finalState.step}.\n`);
  }
}

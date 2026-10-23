import { stdout } from 'node:process';

import { App } from '../ui/App.js';
import { renderWizard } from '../ui/renderWizard.js';
import type { WizardState } from '../state/wizardState.js';
import { envConfig } from '../services/env.js';

const GREEN = '\x1b[32m';
const RED = '\x1b[31m';
const DIM = '\x1b[2m';
const RESET = '\x1b[0m';

export async function runDeployWizard(): Promise<void> {
  const finalState = await renderWizard<WizardState>((onExit) => <App onExit={onExit} />);

  switch (finalState.step) {
    case 'done': {
      if (finalState.runError) {
        const [head, ...rest] = finalState.runError.split('\n');
        stdout.write(`${RED}✗ Deploy interrompu : ${head}${RESET}\n`);
        for (const line of rest) {
          stdout.write(`${RED}  ${line}${RESET}\n`);
        }
        break;
      }
      // Le récap suit l'environnement réellement déployé : il annonçait « staging »
      // et l'URL de staging même après un deploy PROD.
      const cfg = envConfig(finalState.env);
      const code = finalState.exitCode ?? -1;
      if (code === 0) {
        stdout.write(`${GREEN}✓ Deploy ${cfg.name} OK${RESET}\n`);
        stdout.write(`${DIM}  ${cfg.url}${RESET}\n`);
        stdout.write(`${DIM}  ${cfg.logsCommand}${RESET}\n`);
      } else {
        stdout.write(`${RED}✗ Deploy ${cfg.name} échoué (exit ${code})${RESET}\n`);
        stdout.write(`${DIM}  ${cfg.logsCommand}${RESET}\n`);
      }
      break;
    }
    case 'cancelled':
      stdout.write(`${DIM}Wizard annulé.${RESET}\n`);
      break;
    case 'ff-error':
      stdout.write(`${RED}✗ Pb de merge : ${finalState.ffError}${RESET}\n`);
      break;
    default:
      stdout.write(`Wizard terminé dans l'état ${finalState.step}.\n`);
  }
}

import { createInterface } from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';

import { printHelp } from './commands/help.js';
import { runDeployWizard } from './commands/deploy.js';
import { runDbWizard } from './commands/db.js';
import { runDeliver } from './commands/deliver.js';
import { runDistCheck } from './commands/distCheck.js';
import { runSfReportWizard } from './commands/sfReport.js';
import { WizardInterrupted } from './ui/renderWizard.js';

const PROMPT = 'cli-admin > ';
const BANNER = `cli-admin — REPL d'administration (tape "help" pour voir les commandes, "exit" pour quitter)\n`;
const DIM = '\x1b[2m';
const RESET = '\x1b[0m';
const HISTORY_SIZE = 100;

/**
 * Boucle du REPL, avec une seule règle structurante : **readline et Ink ne
 * partagent jamais stdin**.
 *
 * L'interface readline n'existe que le temps de lire une ligne, puis elle est
 * fermée avant d'exécuter quoi que ce soit. `rl.pause()` ne suffit pas : une
 * interface seulement pausée continue de recevoir les touches, parce qu'Ink lit
 * stdin en mode paused (`stdin.read()` depuis un listener 'readable'), ce qui
 * ré-émet des événements 'data' que le parseur keypress de readline consomme
 * aussi. Conséquences observées avec l'ancien modèle : Ctrl+C pendant un wizard
 * fermait l'interface (donc tuait le process en silence, exit 0), et les
 * caractères tapés pendant un wizard se retrouvaient collés devant la commande
 * suivante.
 */
export async function startRepl(): Promise<void> {
  output.write(BANNER);
  const history: string[] = [];

  try {
    await replLoop(history);
  } finally {
    // Plus personne ne lit stdin : sans ça le flux resté actif retiendrait la
    // boucle d'événements et le process ne rendrait jamais la main au shell.
    input.pause();
  }
}

async function replLoop(history: string[]): Promise<void> {
  for (;;) {
    const line = await readCommand(history);
    if (line === null) {
      // Interface fermée pendant l'attente du prompt : Ctrl+C, Ctrl+D ou EOF.
      output.write('\nbye.\n');
      return;
    }

    const command = line.trim();
    if (command.length === 0) continue;
    remember(history, command);

    const [name, ...rest] = command.split(/\s+/);
    if (name === 'exit' || name === 'quit') {
      output.write('bye.\n');
      return;
    }

    // stdin est libre ici. En contrepartie plus rien ne retient la boucle
    // d'événements tant qu'aucun enfant n'est lancé ni aucun raw mode activé :
    // un timer bidon ref'é comble le trou, sinon Node coupe court au top-level
    // await de bin.ts (« Warning: Detected unsettled top-level await »).
    const keepEventLoopAlive = setInterval(() => {}, 1 << 30);
    try {
      await runCommand(name, rest);
    } catch (err) {
      reportCommandError(err);
    } finally {
      clearInterval(keepEventLoopAlive);
    }
  }
}

/**
 * Lit une ligne sur une interface readline créée pour l'occasion et refermée
 * aussitôt. Résout `null` si l'interface se ferme sans ligne (Ctrl+C, Ctrl+D,
 * EOF) — la boucle interprète ça comme une demande de sortie.
 */
async function readCommand(history: string[]): Promise<string | null> {
  const rl = createInterface({
    input,
    output,
    prompt: PROMPT,
    terminal: true,
    history: [...history],
  });
  try {
    return await new Promise<string | null>((resolve) => {
      rl.on('line', resolve);
      rl.on('close', () => resolve(null));
      // Deux séquelles à réparer quand on récupère stdin après un wizard Ink :
      // 1. Ink lit en mode paused ; le flux en ressort avec `flowing: false`,
      //    état dans lequel l'ajout d'un listener 'data' (ce que fait readline)
      //    ne relance pas la lecture — le prompt s'afficherait sans jamais
      //    recevoir de frappe.
      // 2. Ink fait `stdin.unref()` en démontant, et `resume()` ne re-ref pas :
      //    le flux ne retiendrait plus la boucle d'événements et Node couperait
      //    court au top-level await de bin.ts (« Detected unsettled top-level
      //    await ») dès l'affichage du prompt.
      input.ref();
      input.resume();
      rl.prompt();
    });
  } finally {
    rl.close();
    releaseStdin();
  }
}

/**
 * Remet stdin dans un état utilisable par le prochain propriétaire (Ink, en
 * pratique). `Interface.close()` laisse le flux **en pause** : Ink, qui lit en
 * mode paused (listener 'readable' + `read()`), ne relance jamais la lecture et
 * ne reçoit alors plus une seule touche — le wizard s'affiche mais le clavier
 * est mort. C'est exactement le symptôme qui avait fait annuler à tort le
 * passage au close().
 *
 * On se contente de `resume()` : le consommateur 'data' laissé par le parseur
 * keypress de readline doit rester en place. `emitKeypressEvents()` ne
 * s'initialise qu'une fois par flux, et c'est ce listener qui se ré-arme tout
 * seul pour la prochaine interface — le supprimer condamne définitivement le
 * clavier du REPL.
 */
function releaseStdin(): void {
  input.resume();
}

async function runCommand(name: string, rest: string[]): Promise<void> {
  switch (name) {
    case 'help':
      printHelp();
      return;
    case 'deliver':
      // Pas d'UI Ink : simple stream de la sortie du script de packaging.
      // Argument optionnel = ref git source (défaut HEAD).
      await runDeliver(rest[0]);
      return;
    case 'dist-check':
    case 'distcheck':
      // Smoke-test du livrable (extraction /tmp + stack isolée + checks).
      // Args passés au script : --full (tour complet datalake+reco+SF dry-run),
      // --keep, ou un chemin de tarball (défaut : dernière de dist-delivery/).
      await runDistCheck(rest);
      return;
    case 'deploy':
      await runDeployWizard();
      return;
    case 'db':
    case 'database':
      await runDbWizard();
      return;
    case 'audit-sf':
    case 'sf-audit':
    case 'sf-report':
      await runSfReportWizard();
      return;
    default:
      output.write(`Commande inconnue : "${name}". Tape "help".\n`);
  }
}

function reportCommandError(err: unknown): void {
  if (err instanceof WizardInterrupted) {
    output.write(`${DIM}Wizard interrompu (Ctrl+C).${RESET}\n`);
    return;
  }
  output.write(`Erreur : ${(err as Error).message}\n`);
}

/** Historique maison (la ligne la plus récente d'abord), rejoué à chaque prompt. */
function remember(history: string[], command: string): void {
  if (history[0] === command) return;
  history.unshift(command);
  if (history.length > HISTORY_SIZE) history.length = HISTORY_SIZE;
}

import { stdout } from 'node:process';

import { spawnAndStream } from '../services/exec.js';
import { getRepoRoot } from '../services/preflightChecks.js';

const GREEN = '\x1b[32m';
const RED = '\x1b[31m';
const DIM = '\x1b[2m';
const RESET = '\x1b[0m';

/**
 * Smoke-test du livrable : extrait la tarball dans /tmp, démarre la stack en
 * isolation de la prod, vérifie que l'app répond et que la base contient des
 * données, puis nettoie. `extraArgs` sont passés tels quels au script
 * (`--full` pour le tour complet datalake+reco+SF dry-run, `--keep`, ou un
 * chemin de tarball ; défaut : la dernière de dist-delivery/).
 */
export async function runDistCheck(extraArgs: string[] = []): Promise<void> {
  const repoRoot = getRepoRoot();
  const args = ['delivery/dist-check.sh', ...extraArgs.filter((a) => a.length > 0)];

  stdout.write(`${DIM}→ bash ${args.join(' ')} (cwd: ${repoRoot})${RESET}\n`);

  const { done } = spawnAndStream('bash', args, {
    cwd: repoRoot,
    onLine: (line) => stdout.write(`${line}\n`),
  });

  const code = await done;
  if (code === 0) {
    stdout.write(`${GREEN}✓ dist-check OK.${RESET}\n`);
  } else {
    stdout.write(`${RED}✗ dist-check échoué (exit ${code}).${RESET}\n`);
  }
}

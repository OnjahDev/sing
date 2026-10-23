import { stdout } from 'node:process';

import { spawnAndStream } from '../services/exec.js';
import { getRepoRoot } from '../services/preflightChecks.js';

const GREEN = '\x1b[32m';
const RED = '\x1b[31m';
const DIM = '\x1b[2m';
const RESET = '\x1b[0m';

/**
 * Produit l'archive de livraison (snapshot prod-only) en streamant la sortie de
 * `delivery/build-archive.sh`. `ref` optionnel = ref git source (défaut HEAD).
 */
export async function runDeliver(ref?: string): Promise<void> {
  const repoRoot = getRepoRoot();
  const args = ['delivery/build-archive.sh'];
  if (ref) args.push(ref);

  stdout.write(`${DIM}→ bash ${args.join(' ')} (cwd: ${repoRoot})${RESET}\n`);

  const { done } = spawnAndStream('bash', args, {
    cwd: repoRoot,
    onLine: (line) => stdout.write(`${line}\n`),
  });

  const code = await done;
  if (code === 0) {
    stdout.write(`${GREEN}✓ Archive de livraison générée (voir dist-delivery/).${RESET}\n`);
  } else {
    stdout.write(`${RED}✗ Génération échouée (exit ${code}).${RESET}\n`);
  }
}

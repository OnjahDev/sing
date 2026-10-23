import { execa } from 'execa';

import { PROD_BRANCH } from './env.js';
import { getRepoRoot } from './preflightChecks.js';

/**
 * Opérations git sur le clone perso côté prod (cwd de la CLI). Contrairement à
 * `srvSync.ts` qui drop privs vers `vas-staging` sur `/srv`, la prod opère
 * directement dans le clone du développeur — donc pas de sudo, pas de drop
 * privs, et il faut sauvegarder/restaurer la branche courante autour du run.
 */

function gitRun(args: string[]): Promise<{ stdout: string }> {
  return execa('git', ['-C', getRepoRoot(), ...args], { encoding: 'utf8' });
}

export async function prodFetchOrigin(): Promise<void> {
  await gitRun(['fetch', 'origin', '--quiet']);
}

export async function prodGetCurrentBranch(): Promise<string> {
  const { stdout } = await gitRun(['branch', '--show-current']);
  return stdout.trim();
}

/**
 * Refuse de continuer si le working tree a des modifs non commitées : checkout
 * main ferait perdre ces modifs (ou échouerait avec une erreur peu lisible).
 * En PROD on veut zéro ambiguïté.
 */
export async function prodEnsureCleanWorkTree(): Promise<void> {
  const { stdout } = await gitRun(['status', '--porcelain']);
  if (stdout.trim().length === 0) return;
  const lines = stdout.trim().split('\n').slice(0, 5).join('\n  ');
  const extra = stdout.trim().split('\n').length > 5 ? '\n  …' : '';
  throw new Error(
    `Working tree non clean dans ${getRepoRoot()} :\n  ${lines}${extra}\n` +
      `  Commit, stash ou clean d'abord avant de déployer en prod.`,
  );
}

/** Checkout main + fast-forward sur origin/main. À faire après push refspec. */
export async function prodCheckoutMainAndPull(): Promise<void> {
  await gitRun(['checkout', PROD_BRANCH]);
  await gitRun(['merge', '--ff-only', `origin/${PROD_BRANCH}`]);
}

/** Restaure la branche initiale (cleanup post-run, même en cas d'échec). */
export async function prodCheckoutBranch(branch: string): Promise<void> {
  await gitRun(['checkout', branch]);
}

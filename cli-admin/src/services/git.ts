import { execa } from 'execa';
import { simpleGit, type SimpleGit } from 'simple-git';

import { DEFAULT_SOURCE_BRANCH } from './env.js';
import { getRepoRoot } from './preflightChecks.js';

function instance(cwd?: string): SimpleGit {
  return simpleGit({ baseDir: cwd ?? getRepoRoot() });
}

function git(cwd?: string) {
  return (args: string[], reject = true) =>
    execa('git', args, { cwd: cwd ?? getRepoRoot(), reject, encoding: 'utf8' });
}

export async function fetchOrigin(cwd?: string): Promise<void> {
  await instance(cwd).fetch('origin');
}

/**
 * Liste les branches locales + remote (origin/*), dédupliquées, ordre :
 * 1) `dev` en premier si présent
 * 2) puis ordre alphabétique
 * Filtre `HEAD` et les pointeurs `HEAD -> *`.
 */
export async function listBranches(cwd?: string): Promise<string[]> {
  const result = await instance(cwd).branch(['-a']);
  const names = new Set<string>();
  for (const raw of result.all) {
    if (raw.includes('HEAD ->') || raw.endsWith('/HEAD')) continue;
    const clean = raw.startsWith('remotes/origin/') ? raw.slice('remotes/origin/'.length) : raw;
    if (clean === 'HEAD') continue;
    names.add(clean);
  }
  const arr = [...names];
  arr.sort((a, b) => {
    if (a === DEFAULT_SOURCE_BRANCH) return -1;
    if (b === DEFAULT_SOURCE_BRANCH) return 1;
    return a.localeCompare(b);
  });
  return arr;
}

/**
 * Vérifie si un merge de `sourceRef` dans `targetRef` serait fast-forward,
 * i.e. si `targetRef` est un ancêtre de `sourceRef`.
 */
export async function canFastForward(
  targetRef: string,
  sourceRef: string,
  cwd?: string,
): Promise<boolean> {
  // simple-git.raw() ne propage pas le code retour 1 de `merge-base --is-ancestor`
  // (qui signifie "non" et non "erreur") — on passe par execa pour lire exitCode.
  const result = await execa('git', ['merge-base', '--is-ancestor', targetRef, sourceRef], {
    cwd: cwd ?? getRepoRoot(),
    reject: false,
  });
  return result.exitCode === 0;
}

/** `true` si la branche existe sur origin (refs/remotes/origin/<branch>). */
export async function remoteBranchExists(branch: string, cwd?: string): Promise<boolean> {
  const res = await git(cwd)(
    ['rev-parse', '--verify', '--quiet', `refs/remotes/origin/${branch}`],
    false,
  );
  return res.exitCode === 0;
}

/**
 * Nombre de commits présents sur la branche LOCALE `<branch>` mais absents de
 * `origin/<branch>` (= commits non poussés). Retourne 0 si la branche locale
 * n'existe pas (cas d'une branche remote-only).
 */
export async function localCommitsAhead(branch: string, cwd?: string): Promise<number> {
  const localExists = await git(cwd)(
    ['rev-parse', '--verify', '--quiet', `refs/heads/${branch}`],
    false,
  );
  if (localExists.exitCode !== 0) return 0;
  const res = await git(cwd)([
    'rev-list',
    '--count',
    `refs/remotes/origin/${branch}..refs/heads/${branch}`,
  ]);
  return Number.parseInt(res.stdout.trim(), 10) || 0;
}

export type SourceValidation = { ok: true } | { ok: false; reason: string };

/**
 * Valide qu'une branche source peut être déployée par push refspec vers `targetBranch` :
 *  1. elle existe sur origin (sinon rien à pousser)
 *  2. aucun commit local non poussé (sinon on déploierait une version périmée)
 *  3. origin/<target> peut être fast-forward vers origin/<src>
 */
export async function validateSourceBranch(
  src: string,
  targetBranch: string,
  cwd?: string,
): Promise<SourceValidation> {
  if (!(await remoteBranchExists(src, cwd))) {
    return {
      ok: false,
      reason: `La branche "${src}" n'existe pas sur origin. Push-la d'abord : git push origin ${src}`,
    };
  }
  const ahead = await localCommitsAhead(src, cwd);
  if (ahead > 0) {
    return {
      ok: false,
      reason: `"${src}" a ${ahead} commit(s) local(aux) non poussé(s) sur origin. Push-les d'abord : git push origin ${src}`,
    };
  }
  if (!(await canFastForward(`origin/${targetBranch}`, `origin/${src}`, cwd))) {
    return {
      ok: false,
      reason: `${targetBranch} ne peut pas être fast-forward vers "${src}" (divergence, ou ${targetBranch} est en avance).`,
    };
  }
  return { ok: true };
}

/**
 * Avance `origin/<targetBranch>` vers le commit de `origin/<src>` par push refspec —
 * sans checkout ni working tree. Le remote rejette si non fast-forward
 * (double garde-fou avec validateSourceBranch).
 */
export async function pushSourceToTarget(
  src: string,
  targetBranch: string,
  cwd?: string,
): Promise<void> {
  const sha = (await git(cwd)(['rev-parse', `refs/remotes/origin/${src}`])).stdout.trim();
  await git(cwd)(['push', 'origin', `${sha}:refs/heads/${targetBranch}`]);
}

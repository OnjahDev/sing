import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { execa } from 'execa';

import { STAGING_BRANCH, STAGING_ROOT, STAGING_USER } from './env.js';
import { getRepoRoot } from './preflightChecks.js';

/**
 * Synchronise le clone `/srv/vas-staging/comexposium_vas` sur `origin/staging`
 * AVANT de spawn `staging-refresh.sh`. Évite le piège du self-modifying script :
 * sans ça, bash chargerait l'ancienne version du script en mémoire avant que
 * le fetch interne au script ne la mette à jour sur disque — toute nouvelle
 * logique de parsing/steps ne prendrait effet qu'au deploy suivant.
 *
 * Utilise `sudo -n -u vas-staging` (NOPASSWD requis, vérifié par le preflight).
 */

/**
 * Wrap d'execa qui transforme les erreurs sudo/git en messages actionnables
 * (vs. le `Command failed with exit code 1: …` brut d'execa qui noie la cause).
 */
async function runSudo(args: string[]): Promise<void> {
  try {
    await execa('sudo', args, { encoding: 'utf8' });
  } catch (raw) {
    throw friendlyError(raw);
  }
}

function friendlyError(raw: unknown): Error {
  if (!raw || typeof raw !== 'object') {
    return raw instanceof Error ? raw : new Error(String(raw));
  }
  const err = raw as { stderr?: string; stdout?: string; shortMessage?: string; message?: string };
  const stderr = String(err.stderr ?? '').trim();
  const stdout = String(err.stdout ?? '').trim();

  if (/password is required|sudo: a password/i.test(stderr)) {
    return new Error(
      `sudo -u ${STAGING_USER} demande un mot de passe (NOPASSWD non configuré pour cet utilisateur).`,
    );
  }

  const overwriteMatch = stderr.match(
    /Your local changes to the following files would be overwritten by merge:\s*([\s\S]*?)(?:\nPlease commit|\nAborting|$)/i,
  );
  if (overwriteMatch) {
    const files = overwriteMatch[1]
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    return new Error(
      `Le clone /srv a des modifs locales qui bloquent le fast-forward sur ${files.join(', ')}.\n` +
        `  Nettoyer : sudo -u ${STAGING_USER} git -C ${STAGING_ROOT} checkout -- ${files.join(' ')}\n` +
        `  Puis relancer le deploy.`,
    );
  }

  if (/not possible to fast-forward|refusing to merge unrelated histories/i.test(stderr)) {
    return new Error(
      `Fast-forward impossible — divergence entre /srv/staging et origin/staging.\n` +
        `  Inspecter : sudo -u ${STAGING_USER} git -C ${STAGING_ROOT} log --oneline origin/staging..HEAD`,
    );
  }

  const detail = stderr || stdout || err.shortMessage || err.message || 'erreur inconnue';
  return new Error(detail.split('\n').slice(0, 3).join('\n'));
}

export async function srvFetchOrigin(): Promise<void> {
  await runSudo(['-n', '-u', STAGING_USER, 'git', '-C', STAGING_ROOT, 'fetch', 'origin', '--quiet']);
}

export async function srvMergeStaging(): Promise<void> {
  await runSudo([
    '-n',
    '-u',
    STAGING_USER,
    'git',
    '-C',
    STAGING_ROOT,
    'merge',
    '--ff-only',
    `origin/${STAGING_BRANCH}`,
  ]);
}

/**
 * Synchronise `back/.env.staging` du clone perso → `/srv/.../back/.env`.
 * Atomic via `install` (owner+group+mode posés en une commande).
 *
 * Si le fichier source n'existe pas localement (cas d'un dev qui n'a pas
 * généré son .env.staging), retourne une indication de skip — le deploy
 * continue avec le `/srv/.env` existant.
 *
 * Retourne un suffixe à afficher après le label du step :
 *   - `''` quand la copie a eu lieu
 *   - `'(skipped : <reason>)'` quand on a sauté l'étape
 */
export async function srvSyncEnv(): Promise<string> {
  const source = join(getRepoRoot(), 'back/.env.staging');
  if (!existsSync(source)) {
    return '(skipped : back/.env.staging absent du clone perso)';
  }
  await runSudo([
    '-n',
    'install',
    '-o',
    STAGING_USER,
    '-g',
    STAGING_USER,
    '-m',
    '640',
    source,
    `${STAGING_ROOT}/back/.env`,
  ]);
  return '';
}

/**
 * Synchronise `vas_recommender/.env.staging` du clone perso → `/srv/.../vas_recommender/.env`
 * (lu par le moteur via python-dotenv). Même logique que {@link srvSyncEnv} : skip si la
 * source est absente du clone perso (le `/srv/.env` existant est conservé).
 */
export async function srvSyncRecoEnv(): Promise<string> {
  const source = join(getRepoRoot(), 'vas_recommender/.env.staging');
  if (!existsSync(source)) {
    return '(skipped : vas_recommender/.env.staging absent du clone perso)';
  }
  await runSudo([
    '-n',
    'install',
    '-o',
    STAGING_USER,
    '-g',
    STAGING_USER,
    '-m',
    '640',
    source,
    `${STAGING_ROOT}/vas_recommender/.env`,
  ]);
  return '';
}

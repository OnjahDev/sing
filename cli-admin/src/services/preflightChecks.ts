import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { execa } from 'execa';

import { PROD_SCRIPT_RELATIVE, STAGING_GROUP, STAGING_SCRIPT } from './env.js';

export type CheckResult = { ok: true } | { ok: false; reason: string };

/**
 * Au moins l'un des deux scripts refresh doit être présent. La vm cxpm-vm-ai-dev
 * héberge les deux (staging + prod). Une vm prod-only n'aurait que le clone perso
 * avec prod-refresh.sh et n'exposerait que l'option PROD du wizard.
 *
 * Le script prod vit dans le clone perso (résolu via getRepoRoot, qui doit avoir
 * été initialisé par checkCwdIsGitRepo plus haut dans la chaîne de preflight).
 */
export async function checkRefreshScripts(): Promise<CheckResult> {
  const prodScript = join(getRepoRoot(), PROD_SCRIPT_RELATIVE);
  if (existsSync(STAGING_SCRIPT) || existsSync(prodScript)) return { ok: true };
  return {
    ok: false,
    reason: `Cette CLI doit être lancée depuis une VM où au moins un des scripts refresh est présent (${STAGING_SCRIPT} ou ${prodScript}).`,
  };
}

export async function checkGroupMembership(): Promise<CheckResult> {
  try {
    const { stdout } = await execa('id', ['-nG'], { encoding: 'utf8' });
    const groups = stdout.trim().split(/\s+/);
    if (groups.includes(STAGING_GROUP)) return { ok: true };
    const user = process.env.USER ?? 'cet utilisateur';
    return {
      ok: false,
      reason: `User ${user} absent du groupe ${STAGING_GROUP}. sudo usermod -aG ${STAGING_GROUP} ${user} puis relogin.`,
    };
  } catch (err) {
    return { ok: false, reason: `Échec lecture des groupes (id -nG) : ${(err as Error).message}` };
  }
}

export async function checkSudoNopasswd(): Promise<CheckResult> {
  try {
    await execa('sudo', ['-n', 'true']);
    return { ok: true };
  } catch {
    return {
      ok: false,
      reason: `sudo NOPASSWD requis pour staging-refresh.sh. Demander à l'admin VM de configurer sudoers pour ton user.`,
    };
  }
}

let cachedRepoRoot: string | null = null;

export function getRepoRoot(): string {
  if (cachedRepoRoot === null) {
    throw new Error('getRepoRoot() appelé avant checkCwdIsGitRepo()');
  }
  return cachedRepoRoot;
}

export async function checkCwdIsGitRepo(): Promise<CheckResult> {
  const startDir = process.env.INIT_CWD ?? process.cwd();
  try {
    const { stdout } = await execa('git', ['rev-parse', '--show-toplevel'], {
      cwd: startDir,
      encoding: 'utf8',
    });
    cachedRepoRoot = stdout.trim();
    return { ok: true };
  } catch {
    return {
      ok: false,
      reason: `Lance cette CLI depuis ton clone perso (ex: ~/comexposium_vas). ${startDir} n'est pas un repo git.`,
    };
  }
}

import {
  checkCwdIsGitRepo,
  checkGroupMembership,
  checkRefreshScripts,
  checkSudoNopasswd,
  type CheckResult,
} from './services/preflightChecks.js';

const RED = '\x1b[31m';
const RESET = '\x1b[0m';

// Ordre : cwd-git d'abord (initialise cachedRepoRoot, requis par checkRefreshScripts
// pour résoudre <repoRoot>/deploy/prod-refresh.sh).
const CHECKS: { label: string; run: () => Promise<CheckResult> }[] = [
  { label: 'cwd est un repo git', run: checkCwdIsGitRepo },
  { label: 'refresh script présent (staging et/ou prod)', run: checkRefreshScripts },
  { label: `groupe unix`, run: checkGroupMembership },
  { label: 'sudo NOPASSWD', run: checkSudoNopasswd },
];

export async function runPreflight(): Promise<void> {
  for (const { label, run } of CHECKS) {
    const result = await run();
    if (!result.ok) {
      process.stderr.write(`${RED}✗ pre-flight: ${label}${RESET}\n  ${result.reason}\n`);
      process.exit(1);
    }
  }
}

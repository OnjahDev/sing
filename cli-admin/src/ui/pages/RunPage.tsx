import { useEffect, useRef, useState } from 'react';
import { Box, Text, useInput } from 'ink';
import { appendFileSync, mkdirSync, openSync, closeSync } from 'node:fs';
import { join } from 'node:path';

import type { Action, WizardState } from '../../state/wizardState.js';
import { envConfig } from '../../services/env.js';
import { getRepoRoot } from '../../services/preflightChecks.js';
import { fetchOrigin, pushSourceToTarget } from '../../services/git.js';
import {
  srvFetchOrigin,
  srvMergeStaging,
  srvSyncEnv,
  srvSyncRecoEnv,
} from '../../services/srvSync.js';
import {
  prodCheckoutBranch,
  prodCheckoutMainAndPull,
  prodEnsureCleanWorkTree,
  prodFetchOrigin,
  prodGetCurrentBranch,
} from '../../services/prodSync.js';
import { spawnAndStream, type StreamHandle } from '../../services/exec.js';
import {
  buildDumpCommand,
  checkDbEnv,
  dumpFileName,
  DUMPS_DIR,
} from '../../services/db.js';
import { StepLine, type StepStatus } from '../components/StepLine.js';
import { LogTail } from '../components/LogTail.js';

type Props = {
  state: WizardState;
  dispatch: (action: Action) => void;
};

type GitStepView = { label: string; status: StepStatus };

export function RunPage({ state, dispatch }: Props) {
  const [gitSteps, setGitSteps] = useState<GitStepView[]>([]);
  const [srvSteps, setSrvSteps] = useState<GitStepView[]>([]);
  const [backupSteps, setBackupSteps] = useState<GitStepView[]>([]);
  const [scriptRunning, setScriptRunning] = useState(false);
  const childRef = useRef<StreamHandle | null>(null);
  const cancelledRef = useRef(false);
  // Sauvegarde de la branche initiale du clone perso, posée en mode PROD avant
  // le checkout main. Utilisée par le cleanup pour restaurer la branche de travail
  // (typiquement `dev`) même si le run échoue ou est interrompu.
  const originalBranchRef = useRef<string | null>(null);

  const cfg = envConfig(state.env);
  const targetBranch = cfg.branch;
  // STAGING : script absolu (/srv/...). PROD : résolu sur le clone perso
  // (<repoRoot>/deploy/prod-refresh.sh) — pas de copie vers /opt, le script
  // est chargé directement depuis la source.
  const script = cfg.scriptPath(getRepoRoot());

  // Chemin de log fichier : tee de chaque ligne reçue depuis spawnAndStream.
  // Sous <repoRoot>/deploy/logs/ pour que le user ait directement les droits
  // d'écriture (chowné comme le reste du clone perso). Ignoré par git.
  // Calculé une fois au mount, pour qu'un Ctrl+C laisse un log cohérent.
  const logFilePathRef = useRef<string | null>(null);
  if (logFilePathRef.current === null) {
    const ts = new Date()
      .toISOString()
      .replace(/[-:T]/g, '')
      .replace(/\..*$/, '');
    const suffix = state.reset ? '-reset' : '';
    const envSlug = state.env.toLowerCase();
    logFilePathRef.current = join(
      getRepoRoot(),
      'deploy/logs',
      `${envSlug}-deploy-${ts}${suffix}.log`,
    );
  }

  useEffect(() => {
    void runAll();

    return () => {
      cancelledRef.current = true;
      childRef.current?.kill('SIGINT');
      // Cleanup PROD : restaure la branche initiale en fire-and-forget. On ignore
      // les erreurs ici — elles seraient invisibles (composant déjà unmount) et
      // l'utilisateur peut toujours faire `git checkout <branch>` manuellement.
      if (state.env === 'PROD' && originalBranchRef.current) {
        void prodCheckoutBranch(originalBranchRef.current).catch(() => {});
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function runStepList(
    initial: GitStepView[],
    fns: (() => Promise<void | string>)[],
    setter: (updater: (prev: GitStepView[]) => GitStepView[]) => void,
    sectionName: string,
  ): Promise<boolean> {
    for (let i = 0; i < fns.length; i++) {
      if (cancelledRef.current) return false;
      setter((prev) => prev.map((s, idx) => (idx === i ? { ...s, status: 'running' } : s)));
      try {
        const suffix = await fns[i]();
        setter((prev) =>
          prev.map((s, idx) =>
            idx === i
              ? {
                  ...s,
                  status: 'done',
                  label: suffix ? `${initial[i].label} ${suffix}` : s.label,
                }
              : s,
          ),
        );
      } catch (err) {
        setter((prev) => prev.map((s, idx) => (idx === i ? { ...s, status: 'failed' } : s)));
        // Yield au scheduler pour qu'ink rende le ✗ AVANT que SET_RUN_ERROR
        // ne fasse passer step='done' (qui unmount RunPage côté App).
        await new Promise((resolve) => setTimeout(resolve, 50));
        dispatch({
          type: 'SET_RUN_ERROR',
          reason: `${sectionName} — ${initial[i].label}\n${(err as Error).message}`,
        });
        return false;
      }
    }
    return true;
  }

  async function runAll() {
    try {
      if (state.sourceBranch) {
        const src = state.sourceBranch;
        const labels = [
          'fetch origin',
          `push origin/${src} → origin/${targetBranch} (fast-forward, sans checkout)`,
        ];
        const initial: GitStepView[] = labels.map((label) => ({ label, status: 'pending' }));
        const fns: (() => Promise<void | string>)[] = [
          () => fetchOrigin(),
          () => pushSourceToTarget(src, targetBranch),
        ];
        setGitSteps(initial);
        const ok = await runStepList(initial, fns, setGitSteps, 'Git step');
        if (!ok) return;
      }

      if (cancelledRef.current) return;

      if (state.env === 'STAGING') {
        // STAGING : sync le clone système /srv pour que bash charge la dernière
        // version du script + push les .env staging vers les bons emplacements.
        const labels = [
          `sync /srv : git fetch origin`,
          `sync /srv : git merge --ff-only origin/${targetBranch}`,
          `sync /srv : copy back/.env.staging → back/.env`,
          `sync /srv : copy vas_recommender/.env.staging → vas_recommender/.env`,
        ];
        const initial: GitStepView[] = labels.map((label) => ({ label, status: 'pending' }));
        const fns: (() => Promise<void | string>)[] = [
          () => srvFetchOrigin(),
          () => srvMergeStaging(),
          () => srvSyncEnv(),
          () => srvSyncRecoEnv(),
        ];
        setSrvSteps(initial);
        const srvOk = await runStepList(initial, fns, setSrvSteps, 'Srv sync');
        if (!srvOk) return;
      } else {
        // PROD : le clone source = le clone perso. On sauvegarde la branche
        // courante (typiquement `dev`), on vérifie que le WT est clean, puis on
        // checkout main + ff-only pour que prod-refresh.sh trouve ce qu'il faut.
        // Le restore de la branche d'origine est dans le cleanup du useEffect.
        const labels = [
          `clone perso : git fetch origin`,
          `clone perso : verify working tree clean`,
          `clone perso : save current branch`,
          `clone perso : checkout ${targetBranch} + merge --ff-only origin/${targetBranch}`,
        ];
        const initial: GitStepView[] = labels.map((label) => ({ label, status: 'pending' }));
        const fns: (() => Promise<void | string>)[] = [
          () => prodFetchOrigin(),
          () => prodEnsureCleanWorkTree(),
          async () => {
            const branch = await prodGetCurrentBranch();
            originalBranchRef.current = branch;
            return `(saved: ${branch})`;
          },
          () => prodCheckoutMainAndPull(),
        ];
        setSrvSteps(initial);
        const ok = await runStepList(initial, fns, setSrvSteps, 'Prod sync');
        if (!ok) return;
      }

      if (cancelledRef.current) return;

      // Backup base AVANT le deploy, fail-closed : un `.dump` (pg_dump -Fc)
      // restaurable par `admin → db → restore`, dans /srv/vas-dumps. Couvre PROD
      // et STAGING, indépendant de --reset. Réutilise le même code que
      // `admin → db → dump` (buildDumpCommand) — pas de logique dupliquée. Si le
      // dump échoue, on n'entre jamais dans le script de deploy (pas de filet → pas de deploy).
      {
        const dumpName = dumpFileName(state.env, new Date(), 'pre-deploy');
        const dumpPath = join(DUMPS_DIR, dumpName);
        const initial: GitStepView[] = [
          { label: `pg_dump -Fc → ${dumpPath}`, status: 'pending' },
        ];
        const fns: (() => Promise<void | string>)[] = [
          async () => {
            const avail = checkDbEnv(state.env);
            if (!avail.ok) {
              throw new Error(`base ${state.env} injoignable : ${avail.reason}`);
            }
            const cmd = buildDumpCommand(state.env, dumpPath);
            const code = await new Promise<number>((resolve) => {
              const handle = spawnAndStream(cmd.cmd, cmd.args, {
                env: cmd.env,
                onLine: (line) => dispatch({ type: 'APPEND_LOG', line }),
              });
              childRef.current = handle;
              void handle.done.then(resolve);
            });
            childRef.current = null;
            if (code !== 0) {
              throw new Error(
                `pg_dump a échoué (code ${code}) — deploy interrompu (fail-closed).`,
              );
            }
            return `(${dumpName})`;
          },
        ];
        setBackupSteps(initial);
        const backupOk = await runStepList(
          initial,
          fns,
          setBackupSteps,
          'Backup base (pré-deploy)',
        );
        if (!backupOk) return;
      }

      if (cancelledRef.current) return;

      const args = [script];
      // En PROD, la CLI a déjà fait le checkout+pull → on désactive le pull
      // interne au script pour éviter une seconde tentative redondante.
      if (state.env === 'PROD') args.push('--no-pull');
      if (state.reset) args.push('--reset');
      if (state.reset && state.withBootstrap) args.push('--with-bootstrap');
      if (state.reset && state.preservePrompts) args.push('--preserve-prompts');
      if (state.reset && state.preserveAttachments) args.push('--preserve-attachments');
      if (state.reset && state.preserveActionPlans) args.push('--preserve-action-plans');
      setScriptRunning(true);

      // Crée le dossier de log (avant le spawn pour ne rien perdre) et touche
      // le fichier pour avoir un artefact même si le script ne produit rien.
      const logFilePath = logFilePathRef.current!;
      try {
        mkdirSync(join(getRepoRoot(), 'deploy/logs'), { recursive: true });
        closeSync(openSync(logFilePath, 'a'));
      } catch {
        // best-effort : si l'écriture échoue (fs RO, perms), on continue sans log
      }

      const handle = spawnAndStream('sudo', args, {
        onLine: (line) => {
          dispatch({ type: 'APPEND_LOG', line });
          try {
            appendFileSync(logFilePath, line + '\n');
          } catch {
            // idem : best-effort, ne pas casser le run pour une erreur d'écriture
          }
        },
      });
      childRef.current = handle;
      const code = await handle.done;
      childRef.current = null;
      if (cancelledRef.current) return;
      // Restaure la branche initiale en PROD avant de rendre la main au REPL.
      // On le fait ici (et pas seulement dans le cleanup useEffect) pour pouvoir
      // l'attendre : le cleanup, lui, est fire-and-forget.
      if (state.env === 'PROD' && originalBranchRef.current) {
        try {
          await prodCheckoutBranch(originalBranchRef.current);
        } catch {
          // Best-effort : si le restore échoue (rare), l'utilisateur reste
          // sur main. Pas critique, pas de blocage du REPL.
        }
      }
      // Surtout pas d'exit() dans la foulée : le step terminal suffit. Démonter
      // l'arbre juste après un dispatch le fait avant que React ait committé
      // l'update, donc l'effet racine d'App — le seul endroit qui appelle
      // onExit — ne tourne jamais. Le wizard restait figé sur sa dernière frame
      // alors que le déploiement était terminé.
      dispatch({ type: 'SET_DONE', exitCode: code });
    } catch (err) {
      dispatch({ type: 'SET_RUN_ERROR', reason: (err as Error).message });
    }
  }

  useInput((input, key) => {
    if (key.ctrl && input === 'c') {
      childRef.current?.kill('SIGINT');
      cancelledRef.current = true;
      dispatch({ type: 'CANCEL' });
    }
  });

  const syncSectionTitle =
    state.env === 'STAGING'
      ? 'Sync /srv (pré-spawn, évite self-modifying lag)'
      : 'Sync clone perso (checkout main, branche initiale sauvegardée)';

  const argsPreview = [
    state.env === 'PROD' ? '--no-pull' : '',
    state.reset ? '--reset' : '',
    state.reset && state.withBootstrap ? '--with-bootstrap' : '',
    state.reset && state.preservePrompts ? '--preserve-prompts' : '',
    state.reset && state.preserveAttachments ? '--preserve-attachments' : '',
    state.reset && state.preserveActionPlans ? '--preserve-action-plans' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <Box flexDirection="column" paddingY={1}>
      {gitSteps.length > 0 && (
        <Box flexDirection="column" marginBottom={1}>
          <Text bold>
            Push branche source → {targetBranch} (refspec, sans working tree)
          </Text>
          <Box flexDirection="column" marginLeft={2}>
            {gitSteps.map((step) => (
              <StepLine key={step.label} label={step.label} status={step.status} />
            ))}
          </Box>
        </Box>
      )}

      {srvSteps.length > 0 && (
        <Box flexDirection="column" marginBottom={1}>
          <Text bold>{syncSectionTitle}</Text>
          <Box flexDirection="column" marginLeft={2}>
            {srvSteps.map((step) => (
              <StepLine key={step.label} label={step.label} status={step.status} />
            ))}
          </Box>
        </Box>
      )}

      {backupSteps.length > 0 && (
        <Box flexDirection="column" marginBottom={1}>
          <Text bold>Backup base (pré-deploy, fail-closed → /srv/vas-dumps)</Text>
          <Box flexDirection="column" marginLeft={2}>
            {backupSteps.map((step) => (
              <StepLine key={step.label} label={step.label} status={step.status} />
            ))}
          </Box>
        </Box>
      )}

      {scriptRunning && (
        <Box flexDirection="column">
          <Text bold>
            sudo {script}
            {argsPreview ? ` ${argsPreview}` : ''}
          </Text>
          <Text dimColor>log : {logFilePathRef.current}</Text>
          <Box marginTop={1}>
            <LogTail lines={state.logLines} />
          </Box>
        </Box>
      )}

      <Box marginTop={1}>
        <Text dimColor>[Ctrl+C] interrompre proprement</Text>
      </Box>
    </Box>
  );
}

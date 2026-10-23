import { useEffect, useRef, useState } from 'react';
import { Box, Text, useInput } from 'ink';
import { appendFileSync, closeSync, mkdirSync, openSync, statSync } from 'node:fs';
import { join } from 'node:path';

import type { DbWizardAction, DbWizardState } from '../../state/dbWizardState.js';
import { getRepoRoot } from '../../services/preflightChecks.js';
import { spawnAndStream, type StreamHandle } from '../../services/exec.js';
import {
  DUMPS_DIR,
  buildDumpCommand,
  buildRestoreCommand,
  dbLogFileName,
  dumpFileName,
  type DbCommand,
} from '../../services/db.js';
import { StepLine, type StepStatus } from '../components/StepLine.js';
import { LogTail } from '../components/LogTail.js';

type Props = {
  state: DbWizardState;
  dispatch: (action: DbWizardAction) => void;
};

type Op = { label: string; command: DbCommand; outPath?: string };
type OpView = { label: string; status: StepStatus };

export function DbRunPage({ state, dispatch }: Props) {
  const [ops, setOps] = useState<OpView[]>([]);
  const childRef = useRef<StreamHandle | null>(null);
  const cancelledRef = useRef(false);

  // Horodatage + chemins figés au mount (un Ctrl+C laisse un log/dump cohérents).
  const planRef = useRef<{ ops: Op[]; logPath: string } | null>(null);
  if (planRef.current === null) {
    const now = new Date();
    const env = state.env;
    const logPath = join(getRepoRoot(), 'deploy/logs', dbLogFileName(state.action!, env, now));

    const plan: Op[] = [];
    if (state.action === 'restore') {
      const safetyPath = join(DUMPS_DIR, dumpFileName(env, now, 'pre-restore'));
      plan.push({
        label: `dump de sécurité ${env} → ${safetyPath}`,
        command: buildDumpCommand(env, safetyPath),
        outPath: safetyPath,
      });
      plan.push({
        label: `pg_restore ${state.dump!.name} → ${env}`,
        command: buildRestoreCommand(env, state.dump!.path),
      });
    } else {
      const outPath = join(DUMPS_DIR, dumpFileName(env, now));
      plan.push({
        label: `pg_dump ${env} → ${outPath}`,
        command: buildDumpCommand(env, outPath),
        outPath,
      });
    }
    planRef.current = { ops: plan, logPath };
  }

  const logPath = planRef.current.logPath;

  useEffect(() => {
    void runAll();
    return () => {
      cancelledRef.current = true;
      childRef.current?.kill('SIGINT');
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function appendLog(line: string) {
    dispatch({ type: 'APPEND_LOG', line });
    try {
      appendFileSync(logPath, line + '\n');
    } catch {
      // best-effort : ne pas casser le run pour une erreur d'écriture de log.
    }
  }

  function runCommand(command: DbCommand): Promise<number> {
    const handle = spawnAndStream(command.cmd, command.args, {
      env: command.env,
      onLine: appendLog,
    });
    childRef.current = handle;
    return handle.done.then((code) => {
      childRef.current = null;
      return code;
    });
  }

  async function runAll() {
    const plan = planRef.current!.ops;
    setOps(plan.map((o) => ({ label: o.label, status: 'pending' })));

    // Prépare le fichier de log (dossier + touch) avant tout spawn.
    try {
      mkdirSync(join(getRepoRoot(), 'deploy/logs'), { recursive: true });
      closeSync(openSync(logPath, 'a'));
    } catch {
      // best-effort
    }

    try {
      for (let i = 0; i < plan.length; i++) {
        if (cancelledRef.current) return;
        setOps((prev) => prev.map((o, idx) => (idx === i ? { ...o, status: 'running' } : o)));
        appendLog(`==> ${plan[i].label}`);

        const code = await runCommand(plan[i].command);
        if (cancelledRef.current) return;

        if (code !== 0) {
          setOps((prev) => prev.map((o, idx) => (idx === i ? { ...o, status: 'failed' } : o)));
          // Laisse ink rendre le ✗ avant le unmount déclenché par SET_RUN_ERROR.
          await new Promise((resolve) => setTimeout(resolve, 50));
          dispatch({
            type: 'SET_RUN_ERROR',
            reason: `${plan[i].label}\n  exit ${code} — voir ${logPath}`,
          });
          return;
        }

        // Affiche la taille du fichier produit (un pg_dump -Fc réussi est silencieux).
        if (plan[i].outPath) {
          try {
            const { size } = statSync(plan[i].outPath!);
            appendLog(`    écrit : ${plan[i].outPath} (${(size / 1024 / 1024).toFixed(1)} Mio)`);
          } catch {
            // ignore
          }
        }
        setOps((prev) => prev.map((o, idx) => (idx === i ? { ...o, status: 'done' } : o)));
      }

      if (cancelledRef.current) return;
      dispatch({ type: 'SET_DONE', exitCode: 0 });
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

  return (
    <Box flexDirection="column" paddingY={1}>
      <Text bold>
        {state.action} {state.env}
      </Text>
      <Box flexDirection="column" marginLeft={2} marginY={1}>
        {ops.map((o) => (
          <StepLine key={o.label} label={o.label} status={o.status} />
        ))}
      </Box>
      <Text dimColor>log : {logPath}</Text>
      <Box marginTop={1}>
        <LogTail lines={state.logLines} />
      </Box>
      <Box marginTop={1}>
        <Text dimColor>[Ctrl+C] interrompre</Text>
      </Box>
    </Box>
  );
}

import { execa, type ResultPromise } from 'execa';

export type StreamHandle = {
  child: ResultPromise;
  done: Promise<number>;
  kill: (signal?: NodeJS.Signals) => void;
};

export type StreamOptions = {
  cwd?: string;
  env?: NodeJS.ProcessEnv;
  onLine: (line: string) => void;
};

/**
 * Délai laissé aux flux pour finir de se vider une fois le process mort. Au-delà
 * on résout quand même : si un descendant a hérité de stdout/stderr sans jamais
 * les fermer (service lancé en arrière-plan, double fork…), execa attend la fin
 * des flux indéfiniment alors que le travail est terminé — l'appelant restait
 * bloqué pour toujours sur sa dernière frame.
 */
const STREAM_DRAIN_GRACE_MS = 3000;

/**
 * Spawn `cmd args` et appelle `onLine` pour chaque ligne complète sur stdout
 * et stderr (les deux flux sont fusionnés dans l'ordre d'arrivée). Le résidu
 * sans newline est conservé entre les chunks. Encodage UTF-8.
 *
 * Retourne le handle pour kill (SIGINT puis SIGKILL après 3s) et la promesse
 * de fin avec le code retour. La promesse ne reject jamais — le code est
 * toujours résolu (négatif si killed sans exit code, ou si le spawn a échoué)
 * et elle est garantie de se résoudre dès que le process est mort, même si un
 * flux reste ouvert.
 */
export function spawnAndStream(cmd: string, args: string[], opts: StreamOptions): StreamHandle {
  const child = execa(cmd, args, {
    cwd: opts.cwd,
    env: opts.env,
    stdin: 'ignore',
    encoding: 'utf8',
    stripFinalNewline: false,
    reject: false,
  });

  let stdoutBuf = '';
  let stderrBuf = '';

  const flush = (which: 'stdout' | 'stderr') => {
    const buf = which === 'stdout' ? stdoutBuf : stderrBuf;
    if (buf.length > 0) {
      opts.onLine(buf);
      if (which === 'stdout') stdoutBuf = '';
      else stderrBuf = '';
    }
  };

  child.stdout?.on('data', (chunk: Buffer | string) => {
    stdoutBuf += typeof chunk === 'string' ? chunk : chunk.toString('utf8');
    let idx: number;
    while ((idx = stdoutBuf.indexOf('\n')) !== -1) {
      opts.onLine(stdoutBuf.slice(0, idx));
      stdoutBuf = stdoutBuf.slice(idx + 1);
    }
  });

  child.stderr?.on('data', (chunk: Buffer | string) => {
    stderrBuf += typeof chunk === 'string' ? chunk : chunk.toString('utf8');
    let idx: number;
    while ((idx = stderrBuf.indexOf('\n')) !== -1) {
      opts.onLine(stderrBuf.slice(0, idx));
      stderrBuf = stderrBuf.slice(idx + 1);
    }
  });

  const done = new Promise<number>((resolve) => {
    let settled = false;
    let drainTimer: NodeJS.Timeout | undefined;
    const finish = (code: number) => {
      if (settled) return;
      settled = true;
      if (drainTimer) clearTimeout(drainTimer);
      flush('stdout');
      flush('stderr');
      resolve(code);
    };

    // Chemin nominal : execa a vu la sortie du process ET la fin des flux.
    void child.then(
      (result) => finish(result.exitCode ?? -1),
      (error: unknown) => {
        // Ne devrait pas arriver (reject:false), sauf échec du spawn lui-même.
        opts.onLine(`[cli-admin] échec du spawn : ${(error as Error).message}`);
        finish(-1);
      },
    );

    // Filet : process mort, mais un flux hérité par un descendant reste ouvert.
    child.on('exit', (code: number | null) => {
      drainTimer = setTimeout(() => {
        opts.onLine(
          `[cli-admin] flux toujours ouverts ${STREAM_DRAIN_GRACE_MS / 1000}s après la fin du process ` +
            `(descendant qui a hérité de stdout/stderr ?) — on continue.`,
        );
        finish(code ?? -1);
      }, STREAM_DRAIN_GRACE_MS);
    });
  });

  const kill = (signal: NodeJS.Signals = 'SIGINT') => {
    if (!child.killed) {
      child.kill(signal);
      setTimeout(() => {
        if (!child.killed) {
          try {
            child.kill('SIGKILL');
          } catch {
            // ignore
          }
        }
      }, 3000).unref();
    }
  };

  return { child, done, kill };
}

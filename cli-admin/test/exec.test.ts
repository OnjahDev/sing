import { describe, expect, it } from 'vitest';

import { spawnAndStream } from '../src/services/exec.js';

describe('spawnAndStream', () => {
  it('reçoit les lignes stdout complètes en ordre', async () => {
    const lines: string[] = [];
    const { done } = spawnAndStream(
      'bash',
      ['-c', 'echo a; sleep 0.02; echo b; echo c'],
      { onLine: (l) => lines.push(l) },
    );
    const code = await done;
    expect(code).toBe(0);
    expect(lines).toEqual(['a', 'b', 'c']);
  });

  it('fusionne stdout + stderr dans le même callback', async () => {
    const lines: string[] = [];
    const { done } = spawnAndStream(
      'bash',
      ['-c', 'echo OUT; echo ERR 1>&2; echo OUT2'],
      { onLine: (l) => lines.push(l) },
    );
    await done;
    expect(lines.sort()).toEqual(['ERR', 'OUT', 'OUT2']);
  });

  it('propage le code retour non-zero sans throw', async () => {
    const { done } = spawnAndStream('bash', ['-c', 'echo nope; exit 7'], { onLine: () => {} });
    const code = await done;
    expect(code).toBe(7);
  });

  it('flush le résidu sans newline final', async () => {
    const lines: string[] = [];
    const { done } = spawnAndStream(
      'bash',
      ['-c', 'printf "no-newline-line"'],
      { onLine: (l) => lines.push(l) },
    );
    await done;
    expect(lines).toEqual(['no-newline-line']);
  });

  it('gère les chunks fragmentés (ligne coupée en deux frames)', async () => {
    const lines: string[] = [];
    const { done } = spawnAndStream(
      'bash',
      ['-c', 'printf "part1-"; sleep 0.05; printf "part2\\n"'],
      { onLine: (l) => lines.push(l) },
    );
    await done;
    expect(lines).toEqual(['part1-part2']);
  });

  // Régression : un descendant qui hérite de stdout et survit au script garde le
  // flux ouvert. execa attend alors la fin des flux, pas seulement la fin du
  // process — la promesse ne se résolvait jamais et l'appelant (RunPage) restait
  // figé indéfiniment alors que le déploiement était terminé.
  it('résout quand même si un descendant garde stdout ouvert après la fin du script', async () => {
    const lines: string[] = [];
    const { done } = spawnAndStream('bash', ['-c', 'sleep 10 & echo "==> fini."'], {
      onLine: (l) => lines.push(l),
    });
    const code = await done;
    expect(code).toBe(0);
    expect(lines[0]).toBe('==> fini.');
    expect(lines.at(-1)).toMatch(/flux toujours ouverts/);
  }, 15_000);
});

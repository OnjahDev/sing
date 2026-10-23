import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execa } from 'execa';

import {
  canFastForward,
  listBranches,
  localCommitsAhead,
  remoteBranchExists,
  validateSourceBranch,
} from '../src/services/git.js';

let repoDir: string;

async function git(args: string[]): Promise<void> {
  await execa('git', args, { cwd: repoDir });
}

async function commitFile(filename: string, content: string, message: string): Promise<void> {
  writeFileSync(join(repoDir, filename), content);
  await git(['add', filename]);
  await git(['-c', 'user.email=t@t', '-c', 'user.name=T', 'commit', '-m', message]);
}

beforeAll(async () => {
  repoDir = mkdtempSync(join(tmpdir(), 'cli-admin-git-test-'));
  await git(['init', '-q', '-b', 'main']);
  await git(['config', 'commit.gpgsign', 'false']);
  await commitFile('a.txt', 'init\n', 'init');
  await git(['checkout', '-q', '-b', 'dev']);
  await commitFile('a.txt', 'init\ndev1\n', 'dev1');
  await git(['checkout', '-q', '-b', 'diverged', 'main']);
  await commitFile('a.txt', 'init\nX\n', 'diverged1');
  await git(['checkout', '-q', 'main']);
  await git(['checkout', '-q', '-b', 'feature']);
  await commitFile('b.txt', 'feature\n', 'feature1');
  await git(['checkout', '-q', 'main']);
});

afterAll(() => {
  if (repoDir) rmSync(repoDir, { recursive: true, force: true });
});

describe('canFastForward', () => {
  it('true quand target est ancêtre direct de source', async () => {
    expect(await canFastForward('main', 'dev', repoDir)).toBe(true);
  });

  it('true quand target = source', async () => {
    expect(await canFastForward('main', 'main', repoDir)).toBe(true);
  });

  it('false quand source = ancêtre de target (sens inverse)', async () => {
    expect(await canFastForward('dev', 'main', repoDir)).toBe(false);
  });

  it('false quand les branches ont divergé', async () => {
    expect(await canFastForward('dev', 'diverged', repoDir)).toBe(false);
  });
});

describe('listBranches', () => {
  it('liste les branches locales avec `dev` en premier', async () => {
    const branches = await listBranches(repoDir);
    expect(branches[0]).toBe('dev');
    expect(branches).toEqual(expect.arrayContaining(['main', 'diverged', 'feature']));
  });

  it('dédoublonne local + remote (origin/*)', async () => {
    const remoteDir = mkdtempSync(join(tmpdir(), 'cli-admin-git-remote-'));
    await execa('git', ['init', '-q', '--bare', remoteDir]);
    await execa('git', ['remote', 'add', 'origin', remoteDir], { cwd: repoDir });
    await execa('git', ['push', '-q', 'origin', 'main', 'dev'], { cwd: repoDir });

    const branches = await listBranches(repoDir);
    const counts = new Map<string, number>();
    for (const b of branches) counts.set(b, (counts.get(b) ?? 0) + 1);
    expect(counts.get('main')).toBe(1);
    expect(counts.get('dev')).toBe(1);

    rmSync(remoteDir, { recursive: true, force: true });
  });
});

describe('validateSourceBranch + helpers (refspec push)', () => {
  let repo: string;
  let remote: string;

  const g = (dir: string) => async (args: string[]) => {
    await execa('git', args, { cwd: dir });
  };

  beforeAll(async () => {
    remote = mkdtempSync(join(tmpdir(), 'cli-admin-vsb-remote-'));
    repo = mkdtempSync(join(tmpdir(), 'cli-admin-vsb-repo-'));
    await execa('git', ['init', '-q', '--bare', '-b', 'main', remote]);

    const r = g(repo);
    await r(['init', '-q', '-b', 'main']);
    await r(['config', 'commit.gpgsign', 'false']);
    await r(['config', 'user.email', 't@t']);
    await r(['config', 'user.name', 'T']);
    await r(['remote', 'add', 'origin', remote]);

    // main=c0 ; staging=c0 ; dev=c0+c1 → origin/staging FF vers origin/dev OK
    writeFileSync(join(repo, 'a.txt'), 'c0\n');
    await r(['add', '.']);
    await r(['commit', '-q', '-m', 'c0']);
    await r(['branch', 'staging']);
    await r(['checkout', '-q', '-b', 'dev']);
    writeFileSync(join(repo, 'a.txt'), 'c0\nc1\n');
    await r(['add', '.']);
    await r(['commit', '-q', '-m', 'c1']);
    await r(['push', '-q', 'origin', 'main', 'staging', 'dev']);
  });

  afterAll(() => {
    if (repo) rmSync(repo, { recursive: true, force: true });
    if (remote) rmSync(remote, { recursive: true, force: true });
  });

  it('remoteBranchExists', async () => {
    expect(await remoteBranchExists('dev', repo)).toBe(true);
    expect(await remoteBranchExists('staging', repo)).toBe(true);
    expect(await remoteBranchExists('ghost', repo)).toBe(false);
  });

  it('localCommitsAhead = 0 quand local aligné sur origin', async () => {
    expect(await localCommitsAhead('dev', repo)).toBe(0);
  });

  it('validateSourceBranch ok quand FF + rien à pousser', async () => {
    expect(await validateSourceBranch('dev', 'staging', repo)).toEqual({ ok: true });
  });

  it('validateSourceBranch bloque si branche absente d origin', async () => {
    const res = await validateSourceBranch('ghost', 'staging', repo);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toContain("n'existe pas sur origin");
  });

  it('validateSourceBranch bloque si commits locaux non poussés', async () => {
    // commit local sur dev sans push
    writeFileSync(join(repo, 'a.txt'), 'c0\nc1\nlocal2\n');
    await g(repo)(['add', '.']);
    await g(repo)(['commit', '-q', '-m', 'local2']);

    expect(await localCommitsAhead('dev', repo)).toBe(1);
    const res = await validateSourceBranch('dev', 'staging', repo);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toContain('non poussé');
  });
});

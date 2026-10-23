import { describe, expect, it } from 'vitest';

import { dbInitialState, dbReducer } from '../src/state/dbWizardState.js';
import type { DumpEntry } from '../src/services/db.js';

const fakeDump: DumpEntry = {
  name: 'db-dump-vascockpit-2026-06-01T14-15-16-PROD.dump',
  path: '/srv/vas-dumps/db-dump-vascockpit-2026-06-01T14-15-16-PROD.dump',
  size: 1,
  mtimeMs: 1,
};

describe('db reducer — flot dump', () => {
  it('initialState : step=action', () => {
    expect(dbInitialState.step).toBe('action');
  });

  it('dump : action → env → confirm (pas de sélection de dump)', () => {
    let s = dbReducer(dbInitialState, { type: 'SELECT_ACTION', action: 'dump' });
    expect(s.step).toBe('env');
    s = dbReducer(s, { type: 'SELECT_ENV', env: 'PROD' });
    expect(s.step).toBe('confirm');
    expect(s.env).toBe('PROD');
  });
});

describe('db reducer — flot restore', () => {
  it('restore : action → env → dump-select → confirm', () => {
    let s = dbReducer(dbInitialState, { type: 'SELECT_ACTION', action: 'restore' });
    s = dbReducer(s, { type: 'SELECT_ENV', env: 'STAGING' });
    expect(s.step).toBe('dump-select');
    s = dbReducer(s, { type: 'SELECT_DUMP', dump: fakeDump });
    expect(s.step).toBe('confirm');
    expect(s.dump?.name).toBe(fakeDump.name);
  });
});

describe('db reducer — exécution & sorties', () => {
  it('START_RUN passe en run + isRunning', () => {
    const s = dbReducer({ ...dbInitialState, step: 'confirm' }, { type: 'START_RUN' });
    expect(s.step).toBe('run');
    expect(s.isRunning).toBe(true);
  });

  it('SET_DONE → done, isRunning=false, exitCode', () => {
    const s = dbReducer({ ...dbInitialState, step: 'run', isRunning: true }, { type: 'SET_DONE', exitCode: 0 });
    expect(s.step).toBe('done');
    expect(s.isRunning).toBe(false);
    expect(s.exitCode).toBe(0);
  });

  it('SET_RUN_ERROR → error + message', () => {
    const s = dbReducer(dbInitialState, { type: 'SET_RUN_ERROR', reason: 'boom' });
    expect(s.step).toBe('error');
    expect(s.runError).toBe('boom');
  });

  it('CANCEL → cancelled', () => {
    expect(dbReducer(dbInitialState, { type: 'CANCEL' }).step).toBe('cancelled');
  });

  it('APPEND_LOG accumule les lignes', () => {
    let s = dbReducer(dbInitialState, { type: 'APPEND_LOG', line: 'a' });
    s = dbReducer(s, { type: 'APPEND_LOG', line: 'b' });
    expect(s.logLines).toEqual(['a', 'b']);
  });
});

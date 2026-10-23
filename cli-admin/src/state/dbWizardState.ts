import type { DbAction, DbEnvName, DumpEntry } from '../services/db.js';

/**
 * Machine à états du wizard `db` (dump / restore), sur le modèle du wizard deploy
 * (`wizardState.ts`) mais distincte : les étapes et le payload diffèrent.
 *
 * Flot :
 *   action → env → [dump-select (restore uniquement)] → confirm → run → done
 * Sorties terminales : done | cancelled | error.
 */
export type DbStep =
  | 'action'
  | 'env'
  | 'dump-select'
  | 'confirm'
  | 'run'
  | 'done'
  | 'cancelled'
  | 'error';

export type DbWizardState = {
  step: DbStep;
  action: DbAction | null;
  env: DbEnvName;
  /** Dump sélectionné (restore uniquement). */
  dump: DumpEntry | null;
  logLines: string[];
  isRunning: boolean;
  exitCode: number | null;
  runError: string | null;
};

export type DbWizardAction =
  | { type: 'SELECT_ACTION'; action: DbAction }
  | { type: 'SELECT_ENV'; env: DbEnvName }
  | { type: 'SELECT_DUMP'; dump: DumpEntry }
  | { type: 'START_RUN' }
  | { type: 'APPEND_LOG'; line: string }
  | { type: 'SET_DONE'; exitCode: number }
  | { type: 'SET_RUN_ERROR'; reason: string }
  | { type: 'CANCEL' };

export const dbInitialState: DbWizardState = {
  step: 'action',
  action: null,
  env: 'STAGING',
  dump: null,
  logLines: [],
  isRunning: false,
  exitCode: null,
  runError: null,
};

const MAX_LOG_LINES = 500;

export function dbReducer(state: DbWizardState, action: DbWizardAction): DbWizardState {
  switch (action.type) {
    case 'SELECT_ACTION':
      return { ...state, action: action.action, step: 'env' };
    case 'SELECT_ENV':
      // restore → choisir le dump à restaurer ; dump → directement le récap.
      return {
        ...state,
        env: action.env,
        step: state.action === 'restore' ? 'dump-select' : 'confirm',
      };
    case 'SELECT_DUMP':
      return { ...state, dump: action.dump, step: 'confirm' };
    case 'START_RUN':
      return { ...state, step: 'run', isRunning: true };
    case 'APPEND_LOG': {
      const next =
        state.logLines.length >= MAX_LOG_LINES
          ? [...state.logLines.slice(state.logLines.length - MAX_LOG_LINES + 1), action.line]
          : [...state.logLines, action.line];
      return { ...state, logLines: next };
    }
    case 'SET_DONE':
      return { ...state, step: 'done', isRunning: false, exitCode: action.exitCode };
    case 'SET_RUN_ERROR':
      return { ...state, step: 'error', isRunning: false, runError: action.reason };
    case 'CANCEL':
      return { ...state, step: 'cancelled' };
  }
}

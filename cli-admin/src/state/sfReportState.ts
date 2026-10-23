import type { DbEnvName } from '../services/db.js';
import type { SfRunHeader, SfRunItem } from '../services/sfReport.js';

export type SfReportStep =
  | 'env'
  | 'loading-runs'
  | 'runs'
  | 'recap'
  | 'loading-detail'
  | 'detail'
  | 'error'
  | 'exit';

export type SfReportState = {
  step: SfReportStep;
  env: DbEnvName | null;
  runs: SfRunHeader[];
  selected: SfRunHeader | null;
  items: SfRunItem[];
  error: string | null;
};

export type SfReportAction =
  | { type: 'SELECT_ENV'; env: DbEnvName }
  | { type: 'BACK_TO_ENV' }
  | { type: 'RUNS_LOADED'; runs: SfRunHeader[] }
  | { type: 'SELECT_RUN'; run: SfRunHeader }
  | { type: 'ENTER_DETAIL' }
  | { type: 'DETAIL_LOADED'; items: SfRunItem[] }
  | { type: 'BACK_TO_RUNS' }
  | { type: 'BACK_TO_RECAP' }
  | { type: 'FAIL'; error: string }
  | { type: 'EXIT' };

export const sfReportInitialState: SfReportState = {
  step: 'env',
  env: null,
  runs: [],
  selected: null,
  items: [],
  error: null,
};

export function sfReportReducer(
  state: SfReportState,
  action: SfReportAction,
): SfReportState {
  switch (action.type) {
    case 'SELECT_ENV':
      return { ...state, env: action.env, step: 'loading-runs' };
    case 'BACK_TO_ENV':
      return {
        ...state,
        runs: [],
        selected: null,
        items: [],
        error: null,
        step: 'env',
      };
    case 'RUNS_LOADED':
      return { ...state, runs: action.runs, step: 'runs' };
    case 'SELECT_RUN':
      return { ...state, selected: action.run, step: 'recap' };
    case 'ENTER_DETAIL':
      return { ...state, step: 'loading-detail' };
    case 'DETAIL_LOADED':
      return { ...state, items: action.items, step: 'detail' };
    case 'BACK_TO_RUNS':
      return { ...state, selected: null, items: [], step: 'runs' };
    case 'BACK_TO_RECAP':
      return { ...state, items: [], step: 'recap' };
    case 'FAIL':
      return { ...state, error: action.error, step: 'error' };
    case 'EXIT':
      return { ...state, step: 'exit' };
  }
}

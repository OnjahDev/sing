import type { EnvName } from '../services/env.js';

export type Step =
  | 'env'
  | 'branch-choice'
  | 'branch-select'
  | 'options'
  | 'confirm'
  | 'run'
  | 'done'
  | 'cancelled'
  | 'ff-error';

export type WizardState = {
  step: Step;
  env: EnvName;
  wantMerge: boolean | null;
  sourceBranch: string | null;
  reset: boolean;
  withBootstrap: boolean;
  preservePrompts: boolean;
  preserveAttachments: boolean;
  preserveActionPlans: boolean;
  ffError: string | null;
  logLines: string[];
  isRunning: boolean;
  exitCode: number | null;
  runError: string | null;
};

export type Action =
  | { type: 'SELECT_ENV'; env: EnvName }
  | { type: 'SET_WANT_MERGE'; value: boolean }
  | { type: 'SET_BRANCH'; branch: string }
  | { type: 'TOGGLE_RESET' }
  | { type: 'TOGGLE_WITH_BOOTSTRAP' }
  | { type: 'TOGGLE_PRESERVE_PROMPTS' }
  | { type: 'TOGGLE_PRESERVE_ATTACHMENTS' }
  | { type: 'TOGGLE_PRESERVE_ACTION_PLANS' }
  | { type: 'GO_TO_CONFIRM' }
  | { type: 'START_RUN' }
  | { type: 'APPEND_LOG'; line: string }
  | { type: 'SET_DONE'; exitCode: number }
  | { type: 'SET_RUN_ERROR'; reason: string }
  | { type: 'FF_ERROR'; reason: string }
  | { type: 'CANCEL' };

export const initialState: WizardState = {
  step: 'env',
  env: 'STAGING',
  wantMerge: null,
  sourceBranch: null,
  reset: false,
  withBootstrap: false,
  preservePrompts: false,
  preserveAttachments: false,
  preserveActionPlans: false,
  ffError: null,
  logLines: [],
  isRunning: false,
  exitCode: null,
  runError: null,
};

const MAX_LOG_LINES = 500;

export function reducer(state: WizardState, action: Action): WizardState {
  switch (action.type) {
    case 'SELECT_ENV':
      return { ...state, env: action.env, step: 'branch-choice' };
    case 'SET_WANT_MERGE':
      return action.value
        ? { ...state, wantMerge: true, step: 'branch-select' }
        : { ...state, wantMerge: false, sourceBranch: null, step: 'options' };
    case 'SET_BRANCH':
      return { ...state, sourceBranch: action.branch, step: 'options' };
    case 'TOGGLE_RESET': {
      const nextReset = !state.reset;
      return {
        ...state,
        reset: nextReset,
        // --with-bootstrap ON par défaut quand reset passe à ON : régénère une reco
        // fraîche (comportement historique). OFF = réutiliser la dernière génération.
        withBootstrap: nextReset,
        // Les --preserve-* sont ON par défaut chaque fois que reset passe à ON
        // (cas le plus safe : éviter une perte involontaire). Quand reset repasse
        // à OFF, ils sont réinitialisés à OFF (ils n'ont pas de sens sans reset).
        preservePrompts: nextReset,
        preserveAttachments: nextReset,
        preserveActionPlans: nextReset,
      };
    }
    case 'TOGGLE_WITH_BOOTSTRAP':
      if (!state.reset) return state;
      return { ...state, withBootstrap: !state.withBootstrap };
    case 'TOGGLE_PRESERVE_PROMPTS':
      // Garde-fou : ne se toggle que si reset est actif.
      if (!state.reset) return state;
      return { ...state, preservePrompts: !state.preservePrompts };
    case 'TOGGLE_PRESERVE_ATTACHMENTS':
      if (!state.reset) return state;
      return { ...state, preserveAttachments: !state.preserveAttachments };
    case 'TOGGLE_PRESERVE_ACTION_PLANS':
      if (!state.reset) return state;
      return { ...state, preserveActionPlans: !state.preserveActionPlans };
    case 'GO_TO_CONFIRM':
      return { ...state, step: 'confirm' };
    case 'START_RUN':
      return { ...state, step: 'run', isRunning: true };
    case 'APPEND_LOG': {
      const next = state.logLines.length >= MAX_LOG_LINES
        ? [...state.logLines.slice(state.logLines.length - MAX_LOG_LINES + 1), action.line]
        : [...state.logLines, action.line];
      return { ...state, logLines: next };
    }
    case 'SET_DONE':
      return { ...state, step: 'done', isRunning: false, exitCode: action.exitCode };
    case 'SET_RUN_ERROR':
      return { ...state, step: 'done', isRunning: false, runError: action.reason };
    case 'FF_ERROR':
      return { ...state, step: 'ff-error', ffError: action.reason };
    case 'CANCEL':
      return { ...state, step: 'cancelled' };
  }
}

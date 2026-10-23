import { useReducer } from 'react';

import {
  dbInitialState,
  dbReducer,
  type DbWizardAction,
  type DbWizardState,
} from './dbWizardState.js';

export type DbWizardHandle = {
  state: DbWizardState;
  dispatch: (action: DbWizardAction) => void;
};

export function useDbWizard(): DbWizardHandle {
  const [state, dispatch] = useReducer(dbReducer, dbInitialState);
  return { state, dispatch };
}

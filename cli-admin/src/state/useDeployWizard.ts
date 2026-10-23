import { useReducer } from 'react';

import { initialState, reducer, type Action, type WizardState } from './wizardState.js';

export type WizardHandle = {
  state: WizardState;
  dispatch: (action: Action) => void;
};

export function useDeployWizard(): WizardHandle {
  const [state, dispatch] = useReducer(reducer, initialState);
  return { state, dispatch };
}

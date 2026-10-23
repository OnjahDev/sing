import { useEffect } from 'react';
import { useApp } from 'ink';

import { useDeployWizard } from '../state/useDeployWizard.js';
import type { WizardState } from '../state/wizardState.js';
import { EnvPage, DEPLOY_ENV_ITEMS } from './pages/EnvPage.js';
import { BranchPage } from './pages/BranchPage.js';
import { OptionsPage } from './pages/OptionsPage.js';
import { ConfirmPage } from './pages/ConfirmPage.js';
import { RunPage } from './pages/RunPage.js';

type Props = {
  onExit: (state: WizardState) => void;
};

export function App({ onExit }: Props) {
  const { state, dispatch } = useDeployWizard();
  const { exit } = useApp();

  useEffect(() => {
    if (state.step === 'done' || state.step === 'cancelled' || state.step === 'ff-error') {
      onExit(state);
      exit();
    }
  }, [state.step, state, onExit, exit]);

  switch (state.step) {
    case 'env':
      return (
        <EnvPage
          items={DEPLOY_ENV_ITEMS}
          onSelect={(env) => dispatch({ type: 'SELECT_ENV', env })}
          onCancel={() => dispatch({ type: 'CANCEL' })}
        />
      );
    case 'branch-choice':
    case 'branch-select':
      return <BranchPage state={state} dispatch={dispatch} />;
    case 'options':
      return <OptionsPage state={state} dispatch={dispatch} />;
    case 'confirm':
      return <ConfirmPage state={state} dispatch={dispatch} />;
    case 'run':
      return <RunPage state={state} dispatch={dispatch} />;
    case 'done':
    case 'cancelled':
    case 'ff-error':
      return null;
  }
}

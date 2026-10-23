import { Box, Text, useInput } from 'ink';

import type { Action, WizardState } from '../../state/wizardState.js';
import { envConfig } from '../../services/env.js';

type Props = {
  state: WizardState;
  dispatch: (action: Action) => void;
};

export function ConfirmPage({ state, dispatch }: Props) {
  useInput((_input, key) => {
    if (key.escape) {
      dispatch({ type: 'CANCEL' });
      return;
    }
    if (key.return) {
      dispatch({ type: 'START_RUN' });
    }
  });

  const targetBranch = envConfig(state.env).branch;
  const mergeLine = state.sourceBranch
    ? `push origin/${state.sourceBranch} → origin/${targetBranch} (fast-forward, sans checkout)`
    : `pas de nouveau merge (${targetBranch} refresh tel quel)`;
  // PROD en rouge gras pour aligner la perception visuelle avec EnvPage et
  // forcer un instant de relecture avant [Entrée].
  const envColor = state.env === 'PROD' ? 'red' : 'cyan';
  const envBold = state.env === 'PROD';

  return (
    <Box flexDirection="column" paddingY={1}>
      <Text bold>Récapitulatif</Text>
      <Box marginLeft={2} marginY={1} flexDirection="column">
        <Text>
          environnement : <Text color={envColor} bold={envBold}>{state.env}</Text>
        </Text>
        <Text>
          merge         : <Text color="cyan">{mergeLine}</Text>
        </Text>
        <Text>
          reset         : <Text color={state.reset ? 'yellow' : 'cyan'}>{state.reset ? 'OUI (db:reset + reimport)' : 'non'}</Text>
        </Text>
        {state.reset && (
          <Text>
            with bootstrap       : <Text color={state.withBootstrap ? 'green' : 'cyan'}>{state.withBootstrap ? 'OUI (reco fraîche)' : 'non (réutilise la dernière génération)'}</Text>
          </Text>
        )}
        {state.reset && (
          <Text>
            preserve prompts     : <Text color={state.preservePrompts ? 'green' : 'cyan'}>{state.preservePrompts ? 'OUI (prompts custom + settings)' : 'non'}</Text>
          </Text>
        )}
        {state.reset && (
          <Text>
            preserve attachments : <Text color={state.preserveAttachments ? 'green' : 'cyan'}>{state.preserveAttachments ? 'OUI (pièces jointes LLM + OCR)' : 'non'}</Text>
          </Text>
        )}
        {state.reset && (
          <Text>
            preserve plans       : <Text color={state.preserveActionPlans ? 'green' : 'cyan'}>{state.preserveActionPlans ? "OUI (plans d'action commerciale)" : 'non'}</Text>
          </Text>
        )}
      </Box>
      <Text dimColor>[Entrée] exécuter · [Esc] annuler</Text>
    </Box>
  );
}

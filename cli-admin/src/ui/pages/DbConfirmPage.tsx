import { useState } from 'react';
import { Box, Text, useInput } from 'ink';

import type { DbWizardState } from '../../state/dbWizardState.js';

type Props = {
  state: DbWizardState;
  onConfirm: () => void;
  onCancel: () => void;
};

export function DbConfirmPage({ state, onConfirm, onCancel }: Props) {
  // Restore PROD = le cas le plus dangereux : on exige de retaper « PROD » pour
  // armer [Entrée] (confirmation renforcée, cf. point de vigilance #1 du ticket).
  const reinforced = state.action === 'restore' && state.env === 'PROD';
  const [typed, setTyped] = useState('');
  const armed = !reinforced || typed.toUpperCase() === 'PROD';

  useInput((input, key) => {
    if (key.escape) {
      onCancel();
      return;
    }
    if (key.return) {
      if (armed) onConfirm();
      return;
    }
    if (!reinforced) return;
    if (key.backspace || key.delete) {
      setTyped((t) => t.slice(0, -1));
    } else if (input && !key.ctrl && !key.meta) {
      setTyped((t) => (t + input).slice(0, 8));
    }
  });

  const envColor = state.env === 'PROD' ? 'red' : 'cyan';
  const actionColor = state.action === 'restore' ? 'red' : 'green';
  const crossEnv =
    state.action === 'restore' &&
    state.dump &&
    !state.dump.name.includes(`-${state.env}.`) &&
    /-(?:PROD|STAGING|LOCAL)\.dump$/.test(state.dump.name);

  return (
    <Box flexDirection="column" paddingY={1}>
      <Text bold>Récapitulatif</Text>
      <Box marginLeft={2} marginY={1} flexDirection="column">
        <Text>
          action        : <Text color={actionColor} bold>{state.action}</Text>
        </Text>
        <Text>
          environnement : <Text color={envColor} bold={state.env === 'PROD'}>{state.env}</Text>
        </Text>
        {state.action === 'dump' ? (
          <Text>
            destination   : <Text color="cyan">/srv/vas-dumps/db-dump-vascockpit-&lt;UTC&gt;-{state.env}.dump</Text>
          </Text>
        ) : (
          <Text>
            fichier       : <Text color="cyan">{state.dump?.name ?? '(aucun)'}</Text>
          </Text>
        )}
      </Box>

      {state.action === 'restore' ? (
        <Box flexDirection="column" marginBottom={1}>
          <Text color="yellow">
            ⚠ restore destructif : drop + recrée les objets de la base {state.env}. Un dump de
            sécurité est pris juste avant.
          </Text>
          {crossEnv ? (
            <Text color="yellow" bold>
              ⚠ le dump sélectionné ne provient pas de {state.env} (clone cross-env).
            </Text>
          ) : null}
        </Box>
      ) : null}

      {reinforced ? (
        <Box flexDirection="column" marginBottom={1}>
          <Text color="red" bold>
            Confirmation renforcée — retape « PROD » pour armer : <Text color="white">{typed || '…'}</Text>
          </Text>
        </Box>
      ) : null}

      <Text dimColor>
        {armed ? '[Entrée] exécuter' : '[Entrée] (désarmé)'} · [Esc] annuler
      </Text>
    </Box>
  );
}

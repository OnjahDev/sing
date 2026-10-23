import { useState } from 'react';
import { Box, Text, useInput } from 'ink';

import type { Action, WizardState } from '../../state/wizardState.js';

type Props = {
  state: WizardState;
  dispatch: (action: Action) => void;
};

type ItemKey =
  | 'reset'
  | 'with-bootstrap'
  | 'preserve-prompts'
  | 'preserve-attachments'
  | 'preserve-action-plans';

export function OptionsPage({ state, dispatch }: Props) {
  const [cursor, setCursor] = useState(0);

  // Items visibles : reset toujours ; les preserve-* uniquement si reset est coché.
  const items: ItemKey[] = state.reset
    ? [
        'reset',
        'with-bootstrap',
        'preserve-prompts',
        'preserve-attachments',
        'preserve-action-plans',
      ]
    : ['reset'];
  const focus = items[Math.min(cursor, items.length - 1)];

  const toggle = (key: ItemKey) => {
    if (key === 'reset') dispatch({ type: 'TOGGLE_RESET' });
    else if (key === 'with-bootstrap') dispatch({ type: 'TOGGLE_WITH_BOOTSTRAP' });
    else if (key === 'preserve-prompts') dispatch({ type: 'TOGGLE_PRESERVE_PROMPTS' });
    else if (key === 'preserve-attachments') dispatch({ type: 'TOGGLE_PRESERVE_ATTACHMENTS' });
    else dispatch({ type: 'TOGGLE_PRESERVE_ACTION_PLANS' });
  };

  useInput((input, key) => {
    if (key.escape) {
      dispatch({ type: 'CANCEL' });
      return;
    }
    if (key.return) {
      dispatch({ type: 'GO_TO_CONFIRM' });
      return;
    }
    if (input === ' ') {
      toggle(focus);
      return;
    }
    if (key.upArrow) setCursor((c) => Math.max(0, c - 1));
    else if (key.downArrow) setCursor((c) => Math.min(items.length - 1, c + 1));
  });

  return (
    <Box flexDirection="column" paddingY={1}>
      <Text bold>Paramètres du deploy</Text>
      <Box marginLeft={2} marginY={1} flexDirection="column">
        <OptionRow
          label="--reset"
          help="(drop DB + seed users + data:import — destructif)"
          checked={state.reset}
          focused={focus === 'reset'}
          activeColor="yellow"
        />
        {state.reset && (
          <Box marginLeft={4} flexDirection="column">
            <OptionRow
              label="--with-bootstrap"
              help="(régénère une reco fraîche ; sinon réutilise la dernière génération)"
              checked={state.withBootstrap}
              focused={focus === 'with-bootstrap'}
              activeColor="green"
            />
            <OptionRow
              label="--preserve-prompts"
              help="(backup/restore prompts custom + settings)"
              checked={state.preservePrompts}
              focused={focus === 'preserve-prompts'}
              activeColor="green"
            />
            <OptionRow
              label="--preserve-attachments"
              help="(backup/restore pièces jointes LLM + cache OCR)"
              checked={state.preserveAttachments}
              focused={focus === 'preserve-attachments'}
              activeColor="green"
            />
            <OptionRow
              label="--preserve-action-plans"
              help="(backup/restore plans d'action commerciale)"
              checked={state.preserveActionPlans}
              focused={focus === 'preserve-action-plans'}
              activeColor="green"
            />
          </Box>
        )}
      </Box>
      <Text dimColor>
        {state.reset ? '[↑↓] focus · ' : ''}[Espace] toggle · [Entrée] continuer · [Esc] annuler
      </Text>
    </Box>
  );
}

function OptionRow({
  label,
  help,
  checked,
  focused,
  activeColor,
}: {
  label: string;
  help: string;
  checked: boolean;
  focused: boolean;
  activeColor: 'yellow' | 'green';
}) {
  return (
    <Text>
      <Text color={focused ? 'cyan' : undefined}>{focused ? '▸ ' : '  '}</Text>
      <Text color={checked ? activeColor : undefined}>{checked ? '[x]' : '[ ]'}</Text>{' '}
      <Text bold={checked} color={checked ? activeColor : undefined}>
        {label}
      </Text>{' '}
      <Text dimColor>{help}</Text>
    </Text>
  );
}

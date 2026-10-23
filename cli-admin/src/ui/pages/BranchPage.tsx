import { useEffect, useState } from 'react';
import { Box, Text, useInput } from 'ink';
import SelectInput from 'ink-select-input';
import Spinner from 'ink-spinner';

import type { Action, WizardState } from '../../state/wizardState.js';
import { DEFAULT_SOURCE_BRANCH, envConfig } from '../../services/env.js';
import { fetchOrigin, listBranches, validateSourceBranch } from '../../services/git.js';

type Props = {
  state: WizardState;
  dispatch: (action: Action) => void;
};

export function BranchPage({ state, dispatch }: Props) {
  if (state.wantMerge === null) {
    return <YesNoChoice state={state} dispatch={dispatch} />;
  }
  return <BranchSelector state={state} dispatch={dispatch} />;
}

function YesNoChoice({
  state,
  dispatch,
}: {
  state: WizardState;
  dispatch: (action: Action) => void;
}) {
  const [hover, setHover] = useState<'yes' | 'no'>('yes');
  const targetBranch = envConfig(state.env).branch;

  useInput((_input, key) => {
    if (key.escape) {
      dispatch({ type: 'CANCEL' });
      return;
    }
    if (key.leftArrow || key.upArrow) setHover('yes');
    else if (key.rightArrow || key.downArrow) setHover('no');
    else if (key.return) {
      dispatch({ type: 'SET_WANT_MERGE', value: hover === 'yes' });
    }
  });

  return (
    <Box flexDirection="column" paddingY={1}>
      <Text bold>
        Merger une branche source dans <Text color="cyan">{targetBranch}</Text> avant deploy ?
      </Text>
      <Box marginLeft={2} marginY={1} flexDirection="column">
        <Text color={hover === 'yes' ? 'green' : undefined}>
          {hover === 'yes' ? '▸ ' : '  '}Oui
        </Text>
        <Text color={hover === 'no' ? 'green' : undefined}>
          {hover === 'no' ? '▸ ' : '  '}Non (refresh {targetBranch} tel quel)
        </Text>
      </Box>
      <Text dimColor>[↑↓] sélection · [Entrée] valider · [Esc] annuler</Text>
    </Box>
  );
}

type BranchItem = { label: string; value: string };

function BranchSelector({
  state,
  dispatch,
}: {
  state: WizardState;
  dispatch: (action: Action) => void;
}) {
  const [branches, setBranches] = useState<BranchItem[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [checking, setChecking] = useState<string | null>(null);
  const targetBranch = envConfig(state.env).branch;

  useEffect(() => {
    (async () => {
      try {
        await fetchOrigin();
        const names = await listBranches();
        setBranches(names.map((n) => ({ label: n, value: n })));
      } catch (err) {
        setLoadError((err as Error).message);
      }
    })();
  }, []);

  useInput((_input, key) => {
    if (key.escape) {
      dispatch({ type: 'CANCEL' });
    }
  });

  if (loadError) {
    return (
      <Box flexDirection="column" paddingY={1}>
        <Text color="red">✗ Impossible de lister les branches : {loadError}</Text>
        <Text dimColor>[Esc] retour au prompt</Text>
      </Box>
    );
  }

  if (branches === null) {
    return (
      <Box paddingY={1}>
        <Spinner type="dots" />
        <Text> fetch origin + listing des branches…</Text>
      </Box>
    );
  }

  if (checking) {
    return (
      <Box paddingY={1}>
        <Spinner type="dots" />
        <Text> Validation de {checking} (origin, commits non poussés, fast-forward)…</Text>
      </Box>
    );
  }

  const defaultIndex = Math.max(
    0,
    branches.findIndex((b) => b.value === DEFAULT_SOURCE_BRANCH),
  );

  return (
    <Box flexDirection="column" paddingY={1}>
      <Text bold>Branche source à merger dans `{targetBranch}` :</Text>
      <Box marginLeft={2} marginTop={1}>
        <SelectInput
          items={branches}
          initialIndex={defaultIndex}
          onSelect={async (item) => {
            setChecking(item.value);
            try {
              // Garde-temps : la validation n'enchaîne que des commandes git locales
              // (<1s). Si elle dépasse, on remonte une erreur plutôt que de laisser
              // le spinner figé (cf. blocage observé en REPL+Ink).
              const timeout = new Promise<never>((_, reject) =>
                setTimeout(() => reject(new Error('timeout (>20s) — git bloqué ?')), 20_000),
              );
              const result = await Promise.race([
                validateSourceBranch(item.value, targetBranch),
                timeout,
              ]);
              if (result.ok) {
                dispatch({ type: 'SET_BRANCH', branch: item.value });
              } else {
                dispatch({ type: 'FF_ERROR', reason: result.reason });
              }
            } catch (err) {
              // Sans ce catch, un throw laissait le spinner figé (rejet de promesse
              // non géré) — on le remonte comme erreur visible plutôt qu'un blocage.
              dispatch({
                type: 'FF_ERROR',
                reason: `Échec de validation de "${item.value}" : ${(err as Error).message}`,
              });
            }
          }}
        />
      </Box>
      <Text dimColor>[↑↓] sélection · [Entrée] valider · [Esc] annuler</Text>
    </Box>
  );
}

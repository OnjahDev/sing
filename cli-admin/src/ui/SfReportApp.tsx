import { useEffect, useReducer } from 'react';
import { Box, Text, useApp, useInput } from 'ink';

import {
  sfReportInitialState,
  sfReportReducer,
  type SfReportState,
} from '../state/sfReportState.js';
import { fetchActedRuns, fetchRunItems } from '../services/sfReport.js';
import { checkDbEnv, type DbEnvName } from '../services/db.js';
import { EnvPage, type EnvItem } from './pages/EnvPage.js';
import { SfRunListPage } from './pages/SfRunListPage.js';
import { SfRecapPage } from './pages/SfRecapPage.js';
import { SfDetailPage } from './pages/SfDetailPage.js';

type Props = {
  onExit: (state: SfReportState) => void;
};

const SF_ENV_ITEMS: readonly EnvItem<DbEnvName>[] = [
  { key: 'LOCAL', label: 'LOCAL', help: 'base de dev locale — DATABASE_URL de back/.env' },
  { key: 'STAGING', label: 'STAGING', help: 'staging natif — back/.env.staging' },
  {
    key: 'PROD',
    label: 'PROD',
    help: 'prod conteneurisée — docker exec psql (lecture seule)',
    danger: true,
    warning: '⚠ PROD — lecture seule (audit), aucune écriture. Données réelles.',
  },
];

function Loading({ text }: { text: string }) {
  return (
    <Box paddingY={1}>
      <Text color="cyan">⏳ {text}</Text>
    </Box>
  );
}

function ErrorPage({ error, onExit }: { error: string; onExit: () => void }) {
  useInput(() => onExit());
  return (
    <Box flexDirection="column" paddingY={1}>
      <Text color="red" bold>
        ✗ {error}
      </Text>
      <Text dimColor>[une touche] quitter</Text>
    </Box>
  );
}

export function SfReportApp({ onExit }: Props) {
  const [state, dispatch] = useReducer(sfReportReducer, sfReportInitialState);
  const { exit } = useApp();

  // Chargement de la liste des batchs (selon l'env choisi).
  useEffect(() => {
    if (state.step !== 'loading-runs' || !state.env) return;
    let alive = true;
    const env = state.env;
    void (async () => {
      try {
        const runs = await fetchActedRuns(env, 50);
        if (alive) dispatch({ type: 'RUNS_LOADED', runs });
      } catch (err) {
        if (alive) dispatch({ type: 'FAIL', error: (err as Error).message });
      }
    })();
    return () => {
      alive = false;
    };
  }, [state.step, state.env]);

  // Chargement du détail d'un batch.
  useEffect(() => {
    if (state.step !== 'loading-detail' || !state.selected || !state.env) return;
    let alive = true;
    const env = state.env;
    const runId = state.selected.id;
    void (async () => {
      try {
        const items = await fetchRunItems(env, runId);
        if (alive) dispatch({ type: 'DETAIL_LOADED', items });
      } catch (err) {
        if (alive) dispatch({ type: 'FAIL', error: (err as Error).message });
      }
    })();
    return () => {
      alive = false;
    };
  }, [state.step, state.selected, state.env]);

  // Sortie propre.
  useEffect(() => {
    if (state.step === 'exit') {
      onExit(state);
      exit();
    }
  }, [state.step, state, onExit, exit]);

  switch (state.step) {
    case 'env':
      return (
        <EnvPage
          items={SF_ENV_ITEMS}
          onSelect={(env) => {
            const avail = checkDbEnv(env);
            if (!avail.ok) {
              dispatch({ type: 'FAIL', error: avail.reason });
              return;
            }
            dispatch({ type: 'SELECT_ENV', env });
          }}
          onCancel={() => dispatch({ type: 'EXIT' })}
        />
      );
    case 'loading-runs':
      return <Loading text={`Chargement des batchs (${state.env})…`} />;
    case 'runs':
      return (
        <SfRunListPage
          env={state.env}
          runs={state.runs}
          onSelect={(run) => dispatch({ type: 'SELECT_RUN', run })}
          onBack={() => dispatch({ type: 'BACK_TO_ENV' })}
          onExit={() => dispatch({ type: 'EXIT' })}
        />
      );
    case 'recap':
      return state.selected ? (
        <SfRecapPage
          env={state.env}
          run={state.selected}
          onDetail={() => dispatch({ type: 'ENTER_DETAIL' })}
          onBack={() => dispatch({ type: 'BACK_TO_RUNS' })}
          onExit={() => dispatch({ type: 'EXIT' })}
        />
      ) : null;
    case 'loading-detail':
      return <Loading text={`Chargement du détail (${state.env})…`} />;
    case 'detail':
      return state.selected ? (
        <SfDetailPage
          env={state.env}
          run={state.selected}
          items={state.items}
          onBack={() => dispatch({ type: 'BACK_TO_RECAP' })}
        />
      ) : null;
    case 'error':
      return (
        <ErrorPage
          error={state.error ?? 'Erreur inconnue'}
          onExit={() => dispatch({ type: 'EXIT' })}
        />
      );
    case 'exit':
      return null;
  }
}

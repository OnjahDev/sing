import { useEffect } from 'react';
import { useApp } from 'ink';

import { useDbWizard } from '../state/useDbWizard.js';
import type { DbWizardState } from '../state/dbWizardState.js';
import { checkDbEnv, type DbEnvName } from '../services/db.js';
import { ActionPage } from './pages/ActionPage.js';
import { EnvPage, type EnvItem } from './pages/EnvPage.js';
import { DumpSelectPage } from './pages/DumpSelectPage.js';
import { DbConfirmPage } from './pages/DbConfirmPage.js';
import { DbRunPage } from './pages/DbRunPage.js';

type Props = {
  onExit: (state: DbWizardState) => void;
};

/**
 * Envs du wizard `db` : LOCAL en plus de STAGING/PROD. LOCAL est exclusif à `db`
 * (deploy ne l'expose pas). La disponibilité de LOCAL est vérifiée à la sélection
 * (cf. checkDbEnv → refus si le .env / la DATABASE_URL manque).
 */
const DB_ENV_ITEMS: readonly EnvItem<DbEnvName>[] = [
  { key: 'LOCAL', label: 'LOCAL', help: 'base de dev locale — DATABASE_URL de ~/comexposium_vas/back/.env' },
  { key: 'STAGING', label: 'STAGING', help: 'staging natif — 127.0.0.1:5432' },
  {
    key: 'PROD',
    label: 'PROD',
    help: 'prod conteneurisée — docker exec',
    danger: true,
  },
];

/**
 * Le warning PROD ne concerne que `restore`, qui est destructif (drop + recrée la
 * base). `dump` est en lecture seule (pg_dump) → aucun avertissement. L'action est
 * déjà choisie quand on arrive à l'étape env (action → env), d'où le paramètre.
 */
function dbEnvItems(action: DbWizardState['action']): readonly EnvItem<DbEnvName>[] {
  if (action !== 'restore') return DB_ENV_ITEMS;
  return DB_ENV_ITEMS.map((item) =>
    item.key === 'PROD'
      ? { ...item, warning: '⚠ PROD — restore destructif sur l\'instance de production.' }
      : item,
  );
}

export function DbApp({ onExit }: Props) {
  const { state, dispatch } = useDbWizard();
  const { exit } = useApp();

  useEffect(() => {
    if (state.step === 'done' || state.step === 'cancelled' || state.step === 'error') {
      onExit(state);
      exit();
    }
  }, [state.step, state, onExit, exit]);

  switch (state.step) {
    case 'action':
      return (
        <ActionPage
          onSelect={(action) => dispatch({ type: 'SELECT_ACTION', action })}
          onCancel={() => dispatch({ type: 'CANCEL' })}
        />
      );
    case 'env':
      return (
        <EnvPage
          items={dbEnvItems(state.action)}
          onSelect={(env) => {
            // Refus immédiat si l'env est indisponible (LOCAL sans .env/DATABASE_URL).
            const avail = checkDbEnv(env);
            if (!avail.ok) {
              dispatch({ type: 'SET_RUN_ERROR', reason: avail.reason });
              return;
            }
            dispatch({ type: 'SELECT_ENV', env });
          }}
          onCancel={() => dispatch({ type: 'CANCEL' })}
        />
      );
    case 'dump-select':
      return (
        <DumpSelectPage
          env={state.env}
          onSelect={(dump) => dispatch({ type: 'SELECT_DUMP', dump })}
          onCancel={() => dispatch({ type: 'CANCEL' })}
        />
      );
    case 'confirm':
      return (
        <DbConfirmPage
          state={state}
          onConfirm={() => dispatch({ type: 'START_RUN' })}
          onCancel={() => dispatch({ type: 'CANCEL' })}
        />
      );
    case 'run':
      return <DbRunPage state={state} dispatch={dispatch} />;
    case 'done':
    case 'cancelled':
    case 'error':
      return null;
  }
}

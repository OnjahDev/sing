import { useState } from 'react';
import { Box, Text, useInput } from 'ink';

import type { EnvName } from '../../services/env.js';

/**
 * Page de sélection d'environnement, partagée par les wizards `deploy` et `db`.
 * Générique (paramétrée par `items` + callbacks) plutôt que couplée à un reducer
 * ou à une liste d'env figée : `deploy` n'expose que STAGING/PROD, `db` ajoute
 * LOCAL. Le unmount/exit est géré par le composant racine du wizard (effet sur
 * step terminal), pas ici.
 */
export type EnvItem<T extends string> = {
  key: T;
  label: string;
  help: string;
  /** Met l'item en rouge au focus (env critique). */
  danger?: boolean;
  /** Avertissement affiché quand l'item est focus. */
  warning?: string;
};

type Props<T extends string> = {
  items: readonly EnvItem<T>[];
  onSelect: (env: T) => void;
  onCancel: () => void;
};

/** Liste d'envs du wizard deploy (STAGING/PROD ; pas de LOCAL). */
export const DEPLOY_ENV_ITEMS: readonly EnvItem<EnvName>[] = [
  { key: 'STAGING', label: 'STAGING', help: 'vas-staging.comexposium.com — service systemd, /srv/vas-staging' },
  {
    key: 'PROD',
    label: 'PROD',
    help: 'vas.comexposium.com — Docker compose, /opt/comexposium_vas',
    danger: true,
    warning: '⚠ Déploiement PRODUCTION — opérations destructives possibles. Confirme bien à l\'étape récap.',
  },
];

export function EnvPage<T extends string>({ items, onSelect, onCancel }: Props<T>) {
  const [cursor, setCursor] = useState(0);

  useInput((_input, key) => {
    if (key.escape) {
      onCancel();
      return;
    }
    if (key.upArrow) setCursor((c) => Math.max(0, c - 1));
    else if (key.downArrow) setCursor((c) => Math.min(items.length - 1, c + 1));
    else if (key.return) {
      onSelect(items[cursor].key);
    }
  });

  const focused = items[cursor];

  return (
    <Box flexDirection="column" paddingY={1}>
      <Text bold>Environnement cible</Text>
      <Box marginLeft={2} flexDirection="column" marginY={1}>
        {items.map((item) => {
          const isFocused = item.key === focused.key;
          // Env critique en rouge au focus ; les autres en vert (sécurité visuelle).
          const focusColor = item.danger ? 'red' : 'green';
          return (
            <Text key={item.key}>
              <Text color={isFocused ? focusColor : undefined} bold={isFocused}>
                {isFocused ? '▸ ' : '  '}
                {item.label}
              </Text>
              <Text dimColor> {item.help}</Text>
            </Text>
          );
        })}
      </Box>
      {focused.warning ? (
        <Text color="red" bold>
          {focused.warning}
        </Text>
      ) : null}
      <Text dimColor>[↑↓] sélection · [Entrée] continuer · [Esc] annuler</Text>
    </Box>
  );
}

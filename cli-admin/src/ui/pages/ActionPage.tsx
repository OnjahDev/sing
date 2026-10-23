import { useState } from 'react';
import { Box, Text, useInput } from 'ink';

import type { DbAction } from '../../services/db.js';

type Props = {
  onSelect: (action: DbAction) => void;
  onCancel: () => void;
};

const ACTION_ITEMS: { key: DbAction; label: string; help: string }[] = [
  { key: 'dump', label: 'dump', help: 'sauvegarde la base (pg_dump -Fc → .dump dans /srv/vas-dumps)' },
  { key: 'restore', label: 'restore', help: '⚠ restaure un .dump dans la base (destructif : drop + recrée)' },
];

export function ActionPage({ onSelect, onCancel }: Props) {
  const [cursor, setCursor] = useState(0);

  useInput((_input, key) => {
    if (key.escape) {
      onCancel();
      return;
    }
    if (key.upArrow) setCursor((c) => Math.max(0, c - 1));
    else if (key.downArrow) setCursor((c) => Math.min(ACTION_ITEMS.length - 1, c + 1));
    else if (key.return) {
      onSelect(ACTION_ITEMS[cursor].key);
    }
  });

  const focused = ACTION_ITEMS[cursor].key;

  return (
    <Box flexDirection="column" paddingY={1}>
      <Text bold>Action base de données</Text>
      <Box marginLeft={2} flexDirection="column" marginY={1}>
        {ACTION_ITEMS.map((item) => {
          const isFocused = item.key === focused;
          const focusColor = item.key === 'restore' ? 'red' : 'green';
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
      {focused === 'restore' ? (
        <Text color="red" bold>
          ⚠ restore = opération destructive sur la base cible. Un dump de sécurité est pris avant.
        </Text>
      ) : null}
      <Text dimColor>[↑↓] sélection · [Entrée] continuer · [Esc] annuler</Text>
    </Box>
  );
}

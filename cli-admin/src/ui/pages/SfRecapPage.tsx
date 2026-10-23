import { useState } from 'react';
import { Box, Text, useInput } from 'ink';

import type { DbEnvName } from '../../services/db.js';
import type { SfRunHeader } from '../../services/sfReport.js';

type Props = {
  env: DbEnvName | null;
  run: SfRunHeader;
  onDetail: () => void;
  onBack: () => void;
  onExit: () => void;
};

const MENU = [
  { key: 'detail', label: 'Voir le détail (items du batch)' },
  { key: 'back', label: '← Retour à la liste des batchs' },
  { key: 'quit', label: 'Quitter' },
] as const;

function fmtDate(iso: string): string {
  return `${iso.slice(0, 10)} ${iso.slice(11, 16)}`;
}

function durationLabel(run: SfRunHeader): string {
  if (!run.finishedAt) return '—';
  const ms = new Date(run.finishedAt).getTime() - new Date(run.startedAt).getTime();
  return `${(ms / 1000).toFixed(1)} s`;
}

export function SfRecapPage({ env, run, onDetail, onBack, onExit }: Props) {
  const [cursor, setCursor] = useState(0);

  useInput((_input, key) => {
    if (key.escape) {
      onBack();
      return;
    }
    if (key.upArrow) setCursor((c) => Math.max(0, c - 1));
    else if (key.downArrow) setCursor((c) => Math.min(MENU.length - 1, c + 1));
    else if (key.return) {
      const choice = MENU[cursor].key;
      if (choice === 'detail') onDetail();
      else if (choice === 'back') onBack();
      else onExit();
    }
  });

  return (
    <Box flexDirection="column" paddingY={1}>
      <Text bold>
        <Text color={env === 'PROD' ? 'red' : 'cyan'}>[{env ?? '—'}]</Text> Batch{' '}
        <Text color="cyan">{fmtDate(run.startedAt)}</Text>{' '}
        <Text color="magenta">[{run.trigger}]</Text>
        {run.dryRun ? <Text color="yellow"> (dry-run)</Text> : null}
      </Text>
      <Box marginLeft={2} flexDirection="column" marginY={1}>
        <Text dimColor>id : {run.id}</Text>
        <Text dimColor>
          génération : {run.productScoreGenerationId ?? '—'}
          {run.recoJobId ? ` · recoJob : ${run.recoJobId}` : ''}
        </Text>
        <Text dimColor>
          session : {run.dataLakeSession} · durée : {durationLabel(run)}
        </Text>
        <Box marginTop={1}>
          <Text>
            <Text color="green" bold>
              {run.created} créées
            </Text>{' '}
            ·{' '}
            <Text color="blue" bold>
              {run.updated} mises à jour
            </Text>{' '}
            · <Text dimColor>{run.unchanged} inchangées</Text> ·{' '}
            <Text color="yellow">{run.skipped} ignorées</Text>{' '}
            <Text dimColor>({run.exhibitorCount} exposants)</Text>
          </Text>
        </Box>
      </Box>
      <Box flexDirection="column" marginLeft={2}>
        {MENU.map((item, idx) => {
          const isFocused = idx === cursor;
          return (
            <Text
              key={item.key}
              color={isFocused ? 'cyan' : undefined}
              bold={isFocused}
            >
              {isFocused ? '▸ ' : '  '}
              {item.label}
            </Text>
          );
        })}
      </Box>
      <Text dimColor>[↑↓] · [Entrée] valider · [Esc] retour</Text>
    </Box>
  );
}

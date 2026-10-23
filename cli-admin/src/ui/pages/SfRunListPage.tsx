import { useState } from 'react';
import { Box, Text, useInput } from 'ink';

import type { DbEnvName } from '../../services/db.js';
import type { SfRunHeader } from '../../services/sfReport.js';

type Props = {
  env: DbEnvName | null;
  runs: SfRunHeader[];
  onSelect: (run: SfRunHeader) => void;
  onBack: () => void;
  onExit: () => void;
};

const PAGE = 12;

/** `2026-06-04 10:05` (UTC, tel que stocké). */
function fmtDate(iso: string): string {
  return `${iso.slice(0, 10)} ${iso.slice(11, 16)}`;
}

export function SfRunListPage({ env, runs, onSelect, onBack, onExit }: Props) {
  const [cursor, setCursor] = useState(0);

  useInput((input, key) => {
    if (input === 'q') {
      onExit();
      return;
    }
    if (key.escape) {
      onBack();
      return;
    }
    if (runs.length === 0) return;
    if (key.upArrow) setCursor((c) => Math.max(0, c - 1));
    else if (key.downArrow)
      setCursor((c) => Math.min(runs.length - 1, c + 1));
    else if (key.return) onSelect(runs[cursor]);
  });

  const envTag = (
    <Text color={env === 'PROD' ? 'red' : 'cyan'} bold>
      {env ?? '—'}
    </Text>
  );

  if (runs.length === 0) {
    return (
      <Box flexDirection="column" paddingY={1}>
        <Text bold>Audit tâches Salesforce [{envTag}] — batchs</Text>
        <Box marginY={1}>
          <Text color="yellow">
            Aucun batch ayant créé/mis à jour de tâche sur {env ?? 'cet env'}.
          </Text>
        </Box>
        <Text dimColor>
          Un batch est journalisé après chaque recalcul des scores (ou via
          `npm run task:update-sf`). [Esc] changer d'env · [q] quitter
        </Text>
      </Box>
    );
  }

  const start = Math.min(
    Math.max(0, cursor - Math.floor(PAGE / 2)),
    Math.max(0, runs.length - PAGE),
  );
  const visible = runs.slice(start, start + PAGE);

  return (
    <Box flexDirection="column" paddingY={1}>
      <Text bold>
        Audit tâches Salesforce [{envTag}] — batchs (récent en tête)
      </Text>
      <Box marginLeft={2} flexDirection="column" marginY={1}>
        {visible.map((r, idx) => {
          const realIdx = start + idx;
          const isFocused = realIdx === cursor;
          return (
            <Text key={r.id}>
              <Text color={isFocused ? 'cyan' : undefined} bold={isFocused}>
                {isFocused ? '▸ ' : '  '}
                {fmtDate(r.startedAt)}
              </Text>
              <Text dimColor> · </Text>
              <Text color="magenta">{r.trigger}</Text>
              {r.dryRun ? <Text color="yellow"> (dry-run)</Text> : null}
              <Text>
                {' '}
                <Text color="green">+{r.created}</Text>{' '}
                <Text color="blue">~{r.updated}</Text>{' '}
                <Text dimColor>
                  ={r.unchanged} -{r.skipped} · {r.exhibitorCount} exp.
                </Text>
              </Text>
            </Text>
          );
        })}
      </Box>
      <Text dimColor>
        {runs.length} batch(s) · [↑↓] sélection · [Entrée] ouvrir · [Esc]
        changer d'env · [q] quitter
      </Text>
    </Box>
  );
}

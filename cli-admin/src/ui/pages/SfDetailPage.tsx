import { useMemo, useState } from 'react';
import { Box, Text, useInput } from 'ink';

import type { DbEnvName } from '../../services/db.js';
import type {
  SfRunAction,
  SfRunHeader,
  SfRunItem,
} from '../../services/sfReport.js';

type Props = {
  env: DbEnvName | null;
  run: SfRunHeader;
  items: SfRunItem[];
  onBack: () => void;
};

const PAGE = 10;

const ACTION_FILTERS: Array<{ key: 'all' | SfRunAction; label: string }> = [
  { key: 'all', label: 'tous' },
  { key: 'created', label: 'créées' },
  { key: 'updated', label: 'maj' },
  { key: 'unchanged', label: 'inchangées' },
  { key: 'skipped', label: 'ignorées' },
];

const ACTION_COLOR: Record<SfRunAction, string> = {
  created: 'green',
  updated: 'blue',
  unchanged: 'gray',
  skipped: 'yellow',
};

function toNum(v: string | number | null): number | null {
  if (v == null) return null;
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

/** `12→8` / `=8` (création) / `8` (inchangé) / `∅`. */
function diff(before: number | null, after: number | null): string {
  if (before == null && after == null) return '∅';
  if (before == null) return `=${after}`;
  if (before === after) return String(after);
  return `${before}→${after}`;
}

function pad(s: string, w: number): string {
  return s.length >= w ? s.slice(0, w) : s + ' '.repeat(w - s.length);
}

export function SfDetailPage({ env, run, items, onBack }: Props) {
  const [actionIdx, setActionIdx] = useState(0);
  const [search, setSearch] = useState('');
  const [cursor, setCursor] = useState(0);

  const actionKey = ACTION_FILTERS[actionIdx].key;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((it) => {
      if (actionKey !== 'all' && it.action !== actionKey) return false;
      if (q && !it.companyName.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [items, actionKey, search]);

  const safeCursor = Math.min(cursor, Math.max(0, filtered.length - 1));

  useInput((input, key) => {
    if (key.escape) {
      onBack();
      return;
    }
    if (key.tab || key.rightArrow) {
      setActionIdx((i) => (i + 1) % ACTION_FILTERS.length);
      setCursor(0);
      return;
    }
    if (key.leftArrow) {
      setActionIdx((i) => (i - 1 + ACTION_FILTERS.length) % ACTION_FILTERS.length);
      setCursor(0);
      return;
    }
    if (key.upArrow) {
      setCursor((c) => Math.max(0, c - 1));
      return;
    }
    if (key.downArrow) {
      setCursor((c) => Math.min(filtered.length - 1, c + 1));
      return;
    }
    if (key.backspace || key.delete) {
      setSearch((s) => s.slice(0, -1));
      setCursor(0);
      return;
    }
    // Saisie texte (caractère imprimable simple).
    if (input && input.length === 1 && input >= ' ' && !key.ctrl && !key.meta) {
      setSearch((s) => s + input);
      setCursor(0);
    }
  });

  const start = Math.min(
    Math.max(0, safeCursor - Math.floor(PAGE / 2)),
    Math.max(0, filtered.length - PAGE),
  );
  const visible = filtered.slice(start, start + PAGE);

  return (
    <Box flexDirection="column" paddingY={1}>
      <Text bold>
        <Text color={env === 'PROD' ? 'red' : 'cyan'}>[{env ?? '—'}]</Text> Détail batch{' '}
        <Text color="cyan">
          {run.startedAt.slice(0, 10)} {run.startedAt.slice(11, 16)}
        </Text>{' '}
        <Text color="magenta">[{run.trigger}]</Text>
      </Text>

      {/* Barre de filtres */}
      <Box marginY={1}>
        <Text>Action : </Text>
        {ACTION_FILTERS.map((f, i) => (
          <Text key={f.key}>
            <Text
              color={i === actionIdx ? 'black' : undefined}
              backgroundColor={i === actionIdx ? 'cyan' : undefined}
            >
              {' '}
              {f.label}{' '}
            </Text>
            <Text> </Text>
          </Text>
        ))}
        <Text dimColor>· Recherche : </Text>
        <Text color="white">
          {search.length ? search : '∅'}
          <Text inverse> </Text>
        </Text>
      </Box>

      {/* Liste */}
      <Box flexDirection="column" marginLeft={1}>
        {filtered.length === 0 ? (
          <Text color="yellow">Aucun item pour ce filtre.</Text>
        ) : (
          visible.map((it, idx) => {
            const realIdx = start + idx;
            const isFocused = realIdx === safeCursor;
            const score = diff(it.scoreBefore, it.scoreAfter);
            const caY = diff(toNum(it.caYBefore), toNum(it.caYAfter));
            return (
              <Text key={`${it.companyName}-${realIdx}`}>
                <Text color={isFocused ? 'cyan' : undefined} bold={isFocused}>
                  {isFocused ? '▸ ' : '  '}
                  {pad(it.companyName, 30)}
                </Text>
                <Text color={ACTION_COLOR[it.action]}> {pad(it.action, 10)}</Text>
                <Text dimColor>
                  {' '}
                  S:{pad(score, 8)} CA_Y:{pad(caY, 10)}{' '}
                  {it.ownerEmail ?? '—'}
                </Text>
              </Text>
            );
          })
        )}
      </Box>

      {/* Panneau de l'item focus : diff champ par champ (ce qui a été écrit) + payload SF */}
      {filtered[safeCursor]
        ? (() => {
            const it = filtered[safeCursor];
            const fnum = (n: number | null): string => (n == null ? '∅' : String(n));
            const rows: Array<[string, number | null, number | null]> = [
              ['Score', it.scoreBefore, it.scoreAfter],
              ['Potentiel', toNum(it.potentielBefore), toNum(it.potentielAfter)],
              ['CA_Y', toNum(it.caYBefore), toNum(it.caYAfter)],
              ['CA_Y-1', toNum(it.caYMinus1Before), toNum(it.caYMinus1After)],
            ];
            return (
              <Box flexDirection="column" marginTop={1} marginLeft={1}>
                <Text>
                  <Text bold>{it.companyName}</Text>{' '}
                  <Text color={ACTION_COLOR[it.action]}>[{it.action}]</Text>
                  {it.sfTaskId ? <Text dimColor> {it.sfTaskId}</Text> : null}
                  {it.ownerEmail ? <Text dimColor> · {it.ownerEmail}</Text> : null}
                </Text>
                {it.statutBefore || it.statutAfter
                  ? (() => {
                      const sb = it.statutBefore;
                      const sa = it.statutAfter;
                      const changed = (sb ?? '') !== (sa ?? '');
                      return (
                        <Text>
                          <Text dimColor>{pad('  Statut VAS', 12)}</Text>
                          <Text color={changed ? 'yellow' : 'gray'} bold={changed}>
                            {changed
                              ? `${sb ?? '∅'} → ${sa ?? '∅'}`
                              : (sa ?? sb ?? '∅')}
                          </Text>
                          {changed ? <Text color="yellow"> ✱ modifié</Text> : null}
                        </Text>
                      );
                    })()
                  : null}
                {rows.map(([label, b, a]) => {
                  if (b == null && a == null) return null;
                  const changed = b !== a;
                  return (
                    <Text key={label}>
                      <Text dimColor>{pad('  ' + label, 12)}</Text>
                      <Text color={changed ? 'yellow' : 'gray'} bold={changed}>
                        {fnum(b)} → {fnum(a)}
                      </Text>
                      {changed ? <Text color="yellow"> ✱ modifié</Text> : null}
                    </Text>
                  );
                })}
                {it.sfPayload ? (
                  <Text>
                    <Text dimColor>{pad('  Payload SF', 12)}</Text>
                    <Text color="cyan">{JSON.stringify(it.sfPayload)}</Text>
                  </Text>
                ) : null}
                {it.reason ? (
                  <Text>
                    <Text dimColor>{pad('  Motif', 12)}</Text>
                    <Text color="yellow">{it.reason}</Text>
                  </Text>
                ) : null}
              </Box>
            );
          })()
        : null}

      <Text dimColor>
        {filtered.length}/{items.length} item(s) · [↑↓] défiler · [←→/Tab] action
        · [taper] rechercher · [⌫] effacer · [Esc] retour
      </Text>
    </Box>
  );
}

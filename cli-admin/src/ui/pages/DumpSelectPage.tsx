import { useMemo, useState } from "react";
import { Box, Text, useInput } from "ink";

import {
  DUMPS_DIR,
  dumpEnvTag,
  listDumps,
  shouldScrubCredentials,
  type DbEnvName,
  type DumpEntry,
} from "../../services/db.js";

type Props = {
  env: DbEnvName;
  onSelect: (dump: DumpEntry) => void;
  onCancel: () => void;
};

const PAGE = 12;

function humanSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  const units = ["Kio", "Mio", "Gio"];
  let v = bytes / 1024;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toFixed(1)} ${units[i]}`;
}

export function DumpSelectPage({ env, onSelect, onCancel }: Props) {
  // Liste figée au mount (le dossier ne bouge pas pendant la sélection). Confinée
  // à DUMPS_DIR, déjà triée « plus récent en premier » par listDumps().
  const dumps = useMemo(() => listDumps(), []);
  const [cursor, setCursor] = useState(0);

  useInput((_input, key) => {
    if (key.escape) {
      onCancel();
      return;
    }
    if (dumps.length === 0) return;
    if (key.upArrow) setCursor((c) => Math.max(0, c - 1));
    else if (key.downArrow) setCursor((c) => Math.min(dumps.length - 1, c + 1));
    else if (key.return) {
      onSelect(dumps[cursor]);
    }
  });

  if (dumps.length === 0) {
    return (
      <Box flexDirection="column" paddingY={1}>
        <Text bold>Restore — sélection du dump</Text>
        <Box marginY={1}>
          <Text color="yellow">Aucun fichier .dump dans {DUMPS_DIR}.</Text>
        </Box>
        <Text dimColor>Lance d'abord un `db` → dump. [Esc] annuler</Text>
      </Box>
    );
  }

  // Fenêtre glissante autour du curseur pour les longues listes.
  const start = Math.min(
    Math.max(0, cursor - Math.floor(PAGE / 2)),
    Math.max(0, dumps.length - PAGE),
  );
  const visible = dumps.slice(start, start + PAGE);

  return (
    <Box flexDirection="column" paddingY={1}>
      <Text bold>
        Restore sur{" "}
        <Text color={env === "PROD" ? "red" : "cyan"} bold>
          {env}
        </Text>{" "}
        — sélection du dump (le plus récent en tête)
      </Text>
      <Box marginLeft={2} flexDirection="column" marginY={1}>
        {visible.map((d, idx) => {
          const realIdx = start + idx;
          const isFocused = realIdx === cursor;
          const tag = dumpEnvTag(d.name);
          // Souligne un éventuel mismatch d'origine (dump PROD restauré sur STAGING, etc.).
          const mismatch = tag && tag !== env;
          return (
            <Text key={d.name}>
              <Text color={isFocused ? "cyan" : undefined} bold={isFocused}>
                {isFocused ? "▸ " : "  "}
                {d.name}
              </Text>
              <Text dimColor> {humanSize(d.size)}</Text>
              {mismatch ? <Text color="yellow"> ⚠ origine {tag}</Text> : null}
            </Text>
          );
        })}
      </Box>
      {dumps[cursor] && shouldScrubCredentials(dumps[cursor].name, env) ? (
        <Text color="yellow">
          ⚠ Dump d'une autre origine : les crédentials seront purgées après le
          restore (jetons Gaia des salons, jetons OAuth Microsoft, sessions de
          connexion). Reconnexion et ressaisie des jetons nécessaires ensuite.
        </Text>
      ) : null}
      <Text dimColor>
        {dumps.length} dump(s) · [↑↓] sélection · [Entrée] continuer · [Esc]
        annuler
      </Text>
    </Box>
  );
}

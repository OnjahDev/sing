import fs from 'node:fs';
import { getSessionGroupsConfigFile } from './data-paths';

export type GroupsConfig = {
  nomGroupeMap: Record<string, string>;
};

const EMPTY: GroupsConfig = {
  nomGroupeMap: {},
};

/**
 * Charge `groups-config.json` d'une session. Tolère l'absence du fichier
 * (retourne des maps vides + log optionnel).
 */
export function loadSessionGroupsConfig(
  sessionId: string,
  onLog?: (message: string) => void,
): GroupsConfig {
  const file = getSessionGroupsConfigFile(sessionId);
  if (!fs.existsSync(file)) {
    onLog?.(
      `groups-config.json absent pour ${sessionId} : libellés = nomenclature VAS (code_marketing_labels.csv).`,
    );
    return { ...EMPTY };
  }
  try {
    const raw = JSON.parse(
      fs.readFileSync(file, 'utf-8'),
    ) as Partial<GroupsConfig>;
    return {
      nomGroupeMap:
        raw.nomGroupeMap && typeof raw.nomGroupeMap === 'object'
          ? raw.nomGroupeMap
          : {},
    };
  } catch (err) {
    onLog?.(
      `groups-config.json illisible (${file}) : ${(err as Error).message} — fallback vide.`,
    );
    return { ...EMPTY };
  }
}

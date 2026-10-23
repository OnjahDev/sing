import fs from 'node:fs';
import path from 'node:path';
import { getSessionGroupsDir } from '../lib/data-paths';
import { GROUP_INIT_SUFFIX } from './group-description-cache';
import type { ProductGroupCsvRow } from './product-group-csv';

export type SessionGroupCacheFile = {
  groupKey?: string;
  nameFr?: string;
  nameEn?: string;
  productCodes?: string[];
  primaryProductCode?: string;
  familyShort?: string;
  sousFamille?: string;
  sousSousFamille?: string;
  sortOrder?: number;
  needsReview?: boolean | string;
  descriptionFr?: string;
  descriptionEn?: string;
  descriptionSource?: string;
  confidence?: string;
  cachedAt?: string;
};

function titleFromGroupKey(groupKey: string): string {
  return groupKey
    .split('-')
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

function cacheFileToRow(
  groupKey: string,
  parsed: SessionGroupCacheFile,
): ProductGroupCsvRow | null {
  const codes =
    parsed.productCodes && parsed.productCodes.length > 0
      ? [...parsed.productCodes].sort((a, b) => a.localeCompare(b))
      : [];
  if (codes.length === 0) {
    return null;
  }
  const nameFr = parsed.nameFr?.trim() || titleFromGroupKey(groupKey);
  const needsReview =
    typeof parsed.needsReview === 'boolean'
      ? parsed.needsReview
        ? 'true'
        : 'false'
      : parsed.needsReview?.trim() || 'false';

  return {
    groupKey,
    nameFr,
    nameEn: parsed.nameEn?.trim() ?? '',
    productCodes: codes.join(';'),
    primaryProductCode:
      parsed.primaryProductCode?.trim() || codes.find(Boolean) || '',
    familyShort: parsed.familyShort?.trim() ?? '',
    sousFamille: parsed.sousFamille?.trim() ?? '',
    sousSousFamille: parsed.sousSousFamille?.trim() ?? '',
    descriptionFr: parsed.descriptionFr?.trim() ?? '',
    descriptionEn: parsed.descriptionEn?.trim() ?? '',
    descriptionSource: parsed.descriptionSource?.trim() ?? '',
    sortOrder: String(parsed.sortOrder ?? 0),
    needsReview,
  };
}

/** Lit les caches `groups/*.json` d'une session (structure + descriptions). */
export function loadSessionGroupSeeds(sessionId: string): ProductGroupCsvRow[] {
  const groupsDir = getSessionGroupsDir(sessionId);
  if (!fs.existsSync(groupsDir)) {
    return [];
  }

  // Regroupe par clé : fichier de travail (`<key>.json`) prioritaire sur le seed
  // versionné (`<key>-init.json`), pour ne pas dupliquer les jumeaux.
  const chosenByKey = new Map<string, string>();
  for (const entry of fs.readdirSync(groupsDir, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith('.json')) {
      continue;
    }
    const isInit = entry.name.endsWith(GROUP_INIT_SUFFIX);
    const groupKey = isInit
      ? entry.name.slice(0, -GROUP_INIT_SUFFIX.length)
      : entry.name.replace(/\.json$/i, '');
    if (!groupKey) {
      continue;
    }
    const existing = chosenByKey.get(groupKey);
    // Garde le fichier de travail s'il est déjà retenu ; sinon écrase le seed.
    if (!existing || (!isInit && existing.endsWith(GROUP_INIT_SUFFIX))) {
      chosenByKey.set(groupKey, entry.name);
    }
  }

  const rows: ProductGroupCsvRow[] = [];
  for (const [groupKey, fileName] of chosenByKey) {
    const filePath = path.join(groupsDir, fileName);
    try {
      const parsed = JSON.parse(
        fs.readFileSync(filePath, 'utf-8'),
      ) as SessionGroupCacheFile;
      const row = cacheFileToRow(groupKey, parsed);
      if (row) {
        rows.push(row);
      }
    } catch {
      /* cache illisible — ignoré */
    }
  }

  return rows.sort((a, b) => {
    const orderA = Number.parseInt(a.sortOrder ?? '0', 10) || 0;
    const orderB = Number.parseInt(b.sortOrder ?? '0', 10) || 0;
    if (orderA !== orderB) return orderA - orderB;
    return (a.nameFr ?? a.groupKey ?? '').localeCompare(
      b.nameFr ?? b.groupKey ?? '',
      'fr',
    );
  });
}

/** Indique si des caches groupes existent pour la session. */
export function hasSessionGroupSeeds(sessionId: string): boolean {
  return loadSessionGroupSeeds(sessionId).length > 0;
}

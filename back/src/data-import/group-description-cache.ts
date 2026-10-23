import fs from 'node:fs';
import path from 'node:path';
import type { GroupDescriptionResult } from './group-description-llm';

/** Suffixe des seeds versionnés (fallback lecture seule). */
export const GROUP_INIT_SUFFIX = '-init.json';

/** Fichier de travail d'un groupe (régénéré au runtime, gitignoré). */
export function groupWorkingFile(groupsDir: string, groupKey: string): string {
  return path.join(groupsDir, `${groupKey}.json`);
}

/** Seed versionné d'un groupe (`<key>-init.json`). */
export function groupInitFile(groupsDir: string, groupKey: string): string {
  return path.join(groupsDir, `${groupKey}${GROUP_INIT_SUFFIX}`);
}

/** Chemin de lecture du cache : fichier de travail s'il existe, sinon seed. */
export function resolveGroupCacheReadFile(
  groupsDir: string,
  groupKey: string,
): string {
  const working = groupWorkingFile(groupsDir, groupKey);
  if (fs.existsSync(working)) {
    return working;
  }
  const init = groupInitFile(groupsDir, groupKey);
  return fs.existsSync(init) ? init : working;
}

export type CachedGroupDescription = GroupDescriptionResult & {
  /** Codes produit du seed au moment de la génération (invalidation si le seed change). */
  productCodes: string[];
  cachedAt: string;
  /** Structure seed (offline import). */
  groupKey?: string;
  nameFr?: string;
  nameEn?: string;
  primaryProductCode?: string;
  familyShort?: string;
  sousFamille?: string;
  sousSousFamille?: string;
  sortOrder?: number;
  needsReview?: boolean | string;
  descriptionSource?: string;
};

export function parseSeedProductCodes(
  productCodesCell: string | undefined,
): string[] {
  return (productCodesCell ?? '')
    .split(';')
    .map((c) => c.trim())
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b));
}

export function productCodesMatch(
  cached: string[] | undefined,
  current: string[],
): boolean {
  if (!cached || cached.length === 0) {
    return false;
  }
  const a = [...cached].sort((x, y) => x.localeCompare(y));
  if (a.length !== current.length) {
    return false;
  }
  return a.every((code, i) => code === current[i]);
}

export function readGroupDescriptionCache(
  cacheFile: string,
  currentProductCodes: string[],
): GroupDescriptionResult | null {
  if (!fs.existsSync(cacheFile)) {
    return null;
  }
  try {
    const parsed = JSON.parse(
      fs.readFileSync(cacheFile, 'utf-8'),
    ) as CachedGroupDescription;
    if (!productCodesMatch(parsed.productCodes, currentProductCodes)) {
      return null;
    }
    return {
      descriptionFr: parsed.descriptionFr,
      descriptionEn: parsed.descriptionEn,
      confidence: parsed.confidence,
    };
  } catch {
    return null;
  }
}

export function writeGroupDescriptionCache(
  cacheFile: string,
  result: GroupDescriptionResult,
  productCodes: string[],
  structure?: {
    groupKey?: string;
    nameFr?: string;
    nameEn?: string;
    primaryProductCode?: string;
    familyShort?: string;
    sousFamille?: string;
    sousSousFamille?: string;
    sortOrder?: number;
    needsReview?: string;
    descriptionSource?: string;
  },
): void {
  const payload: CachedGroupDescription = {
    ...result,
    productCodes: [...productCodes].sort((a, b) => a.localeCompare(b)),
    cachedAt: new Date().toISOString(),
    ...structure,
  };
  fs.writeFileSync(cacheFile, JSON.stringify(payload, null, 2), 'utf-8');
}

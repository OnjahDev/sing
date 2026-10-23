import fs from 'node:fs';
import path from 'node:path';
import {
  getSessionGroupsDir,
  getSessionRecommenderInputDir,
  getSessionTaxonomyFile,
} from '../../lib/data-paths';

const CODEMARKETING_FILENAME = 'prediction_codemarketing.csv';
const CATALOGUE_FILENAME = 'input_catalogue_vas.csv';

export type SessionArtifactsStatus = {
  recommender: boolean;
  taxonomy: boolean;
  groups: boolean;
};

function fileHasContent(filePath: string, minBytes = 1): boolean {
  try {
    const stat = fs.statSync(filePath);
    return stat.isFile() && stat.size > minBytes;
  } catch {
    return false;
  }
}

export function hasRecommenderArtifacts(sessionId: string): boolean {
  const dir = getSessionRecommenderInputDir(sessionId);
  return (
    fileHasContent(path.join(dir, CODEMARKETING_FILENAME), 10) &&
    fileHasContent(path.join(dir, CATALOGUE_FILENAME), 1)
  );
}

export function hasTaxonomyArtifact(sessionId: string): boolean {
  const file = getSessionTaxonomyFile(sessionId);
  if (!fileHasContent(file, 10)) {
    return false;
  }
  try {
    const raw = JSON.parse(fs.readFileSync(file, 'utf-8')) as {
      dimensions?: Record<string, unknown[]>;
    };
    const dims = raw.dimensions ?? {};
    return Object.values(dims).some(
      (terms) => Array.isArray(terms) && terms.length > 0,
    );
  } catch {
    return false;
  }
}

export function hasGroupsArtifacts(sessionId: string): boolean {
  const dir = getSessionGroupsDir(sessionId);
  if (!fs.existsSync(dir)) {
    return false;
  }
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .some((e) => e.isFile() && e.name.endsWith('.json'));
}

export function inspectSessionArtifacts(
  sessionId: string,
): SessionArtifactsStatus {
  return {
    recommender: hasRecommenderArtifacts(sessionId),
    taxonomy: hasTaxonomyArtifact(sessionId),
    groups: hasGroupsArtifacts(sessionId),
  };
}

/** Horodatage le plus récent des CSV d'entrée recommender (null si absents). */
export function getRecommenderInputMaxMtime(sessionId: string): Date | null {
  const dir = getSessionRecommenderInputDir(sessionId);
  let max: Date | null = null;
  for (const name of [CODEMARKETING_FILENAME, CATALOGUE_FILENAME]) {
    const filePath = path.join(dir, name);
    try {
      const stat = fs.statSync(filePath);
      if (!stat.isFile()) {
        continue;
      }
      if (!max || stat.mtime > max) {
        max = stat.mtime;
      }
    } catch {
      // fichier absent
    }
  }
  return max;
}

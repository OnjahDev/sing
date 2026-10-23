import fs from 'node:fs';
import path from 'node:path';
import type { TaxonomyDimension } from '@prisma/client';
import { getDataInputDir } from '../lib/data-paths';
import { taxonomyCodeFromLabel } from '../lib/taxonomy-code';
import type {
  TaxonomyArtifact,
  TaxonomyArtifactTerm,
} from '../session/provisioning/taxonomy-provisioning.service';

type LegacyTaxonomyEntry = { code: string; fr: string; en: string } | null;

type LegacyTaxonomyFile = {
  implantation: Record<string, LegacyTaxonomyEntry>;
  activityCategory: Record<string, LegacyTaxonomyEntry>;
  activityDomain: Record<string, LegacyTaxonomyEntry>;
};

const DIMENSION_MAP: Array<{
  key: keyof LegacyTaxonomyFile;
  dimension: TaxonomyDimension;
}> = [
  { key: 'implantation', dimension: 'IMPLANTATION' },
  { key: 'activityCategory', dimension: 'ACTIVITY_CATEGORY' },
  { key: 'activityDomain', dimension: 'ACTIVITY_DOMAIN' },
];

function termsFromLegacyMap(
  map: Record<string, LegacyTaxonomyEntry>,
): TaxonomyArtifactTerm[] {
  const terms: TaxonomyArtifactTerm[] = [];
  let sortOrder = 0;
  for (const [labelFr, entry] of Object.entries(map)) {
    if (!entry || labelFr === '(blank)') continue;
    terms.push({
      code: taxonomyCodeFromLabel(labelFr),
      labelFr: entry.fr || labelFr,
      labelEn: entry.en || entry.fr || labelFr,
      sortOrder: sortOrder++,
      needsReview: false,
      source: 'legacy-exhibitor-taxonomy.json',
    });
  }
  return terms;
}

/** Convertit l'ancien `data/exhibitor-taxonomy.json` en artefact session. */
export function convertLegacyTaxonomyToArtifact(
  sessionId: string,
  legacyFilePath?: string,
): TaxonomyArtifact {
  const file =
    legacyFilePath?.trim() ||
    path.resolve(getDataInputDir(), '..', 'exhibitor-taxonomy.json');
  if (!fs.existsSync(file)) {
    throw new Error(`Fichier taxonomy legacy absent : ${file}`);
  }
  const legacy = JSON.parse(
    fs.readFileSync(file, 'utf-8'),
  ) as LegacyTaxonomyFile;
  const dimensions = {} as TaxonomyArtifact['dimensions'];
  for (const { key, dimension } of DIMENSION_MAP) {
    dimensions[dimension] = termsFromLegacyMap(legacy[key] ?? {});
  }
  return {
    sessionId,
    generatedAt: new Date().toISOString(),
    dimensions,
  };
}

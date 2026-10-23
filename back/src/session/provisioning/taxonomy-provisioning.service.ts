import fs from 'node:fs';
import path from 'node:path';
import type { PrismaClient, TaxonomyDimension } from '@prisma/client';
import sql from 'mssql';
import { parseDatalakeSqlConfig } from '../../datalake-sql/datalake-sql.config';
import {
  TAXONOMY_DISTINCT_ACTIVITY_CATEGORY_SQL,
  TAXONOMY_DISTINCT_ACTIVITY_DOMAIN_SQL,
  TAXONOMY_DISTINCT_IMPLANTATION_SQL,
  type TaxonomyDistinctRow,
} from '../../datalake-sql/taxonomy-distinct-by-session.query';
import { clearSessionTaxonomyCache } from '../../lib/exhibitor-taxonomy';
import { getSessionTaxonomyFile } from '../../lib/data-paths';
import { taxonomyCodeFromLabel } from '../../lib/taxonomy-code';
import { translateTaxonomyLabelsEn } from './taxonomy-en-llm';

export type TaxonomyArtifactTerm = {
  code: string;
  labelFr: string;
  labelEn: string;
  sortOrder: number;
  needsReview: boolean;
  source?: string;
};

export type TaxonomyArtifact = {
  sessionId: string;
  generatedAt: string;
  dimensions: Record<TaxonomyDimension, TaxonomyArtifactTerm[]>;
};

export type TaxonomyProvisioningOptions = {
  mock?: boolean;
  force?: boolean;
  onLog?: (message: string) => void;
};

async function queryDistinct(
  queryText: string,
  sessionLabel: string,
): Promise<string[]> {
  const cfg = parseDatalakeSqlConfig(process.env);
  if (!cfg) {
    throw new Error(
      'Connexion Azure SQL DataLake non configurée (DATALAKE_SQL_*).',
    );
  }
  const pool = new sql.ConnectionPool(cfg);
  await pool.connect();
  try {
    const result = await pool
      .request()
      .input('session', sql.NVarChar(400), sessionLabel)
      .query<TaxonomyDistinctRow>(queryText);
    return (result.recordset ?? [])
      .map((r) => r.label_fr?.trim())
      .filter((v): v is string => Boolean(v));
  } finally {
    await pool.close();
  }
}

function buildTerms(
  labels: string[],
  enByLabel: Map<string, { labelEn: string; needsReview: boolean }>,
): TaxonomyArtifactTerm[] {
  return labels.map((labelFr, index) => {
    const en = enByLabel.get(labelFr);
    return {
      code: taxonomyCodeFromLabel(labelFr),
      labelFr,
      labelEn: en?.labelEn ?? labelFr,
      sortOrder: index,
      needsReview: en?.needsReview ?? false,
      source: 'datalake',
    };
  });
}

export async function generateTaxonomyArtifact(
  sessionId: string,
  dataLakeSessionLabel: string,
  options?: TaxonomyProvisioningOptions,
): Promise<TaxonomyArtifact> {
  const log = options?.onLog ?? (() => {});
  const [implantation, activityCategory, activityDomain] = await Promise.all([
    queryDistinct(TAXONOMY_DISTINCT_IMPLANTATION_SQL, dataLakeSessionLabel),
    queryDistinct(
      TAXONOMY_DISTINCT_ACTIVITY_CATEGORY_SQL,
      dataLakeSessionLabel,
    ),
    queryDistinct(TAXONOMY_DISTINCT_ACTIVITY_DOMAIN_SQL, dataLakeSessionLabel),
  ]);

  log(
    `Taxonomie datalake (${dataLakeSessionLabel}) : ` +
      `${implantation.length} implantation, ${activityCategory.length} catégorie, ${activityDomain.length} domaine`,
  );

  const allLabels = [...implantation, ...activityCategory, ...activityDomain];
  const enByLabel = await translateTaxonomyLabelsEn(allLabels, {
    mock: options?.mock,
    force: options?.force,
    sessionId,
    onLog: log,
  });

  return {
    sessionId,
    generatedAt: new Date().toISOString(),
    dimensions: {
      IMPLANTATION: buildTerms(implantation, enByLabel),
      ACTIVITY_CATEGORY: buildTerms(activityCategory, enByLabel),
      ACTIVITY_DOMAIN: buildTerms(activityDomain, enByLabel),
    },
  };
}

export async function upsertTaxonomyArtifact(
  prisma: PrismaClient,
  artifact: TaxonomyArtifact,
): Promise<number> {
  let count = 0;
  for (const [dimension, terms] of Object.entries(artifact.dimensions) as Array<
    [TaxonomyDimension, TaxonomyArtifactTerm[]]
  >) {
    for (const term of terms) {
      await prisma.taxonomyTerm.upsert({
        where: {
          sessionId_dimension_code: {
            sessionId: artifact.sessionId,
            dimension,
            code: term.code,
          },
        },
        create: {
          sessionId: artifact.sessionId,
          dimension,
          code: term.code,
          labelFr: term.labelFr,
          labelEn: term.labelEn,
          sortOrder: term.sortOrder,
          isActive: true,
          source: term.source ?? 'datalake',
          needsReview: term.needsReview,
        },
        update: {
          labelFr: term.labelFr,
          labelEn: term.labelEn,
          sortOrder: term.sortOrder,
          isActive: true,
          source: term.source ?? 'datalake',
          needsReview: term.needsReview,
        },
      });
      count += 1;
    }
  }
  clearSessionTaxonomyCache(artifact.sessionId);
  return count;
}

export function writeTaxonomyArtifactFile(artifact: TaxonomyArtifact): string {
  const file = getSessionTaxonomyFile(artifact.sessionId);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(artifact, null, 2), 'utf-8');
  return file;
}

export async function provisionTaxonomyForSession(
  prisma: PrismaClient,
  sessionId: string,
  dataLakeSessionLabel: string,
  options?: TaxonomyProvisioningOptions,
): Promise<{ artifactPath: string; termCount: number }> {
  const artifact = await generateTaxonomyArtifact(
    sessionId,
    dataLakeSessionLabel,
    options,
  );
  const termCount = await upsertTaxonomyArtifact(prisma, artifact);
  const artifactPath = writeTaxonomyArtifactFile(artifact);
  options?.onLog?.(
    `Taxonomie : ${termCount} terme(s) upsert(s) + artefact ${artifactPath}`,
  );
  return { artifactPath, termCount };
}

export function loadTaxonomyArtifactFromFile(
  filePath: string,
): TaxonomyArtifact {
  const raw = JSON.parse(
    fs.readFileSync(filePath, 'utf-8'),
  ) as TaxonomyArtifact;
  if (!raw.sessionId || !raw.dimensions) {
    throw new Error(`Artefact taxonomy invalide : ${filePath}`);
  }
  return raw;
}

export async function seedTaxonomyFromArtifactFile(
  prisma: PrismaClient,
  filePath: string,
): Promise<number> {
  const artifact = loadTaxonomyArtifactFromFile(filePath);
  return upsertTaxonomyArtifact(prisma, artifact);
}

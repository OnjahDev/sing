import fs from 'node:fs';
import type { PrismaClient } from '@prisma/client';
import sql from 'mssql';
import {
  buildProductGroupSeedFromDatalakeWithCatalog,
  type CatalogueGroupRow,
} from '../../data-import/build-product-group-seed-from-datalake';
import {
  seedToCsvRow,
  type ProductGroupCsvRow,
} from '../../data-import/product-group-csv';
import type { CatalogProductForScripts } from '../../data-import/catalog-product-lookup';
import { parseDatalakeSqlConfig } from '../../datalake-sql/datalake-sql.config';
import { CATALOGUE_GROUPS_BY_SESSION_SQL } from '../../datalake-sql/catalogue-groups-by-session.query';
import { getSessionGroupsDir } from '../../lib/data-paths';
import { loadCodeMarketingLabels } from '../../lib/code-marketing-labels';
import { loadSessionGroupsConfig } from '../../lib/groups-config';
import { importProductGroupsFromCsv } from '../../data-import/product-groups-import';

export type EnrichProductGroupRowsFn = (
  prisma: PrismaClient,
  rows: ProductGroupCsvRow[],
  options?: {
    mock?: boolean;
    force?: boolean;
    groupsDir?: string;
    sessionId?: string;
    onLog?: (message: string) => void;
    catalogByCode?: Map<string, CatalogProductForScripts>;
    onProgress?: (done: number, total: number) => void | Promise<void>;
  },
) => Promise<{ rows: ProductGroupCsvRow[] }>;

export type GroupProvisioningOptions = {
  mock?: boolean;
  force?: boolean;
  dryRun?: boolean;
  importToDb?: boolean;
  enrichRows?: EnrichProductGroupRowsFn;
  onLog?: (message: string) => void;
  /** Progression de l'enrichissement des groupes (done/total), pour la barre setup. */
  onProgress?: (done: number, total: number) => void | Promise<void>;
};

async function queryCatalogueRows(
  dataLakeSessionLabel: string,
): Promise<CatalogueGroupRow[]> {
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
      .input('session', sql.NVarChar(400), dataLakeSessionLabel)
      .query<CatalogueGroupRow>(CATALOGUE_GROUPS_BY_SESSION_SQL);
    return result.recordset ?? [];
  } finally {
    await pool.close();
  }
}

export async function provisionGroupsForSession(
  prisma: PrismaClient,
  sessionId: string,
  dataLakeSessionLabel: string,
  options?: GroupProvisioningOptions,
): Promise<{ seedCount: number; imported: number; groupsDir: string }> {
  const log = options?.onLog ?? (() => {});
  const groupsDir = getSessionGroupsDir(sessionId);
  fs.mkdirSync(groupsDir, { recursive: true });

  const { nomGroupeMap } = loadSessionGroupsConfig(sessionId, log);
  const labels = loadCodeMarketingLabels(undefined, log);
  const catalogueRows = await queryCatalogueRows(dataLakeSessionLabel);
  log(
    `Catalogue datalake (${dataLakeSessionLabel}) : ${catalogueRows.length} ligne(s) produit`,
  );

  const built = await buildProductGroupSeedFromDatalakeWithCatalog(
    prisma,
    catalogueRows,
    nomGroupeMap,
    sessionId,
    labels,
  );
  log(
    `Groupes : ${built.seeds.length} seed(s) depuis datalake ` +
      `(catalogue ${built.catalogSource} : ${built.catalogSize} produit(s))`,
  );

  let rows = built.seeds.map((s) => seedToCsvRow(s));
  if (options?.enrichRows) {
    const enriched = await options.enrichRows(prisma, rows, {
      mock: options?.mock,
      force: options?.force,
      groupsDir,
      sessionId,
      onLog: log,
      catalogByCode: built.productByCode,
      onProgress: options?.onProgress,
    });
    rows = enriched.rows;
  } else {
    log('Enrichissement LLM ignoré (enrichRows non fourni).');
  }

  let imported = 0;
  if (options?.importToDb) {
    imported = await importProductGroupsFromCsv(prisma, {
      dryRun: options?.dryRun,
      acceptAll: true,
      rows,
      sessionId,
    });
  }

  log(
    `Groupes provisionnés : ${rows.length} ligne(s), caches dans ${groupsDir}` +
      (options?.importToDb ? `, ${imported} importé(s) en base` : ''),
  );

  return { seedCount: built.seeds.length, imported, groupsDir };
}

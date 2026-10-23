import path from 'node:path';
import type { PrismaClient } from '@prisma/client';
import { defaultSessionIdFromEnv } from '../../src/lib/current-datalake-session';
import { getSessionGroupsDir } from '../../src/lib/data-paths';
import { enrichProductGroupRows } from './enrich-product-group-rows';
import { importProductGroupsFromCsv } from './product-groups-import';
import { buildProductGroupSeed } from './product-group-seed';
import { seedToCsvRow, type ProductGroupCsvRow } from './product-group-csv';

export type SyncProductGroupsResult = {
  imported: number;
  seedCount: number;
  recommendationsPath: string;
};

export type SyncProductGroupsOptions = {
  recommendationsPath: string;
  sessionId?: string;
  dryRun?: boolean;
  acceptAll?: boolean;
  mock?: boolean;
  force?: boolean;
  onLog?: (message: string) => void;
};

export async function syncProductGroupsFromRecommendations(
  prisma: PrismaClient,
  options: SyncProductGroupsOptions,
): Promise<SyncProductGroupsResult> {
  const sessionId = options.sessionId?.trim() || defaultSessionIdFromEnv();
  const groupsDir = getSessionGroupsDir(sessionId);
  const log = options.onLog ?? ((msg: string) => console.log(msg));
  const recommendationsPath = options.recommendationsPath.trim();

  const built = await buildProductGroupSeed(prisma, recommendationsPath);
  log(
    `Groupes : ${built.seeds.length} groupe(s) extraits depuis ${path.basename(recommendationsPath)} ` +
      `(catalogue ${built.catalogSize} produit(s), source ${built.catalogSource})`,
  );

  const seedRows: ProductGroupCsvRow[] = built.seeds.map((s) =>
    seedToCsvRow(s),
  );
  const enriched = await enrichProductGroupRows(prisma, seedRows, {
    mock: options.mock,
    force: options.force,
    groupsDir,
    onLog: log,
  });

  const imported = await importProductGroupsFromCsv(prisma, {
    dryRun: options.dryRun,
    acceptAll: options.acceptAll ?? true,
    rows: enriched.rows,
    sessionId,
  });

  return {
    imported,
    seedCount: built.seeds.length,
    recommendationsPath,
  };
}

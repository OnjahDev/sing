import type { PrismaClient } from '@prisma/client';
import { defaultSessionIdFromEnv } from '../../src/lib/current-datalake-session';
import {
  hasSessionGroupSeeds,
  loadSessionGroupSeeds,
} from '../../src/data-import/load-session-group-seeds';
import { importProductGroupsFromCsv } from './product-groups-import';

export type ImportSessionGroupsOptions = {
  sessionId?: string;
  dryRun?: boolean;
  acceptAll?: boolean;
  onLog?: (message: string) => void;
};

export type ImportSessionGroupsResult = {
  imported: number;
  seedCount: number;
  source: 'session-cache' | 'none';
};

/** Importe les groupes depuis les caches session (`groups/*.json`). */
export async function importProductGroupsFromSessionCache(
  prisma: PrismaClient,
  options?: ImportSessionGroupsOptions,
): Promise<ImportSessionGroupsResult> {
  const sessionId = options?.sessionId?.trim() || defaultSessionIdFromEnv();
  const log = options?.onLog ?? ((msg: string) => console.log(msg));

  if (!hasSessionGroupSeeds(sessionId)) {
    log(`Aucun cache groupes pour ${sessionId}`);
    return { imported: 0, seedCount: 0, source: 'none' };
  }

  const rows = loadSessionGroupSeeds(sessionId);
  log(`Groupes : ${rows.length} cache(s) lus pour ${sessionId}`);

  const imported = await importProductGroupsFromCsv(prisma, {
    dryRun: options?.dryRun,
    acceptAll: options?.acceptAll ?? true,
    rows,
    sessionId,
  });

  return { imported, seedCount: rows.length, source: 'session-cache' };
}

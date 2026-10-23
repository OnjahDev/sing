import fs from 'node:fs';
import path from 'node:path';
import type { PrismaClient } from '@prisma/client';
import { getSessionGroupsDir } from '../../src/lib/data-paths';
import { defaultSessionIdFromEnv } from '../../src/lib/current-datalake-session';
import { MistralConfigService } from '../../src/mistral/mistral.config';
import { loadCatalogProductMap } from './catalog-product-lookup';
import type { CatalogProductForScripts } from './catalog-product-lookup';
import {
  parseSeedProductCodes,
  readGroupDescriptionCache,
  writeGroupDescriptionCache,
} from './group-description-cache';
import {
  generateGroupDescription,
  type GroupDescriptionResult,
  type GroupVariantInput,
} from './group-description-llm';
import type { ProductGroupCsvRow } from './product-group-csv';

export type EnrichProductGroupRowsOptions = {
  mock?: boolean;
  force?: boolean;
  groupsDir?: string;
  sessionId?: string;
  onLog?: (message: string) => void;
  catalogByCode?: Map<string, CatalogProductForScripts>;
};

export type EnrichProductGroupRowsResult = {
  rows: ProductGroupCsvRow[];
  stats: {
    skippedExisting: number;
    fromCache: number;
    cacheStale: number;
    llmOk: number;
    failed: number;
  };
};

function cachePath(groupKey: string, groupsDir: string): string {
  fs.mkdirSync(groupsDir, { recursive: true });
  return path.join(groupsDir, `${groupKey}.json`);
}

export async function enrichProductGroupRows(
  prisma: PrismaClient,
  rows: ProductGroupCsvRow[],
  options?: EnrichProductGroupRowsOptions,
): Promise<EnrichProductGroupRowsResult> {
  const mock = options?.mock ?? process.env.LLM_MODE === 'MOCK';
  const force = options?.force ?? false;
  const log = options?.onLog ?? (() => {});
  const groupsDir =
    options?.groupsDir ?? getSessionGroupsDir(defaultSessionIdFromEnv());

  const validRows = rows.filter((r) => r.groupKey?.trim());
  const byCode =
    options?.catalogByCode ??
    (
      await loadCatalogProductMap(prisma, options?.sessionId, {
        allowEmpty: true,
      })
    ).map;

  const stats = {
    skippedExisting: 0,
    fromCache: 0,
    cacheStale: 0,
    llmOk: 0,
    failed: 0,
  };

  const toProcess: { row: ProductGroupCsvRow; groupKey: string }[] = [];
  for (const row of validRows) {
    const groupKey = row.groupKey.trim();
    const hasDesc =
      Boolean(row.descriptionFr?.trim()) &&
      Boolean(row.descriptionEn?.trim()) &&
      !force;
    if (hasDesc) {
      stats.skippedExisting += 1;
      continue;
    }
    toProcess.push({ row, groupKey });
  }

  if (!mock && toProcess.length > 0) {
    const mistral = new MistralConfigService();
    log(
      `Mistral : model=${mistral.model}, clé API=${mistral.hasApiKey() ? 'présente' : 'absente (fallback produit)'}`,
    );
  }

  for (const { row, groupKey } of toProcess) {
    const cacheFile = cachePath(groupKey, groupsDir);
    let result: GroupDescriptionResult | null = null;
    const codes = parseSeedProductCodes(row.productCodes);

    if (!force) {
      const cached = readGroupDescriptionCache(cacheFile, codes);
      if (cached) {
        result = cached;
        stats.fromCache += 1;
      } else if (fs.existsSync(cacheFile)) {
        stats.cacheStale += 1;
      }
    }

    if (!result) {
      const variants: GroupVariantInput[] = codes.map((code) => {
        const p = byCode.get(code);
        return {
          code,
          nameFr: p?.nameFr ?? code,
          nameEn: p?.nameEn ?? code,
          descriptionFr: p?.descriptionFr ?? null,
          descriptionEn: p?.descriptionEn ?? null,
        };
      });

      try {
        result = await generateGroupDescription({
          groupNameFr: row.nameFr?.trim() ?? groupKey,
          variants,
          mock,
          onLog: (msg) => log(`${groupKey}: ${msg}`),
        });
        writeGroupDescriptionCache(cacheFile, result, codes, {
          groupKey,
          nameFr: row.nameFr?.trim(),
          nameEn: row.nameEn?.trim(),
          primaryProductCode: row.primaryProductCode?.trim(),
          familyShort: row.familyShort?.trim(),
          sousFamille: row.sousFamille?.trim(),
          sousSousFamille: row.sousSousFamille?.trim(),
          sortOrder: Number.parseInt(row.sortOrder ?? '0', 10) || 0,
          needsReview: row.needsReview,
          descriptionSource: mock ? 'PRODUCT_FALLBACK' : 'LLM',
        });
        stats.llmOk += 1;
      } catch (err) {
        stats.failed += 1;
        throw err;
      }
    }

    row.descriptionFr = result.descriptionFr;
    row.descriptionEn = result.descriptionEn;
    row.descriptionSource = mock ? 'PRODUCT_FALLBACK' : 'LLM';
    const needsReview =
      result.confidence === 'low' ||
      result.descriptionFr.length < 40 ||
      result.descriptionEn.length < 40;
    row.needsReview = needsReview ? 'true' : (row.needsReview ?? 'false');
  }

  return { rows: validRows, stats };
}

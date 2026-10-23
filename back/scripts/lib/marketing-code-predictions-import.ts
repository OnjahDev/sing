import path from 'node:path';
import fs from 'node:fs';
import { parse } from 'csv-parse/sync';
import type { z } from 'zod';
import type { PrismaClient } from '@prisma/client';
import { getDataInputDir } from '../../src/lib/data-paths';
import type { ImportReport } from '../../src/lib/import-report';
import {
  marketingCodePredictionCsvRowSchema,
  type MarketingCodePredictionCsvRow,
} from '../csv/marketing-code-prediction-row.schema';

const FILE_LABEL = 'prediction_codemarketing.csv';

function readCsvCommaRecords(filePath: string): Record<string, string>[] {
  const content = fs.readFileSync(filePath, 'utf-8');
  return parse(content, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
    relax_column_count: true,
  });
}

export function defaultMarketingCodePredictionsCsvPath(
  inputDir: string,
): string {
  return path.join(inputDir, 'prediction_codemarketing.csv');
}

function validateRows<T>(
  rows: Record<string, string>[],
  schema: z.ZodType<T>,
  fileLabel: string,
  report: ImportReport,
): T[] {
  const valid: T[] = [];
  rows.forEach((raw, index) => {
    const result = schema.safeParse(raw);
    if (result.success) {
      valid.push(result.data);
    } else {
      report.recordError({
        file: fileLabel,
        row: index + 2,
        reason: result.error.issues
          .map((i) => `${i.path.join('.') || '<root>'}: ${i.message}`)
          .join('; '),
        data: raw,
      });
    }
  });
  return valid;
}

function dedupeByProductName(
  rows: MarketingCodePredictionCsvRow[],
): MarketingCodePredictionCsvRow[] {
  const byName = new Map<string, MarketingCodePredictionCsvRow>();
  for (const row of rows) {
    byName.set(row.nom_produit, row);
  }
  return [...byName.values()];
}

export async function importMarketingCodePredictionsFromCsv(
  prisma: PrismaClient,
  dryRun: boolean,
  report: ImportReport,
): Promise<void> {
  // Fichier global (non scopé par session), identique à celui que lit le moteur
  // reco Python par défaut (`vas_recommender.config.codemarketing_csv`) — les deux
  // services partagent le même `data/input` à la racine du monorepo. Historiquement
  // ce script pointait vers un chemin par session (`getSessionRecommenderInputDir`)
  // qui n'a jamais été peuplé, ce qui a laissé `marketing_code_predictions` figée
  // sur un import manuel unique et déconnecté du CSV réellement utilisé par Python.
  const filePath = defaultMarketingCodePredictionsCsvPath(getDataInputDir());
  if (!fs.existsSync(filePath)) {
    console.warn(`⚠ ${FILE_LABEL} absent (${filePath}), import ignoré`);
    return;
  }

  const rawRows = readCsvCommaRecords(filePath);
  const valid = validateRows(
    rawRows,
    marketingCodePredictionCsvRowSchema,
    FILE_LABEL,
    report,
  );
  const rows = dedupeByProductName(valid);

  if (dryRun) {
    console.log(
      `[dry-run] ${FILE_LABEL} : ${rows.length} lignes valides (upsert marketing_code_predictions)`,
    );
    rows.forEach(() => report.recordOk(FILE_LABEL));
    return;
  }

  for (const row of rows) {
    await prisma.marketingCodePrediction.upsert({
      where: { productName: row.nom_produit },
      create: {
        productName: row.nom_produit,
        marketingCode: row.code_marketing,
        method: row.methode || null,
        vote: row.vote || null,
      },
      update: {
        marketingCode: row.code_marketing,
        method: row.methode || null,
        vote: row.vote || null,
      },
    });
    report.recordOk(FILE_LABEL);
  }

  console.log(
    `✅ ${FILE_LABEL} : ${rows.length} prédictions code marketing importées`,
  );
}

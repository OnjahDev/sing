import { readFileSync } from 'node:fs';
import path from 'node:path';
import { parse } from 'csv-parse/sync';
import { Prisma, PrismaClient } from '@prisma/client';
import { getDataAnalysesDir } from '../../src/lib/data-paths';
import { defaultSessionIdFromEnv } from '../../src/lib/current-datalake-session';

export const DEFAULT_VAS_PRODUCT_CSV =
  'silmo-paris-2026-vas-budget-tier-segment-produit.csv';
export const DEFAULT_VAS_FIDELITY_CSV =
  'silmo-paris-2026-vas-budget-tier-fidelite-aggregats.csv';

export function defaultVasAnalysisSession(): string {
  return defaultSessionIdFromEnv();
}

export function defaultVasAnalysisCsvPaths(): {
  productCsvPath: string;
  fidelityCsvPath: string;
} {
  const dir = getDataAnalysesDir();
  return {
    productCsvPath: path.join(dir, DEFAULT_VAS_PRODUCT_CSV),
    fidelityCsvPath: path.join(dir, DEFAULT_VAS_FIDELITY_CSV),
  };
}

function readCsvRows(filePath: string): Record<string, string>[] {
  const content = readFileSync(filePath, 'utf-8');
  return parse(content, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
    relax_column_count: true,
  });
}

function dec(value: string, field: string): Prisma.Decimal {
  const n = Number(value);
  if (Number.isNaN(n)) {
    throw new Error(`Valeur numérique invalide pour ${field}: ${value}`);
  }
  return new Prisma.Decimal(n.toFixed(4));
}

function int(value: string, field: string): number {
  const n = parseInt(value, 10);
  if (Number.isNaN(n)) {
    throw new Error(`Entier invalide pour ${field}: ${value}`);
  }
  return n;
}

export type VasAnalysisCsvPaths = {
  productCsvPath: string;
  fidelityCsvPath: string;
};

/**
 * Lit les CSV et charge les tables `VasBudgetTierProductRollup` / `VasBudgetTierFidelityStat`
 * (remplace les lignes pour `sessionId`).
 */
export async function importVasAnalysisFromCsv(
  prisma: PrismaClient,
  options: {
    dryRun: boolean;
    sessionId: string;
    paths: VasAnalysisCsvPaths;
  },
): Promise<void> {
  const { dryRun, sessionId, paths } = options;
  const productRows = readCsvRows(paths.productCsvPath);
  const fidelityRows = readCsvRows(paths.fidelityCsvPath);

  const productData = productRows.map((r) => {
    const catalogId = (
      r['catalog_product_id'] ??
      r['catalogProductId'] ??
      ''
    ).trim();
    return {
      sessionId,
      budgetTier: r['budget_tier'] ?? '',
      fidelityLabel: r['Fidélité'] ?? '',
      marketingCode: r['Code marketing'] ?? '',
      productName: r['Nom du produit'] ?? '',
      catalogProductId: catalogId.length > 0 ? catalogId : null,
      buyerExhibitorCount: int(
        r['nb_exposants_acheteurs'] ?? '',
        'nb_exposants_acheteurs',
      ),
      vasRevenueHt: dec(
        r['ca_vas_total_segment_produit'] ?? '',
        'ca_vas_total_segment_produit',
      ),
    };
  });

  const fidelityData = fidelityRows.map((r) => ({
    sessionId,
    budgetTier: r['budget_tier'] ?? '',
    fidelityLabel: r['Fidélité'] ?? '',
    exhibitorCount: int(r['nb_exposants'] ?? '', 'nb_exposants'),
    avgTotalRevenue: dec(r['ca_total_moyen'] ?? '', 'ca_total_moyen'),
    avgNonVasRevenue: dec(r['ca_non_vas_moyen'] ?? '', 'ca_non_vas_moyen'),
    avgVasRevenue: dec(r['ca_vas_moyen'] ?? '', 'ca_vas_moyen'),
  }));

  if (dryRun) {
    console.log(
      `[dry-run] analyses VAS (${sessionId}) : ${productData.length} rollups produit, ${fidelityData.length} stats fidélité.`,
    );
    return;
  }

  await prisma.$transaction(async (tx) => {
    await tx.vasBudgetTierProductRollup.deleteMany({
      where: { sessionId },
    });
    await tx.vasBudgetTierFidelityStat.deleteMany({
      where: { sessionId },
    });
    await tx.vasBudgetTierProductRollup.createMany({ data: productData });
    await tx.vasBudgetTierFidelityStat.createMany({ data: fidelityData });
  });
  console.log(
    `OK : analyses VAS importées (${sessionId} : ${productData.length} rollups produit, ${fidelityData.length} stats fidélité).`,
  );
}

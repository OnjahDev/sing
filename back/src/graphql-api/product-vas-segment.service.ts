import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  mapAzureFidelityToGraphql,
  mapSqlBudgetLabel,
  type BudgetTierGraphql,
  type ExhibitorFidelityGraphql,
} from './azure-mapping';

function formatMoney(value: unknown): string {
  if (value === null || value === undefined) {
    return '0.00';
  }
  const n = Number(value);
  if (Number.isNaN(n)) {
    return '0.00';
  }
  return n.toFixed(2);
}

type SegmentRollupRow = {
  budgetTier: string;
  fidelityLabel: string;
  vasRevenueHt: unknown;
  rankInSegment: bigint | number | null;
};

export type ProductAudienceSegmentPayload = {
  budgetTier: BudgetTierGraphql;
  fidelity: ExhibitorFidelityGraphql;
  segmentRevenueHt: string;
  rankInSegment: number;
};

@Injectable()
export class ProductVasSegmentService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Segments VAS pour un produit (rollup import Postgres), avec rang CA VAS
   * dans chaque couple (budgetTier, fidelityLabel) pour la session.
   *
   * Le catalogue Prisma alimente `nameFr` depuis le CSV « Libellé en Français »,
   * alors que le rollup porte le « Nom du produit » lake : l’égalité stricte
   * seule échoue souvent. On applique TRIM, un libellé EN de secours, puis un
   * repli sur le seul code marketing (aligné sur l’ancien filtre lake OR).
   *
   * Si l’import CSV expose `catalog_product_id` (via `dim_article`), on matche
   * d’abord sur `Product.id`.
   */
  async getProductAudienceSegments(
    sessionScope: string,
    catalogProductId: string,
    productCode: string,
    productNameFr: string,
    productNameEn: string,
  ): Promise<ProductAudienceSegmentPayload[]> {
    const code = productCode.trim();
    const nFr = productNameFr.trim();
    const nEn = productNameEn.trim();
    const pid = catalogProductId.trim();

    let rows =
      pid.length > 0
        ? await this.fetchSegmentRowsByCatalogProductId(sessionScope, pid)
        : [];
    if (rows.length > 0) {
      return rows.map((r) => this.mapRollupRow(r));
    }

    rows = await this.fetchSegmentRows(sessionScope, code, nFr, nEn, false);
    if (rows.length === 0 && code.length > 0) {
      rows = await this.fetchSegmentRows(sessionScope, code, nFr, nEn, true);
    }
    if (rows.length === 0 && (nFr.length > 0 || nEn.length > 0)) {
      rows = await this.fetchSegmentRowsByNormalizedCatalogName(
        sessionScope,
        nFr,
        nEn,
      );
    }

    return rows.map((r) => this.mapRollupRow(r));
  }

  private mapRollupRow(r: SegmentRollupRow): ProductAudienceSegmentPayload {
    const rank = r.rankInSegment;
    const rankNum =
      rank == null ? 0 : typeof rank === 'bigint' ? Number(rank) : Number(rank);
    return {
      budgetTier: mapSqlBudgetLabel(r.budgetTier),
      fidelity: mapAzureFidelityToGraphql(r.fidelityLabel),
      segmentRevenueHt: formatMoney(r.vasRevenueHt),
      rankInSegment: rankNum,
    };
  }

  private async fetchSegmentRowsByCatalogProductId(
    sessionScope: string,
    productId: string,
  ): Promise<SegmentRollupRow[]> {
    return this.prisma.$queryRaw<SegmentRollupRow[]>(Prisma.sql`
      WITH ranked AS (
        SELECT
          "budgetTier",
          "fidelityLabel",
          "marketingCode",
          "productName",
          "vasRevenueHt",
          RANK() OVER (
            PARTITION BY session_id, "budgetTier", "fidelityLabel"
            ORDER BY "vasRevenueHt" DESC
          ) AS "rankInSegment"
        FROM "expo_vas_budget_tier_product_rollup"
        WHERE session_id = ${sessionScope}
          AND "catalogProductId" = ${productId}
      )
      SELECT "budgetTier", "fidelityLabel", "vasRevenueHt", "rankInSegment"
      FROM ranked
      ORDER BY "budgetTier", "fidelityLabel", "rankInSegment"
    `);
  }

  private async fetchSegmentRows(
    sessionScope: string,
    code: string,
    nFr: string,
    nEn: string,
    codeOnly: boolean,
  ): Promise<SegmentRollupRow[]> {
    if (codeOnly) {
      return this.prisma.$queryRaw<SegmentRollupRow[]>(Prisma.sql`
        WITH ranked AS (
          SELECT
            "budgetTier",
            "fidelityLabel",
            "marketingCode",
            "productName",
            "vasRevenueHt",
            RANK() OVER (
              PARTITION BY session_id, "budgetTier", "fidelityLabel"
              ORDER BY "vasRevenueHt" DESC
            ) AS "rankInSegment"
          FROM "expo_vas_budget_tier_product_rollup"
          WHERE session_id = ${sessionScope}
        )
        SELECT "budgetTier", "fidelityLabel", "vasRevenueHt", "rankInSegment"
        FROM ranked
        WHERE TRIM("marketingCode") = ${code}
        ORDER BY "budgetTier", "fidelityLabel", "rankInSegment"
      `);
    }

    if (code.length === 0) {
      if (nFr.length === 0 && nEn.length === 0) {
        return [];
      }
      return this.prisma.$queryRaw<SegmentRollupRow[]>(Prisma.sql`
        WITH ranked AS (
          SELECT
            "budgetTier",
            "fidelityLabel",
            "marketingCode",
            "productName",
            "vasRevenueHt",
            RANK() OVER (
              PARTITION BY session_id, "budgetTier", "fidelityLabel"
              ORDER BY "vasRevenueHt" DESC
            ) AS "rankInSegment"
          FROM "expo_vas_budget_tier_product_rollup"
          WHERE session_id = ${sessionScope}
        )
        SELECT "budgetTier", "fidelityLabel", "vasRevenueHt", "rankInSegment"
        FROM ranked
        WHERE
          (${nFr.length} > 0 AND TRIM("productName") = ${nFr})
          OR (${nEn.length} > 0 AND TRIM("productName") = ${nEn})
        ORDER BY "budgetTier", "fidelityLabel", "rankInSegment"
      `);
    }

    return this.prisma.$queryRaw<SegmentRollupRow[]>(Prisma.sql`
      WITH ranked AS (
        SELECT
          "budgetTier",
          "fidelityLabel",
          "marketingCode",
          "productName",
          "vasRevenueHt",
          RANK() OVER (
            PARTITION BY session_id, "budgetTier", "fidelityLabel"
            ORDER BY "vasRevenueHt" DESC
          ) AS "rankInSegment"
        FROM "expo_vas_budget_tier_product_rollup"
        WHERE session_id = ${sessionScope}
      )
      SELECT "budgetTier", "fidelityLabel", "vasRevenueHt", "rankInSegment"
      FROM ranked
      WHERE TRIM("marketingCode") = ${code}
        AND (
          (${nFr.length} > 0 AND TRIM("productName") = ${nFr})
          OR (${nEn.length} > 0 AND TRIM("productName") = ${nEn})
        )
      ORDER BY "budgetTier", "fidelityLabel", "rankInSegment"
    `);
  }

  /**
   * Le CSV catalogue utilise des codes type `PUBSIGNAL_*` alors que le rollup
   * lake porte le « Code marketing » (ex. `BSGKK01`). Quand code + repli code
   * ne matchent pas, on rapproche le libellé catalogue (signalétique « au-dessus
   * du stand ») du « Nom du produit » court du lake.
   */
  private async fetchSegmentRowsByNormalizedCatalogName(
    sessionScope: string,
    nFr: string,
    nEn: string,
  ): Promise<SegmentRollupRow[]> {
    if (nFr.length === 0 && nEn.length === 0) {
      return [];
    }
    return this.prisma.$queryRaw<SegmentRollupRow[]>(Prisma.sql`
      WITH ranked AS (
        SELECT
          "budgetTier",
          "fidelityLabel",
          "marketingCode",
          "productName",
          "vasRevenueHt",
          RANK() OVER (
            PARTITION BY session_id, "budgetTier", "fidelityLabel"
            ORDER BY "vasRevenueHt" DESC
          ) AS "rankInSegment"
        FROM "expo_vas_budget_tier_product_rollup"
        WHERE session_id = ${sessionScope}
      )
      SELECT "budgetTier", "fidelityLabel", "vasRevenueHt", "rankInSegment"
      FROM ranked
      WHERE
        (${nFr.length} > 0
          AND LOWER(
            TRIM(
              REGEXP_REPLACE(
                TRIM(${nFr}),
                '(?i)\\s+au\\s+dessus\\s+du\\s+stand\\s+',
                ' ',
                'g'
              )
            )
          ) = LOWER(TRIM("productName")))
        OR (${nEn.length} > 0
          AND LOWER(
            TRIM(
              REGEXP_REPLACE(
                TRIM(${nEn}),
                '(?i)\\s+above\\s+the\\s+stand\\s+',
                ' ',
                'g'
              )
            )
          ) = LOWER(TRIM("productName")))
      ORDER BY "budgetTier", "fidelityLabel", "rankInSegment"
    `);
  }
}

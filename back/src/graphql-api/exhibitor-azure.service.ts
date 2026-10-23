import { Injectable } from '@nestjs/common';
import sql from 'mssql';
import { DatalakeSqlService } from '../datalake-sql/datalake-sql.service';
import {
  mapAzureFidelityToGraphql,
  mapNtileToBudgetTier,
  type BudgetTierGraphql,
  type ExhibitorFidelityGraphql,
} from './azure-mapping';
import { MarketingCodePredictionService } from './marketing-code-prediction.service';
import {
  SALON_SESSIONS_FILTER_SQL,
  SalonSessionLabelsService,
} from './salon-session-labels.service';
import {
  enrichedMarketingCodeExpr,
  MARKETING_CODE_PREDICTION_CTE,
} from './marketing-code-prediction.sql';

const ROLLUP_PAGE_DEFAULT = 20;
const ROLLUP_PAGE_MAX = 50;
const LINE_PAGE_DEFAULT = 20;
const LINE_PAGE_MAX = 100;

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

function encodeOffsetCursor(offset: number): string {
  return Buffer.from(JSON.stringify({ o: offset }), 'utf-8').toString(
    'base64url',
  );
}

function decodeOffsetCursor(after: string | null | undefined): number {
  const raw = after?.trim();
  if (!raw) {
    return 0;
  }
  try {
    const j = JSON.parse(Buffer.from(raw, 'base64url').toString('utf-8')) as {
      o?: unknown;
    };
    return typeof j.o === 'number' && Number.isFinite(j.o) && j.o >= 0
      ? Math.floor(j.o)
      : 0;
  } catch {
    return 0;
  }
}

type AggRow = {
  distinct_session_count: number;
  distinct_session_count_excl_current: number;
  total_revenue_ht: unknown;
  has_hist_vas: number;
};

type FidelityRow = {
  fidelity_raw: string | null;
};

type ParticipationObjectiveRow = {
  participation_objective: string | null;
};

type TileRow = {
  tile: number | null;
};

type RollupRow = {
  session_name: string;
  line_count: number;
  revenue_ht: unknown;
  vas_revenue_ht: unknown;
  non_vas_revenue_ht: unknown;
  vas_line_count: number;
  non_vas_line_count: number;
  stand_surface_sqm: unknown;
};

type LineRow = {
  /** Peut être NULL dans le lake pour d’anciennes lignes ou données incomplètes. */
  product_name: string | null;
  ordered_quantity: number | null;
  unit_price: unknown;
  order_date: Date | null;
  revenue_ht: unknown;
  is_vas: number;
  marketing_code: string | null;
};

type NonVasRow = {
  cur_lines: number;
  cur_rev: unknown;
  prev_rev: unknown;
};

@Injectable()
export class ExhibitorAzureService {
  constructor(
    private readonly lake: DatalakeSqlService,
    private readonly marketingCodePredictions: MarketingCodePredictionService,
    private readonly salonSessions: SalonSessionLabelsService,
  ) {}

  private bindPredJson(req: sql.Request, predJson: string): void {
    req.input('predJson', sql.NVarChar(sql.MAX), predJson);
  }

  async getFinancialProfile(
    companyName: string,
    /** Analytic code of the current session: scopes the history to its salon. */
    codeAnalytique: string,
    sessionCurrent: string,
    exhibitorId: string,
  ): Promise<{
    exhibitorId: string;
    fidelity: ExhibitorFidelityGraphql;
    distinctSessionCount: number;
    /** Nb d'éditions passées (session courante exclue) — sert de base au rang édition ({@link editionsBeforeCurrent} + 1). */
    editionsBeforeCurrent: number;
    totalRevenueHt: string;
    budgetTierCurrentEdition: BudgetTierGraphql;
    hasHistoricalVasPurchase: boolean;
    participationObjective: string | null;
  }> {
    const compte = companyName;
    const session = sessionCurrent;
    const enriched = enrichedMarketingCodeExpr('v');
    const predJson = await this.marketingCodePredictions.loadPredictionsJson();
    const salonSessionsJson = await this.salonSessions.loadLabelsJson(
      codeAnalytique,
      session,
    );

    const aggRows = await this.lake.runQuery<AggRow>(
      `
${MARKETING_CODE_PREDICTION_CTE}
SELECT
  COUNT(DISTINCT v.[SESSION]) AS distinct_session_count,
  COUNT(DISTINCT CASE WHEN v.[SESSION] <> @session THEN v.[SESSION] END) AS distinct_session_count_excl_current,
  CAST(ISNULL(SUM(v.[CA commandé HT]), 0) AS DECIMAL(18, 2)) AS total_revenue_ht,
  MAX(CASE WHEN ${enriched} IS NOT NULL THEN 1 ELSE 0 END) AS has_hist_vas
FROM [dwh].[mvp_ai_vas_ventes] v
LEFT JOIN pred ON pred.product_name = v.[Nom du produit]
LEFT JOIN cat ON cat.article_nom = v.[Nom du produit]
WHERE v.[Compte] = @compte
  AND ${SALON_SESSIONS_FILTER_SQL}
`,
      (req) => {
        this.bindPredJson(req, predJson);
        this.salonSessions.bindLabelsJson(req, salonSessionsJson);
        req.input('compte', sql.NVarChar(500), compte);
        req.input('session', sql.NVarChar(400), session);
      },
    );
    const agg = aggRows[0];
    const distinctSessionCount = agg?.distinct_session_count ?? 0;
    const editionsBeforeCurrent = agg?.distinct_session_count_excl_current ?? 0;
    const totalRevenueHt = formatMoney(agg?.total_revenue_ht ?? 0);
    const hasHistoricalVasPurchase = (agg?.has_hist_vas ?? 0) > 0;

    const fidRows = await this.lake.runQuery<FidelityRow>(
      `
SELECT TOP (1) [Fidélité] AS fidelity_raw
FROM [dwh].[mvp_ai_vas_ventes]
WHERE [Compte] = @compte AND [SESSION] = @session
ORDER BY [Date de commande] DESC
`,
      (req) => {
        req.input('compte', sql.NVarChar(500), compte);
        req.input('session', sql.NVarChar(400), session);
      },
    );
    const fidelity = mapAzureFidelityToGraphql(fidRows[0]?.fidelity_raw);

    const tileRows = await this.lake.runQuery<TileRow>(
      `
${MARKETING_CODE_PREDICTION_CTE},
per_account AS (
  SELECT
    v.[Compte],
    CAST(ISNULL(SUM(CASE WHEN ${enriched} IS NULL
      THEN v.[CA commandé HT] ELSE 0 END), 0) AS DECIMAL(18, 4)) AS ca_non_vas_ht
  FROM [dwh].[mvp_ai_vas_ventes] v
  LEFT JOIN pred ON pred.product_name = v.[Nom du produit]
  LEFT JOIN cat ON cat.article_nom = v.[Nom du produit]
  WHERE v.[SESSION] = @session
  GROUP BY v.[Compte]
),
tiered AS (
  SELECT [Compte], NTILE(3) OVER (ORDER BY ca_non_vas_ht, [Compte]) AS tile
  FROM per_account
  WHERE ca_non_vas_ht > 0
)
SELECT tile FROM tiered WHERE [Compte] = @compte
`,
      (req) => {
        this.bindPredJson(req, predJson);
        this.salonSessions.bindLabelsJson(req, salonSessionsJson);
        req.input('compte', sql.NVarChar(500), compte);
        req.input('session', sql.NVarChar(400), session);
      },
    );
    const budgetTierCurrentEdition = mapNtileToBudgetTier(
      tileRows[0]?.tile ?? null,
    );

    // Objectif participation (déclaration libre de l'exposant sur la demande de
    // participation à la session courante). On prend la valeur la plus récente
    // — toutes les lignes d'une même session devraient porter la même.
    const objectiveRows = await this.lake.runQuery<ParticipationObjectiveRow>(
      `
SELECT TOP (1) [Objectif participation] AS participation_objective
FROM [dwh].[mvp_ai_vas_ventes]
WHERE [Compte] = @compte
  AND [SESSION] = @session
  AND NULLIF(LTRIM(RTRIM([Objectif participation])), N'') IS NOT NULL
ORDER BY [Date de commande] DESC
`,
      (req) => {
        req.input('compte', sql.NVarChar(500), compte);
        req.input('session', sql.NVarChar(400), session);
      },
    );
    const rawObjective = objectiveRows[0]?.participation_objective;
    const participationObjective =
      rawObjective != null && rawObjective.trim() !== ''
        ? rawObjective.trim()
        : null;

    return {
      exhibitorId,
      fidelity,
      distinctSessionCount,
      editionsBeforeCurrent,
      totalRevenueHt,
      budgetTierCurrentEdition,
      hasHistoricalVasPurchase,
      participationObjective,
    };
  }

  async listSessionRollupsPaged(
    companyName: string,
    /** Analytic code + lake label of the current session: scope the history to its salon. */
    codeAnalytique: string,
    sessionCurrent: string,
    first: number | null | undefined,
    after: string | null | undefined,
  ): Promise<{
    edges: Array<{
      cursor: string;
      node: {
        session: string;
        lineCount: number;
        revenueHt: string;
        vasRevenueHt: string;
        nonVasRevenueHt: string;
        vasLineCount: number;
        nonVasLineCount: number;
        standSurfaceSqm: string | null;
      };
    }>;
    hasNextPage: boolean;
    endCursor: string | null;
  }> {
    const compte = companyName;
    const take = Math.min(first ?? ROLLUP_PAGE_DEFAULT, ROLLUP_PAGE_MAX) + 1;
    const offset = decodeOffsetCursor(after);

    const enriched = enrichedMarketingCodeExpr('v');
    const predJson = await this.marketingCodePredictions.loadPredictionsJson();
    const salonSessionsJson = await this.salonSessions.loadLabelsJson(
      codeAnalytique,
      sessionCurrent,
    );

    const rows = await this.lake.runQuery<RollupRow>(
      `
${MARKETING_CODE_PREDICTION_CTE}
SELECT
  v.[SESSION] AS session_name,
  COUNT(*) AS line_count,
  CAST(ISNULL(SUM(v.[CA commandé HT]), 0) AS DECIMAL(18, 2)) AS revenue_ht,
  CAST(ISNULL(SUM(CASE
    WHEN ${enriched} IS NOT NULL
    THEN v.[CA commandé HT] ELSE 0 END), 0) AS DECIMAL(18, 2)) AS vas_revenue_ht,
  CAST(ISNULL(SUM(CASE
    WHEN ${enriched} IS NULL
    THEN v.[CA commandé HT] ELSE 0 END), 0) AS DECIMAL(18, 2)) AS non_vas_revenue_ht,
  SUM(CASE WHEN ${enriched} IS NOT NULL THEN 1 ELSE 0 END) AS vas_line_count,
  SUM(CASE WHEN ${enriched} IS NULL THEN 1 ELSE 0 END) AS non_vas_line_count,
  CAST(SUM(
    CASE WHEN v.[code analytique du produit] IN ('BOS01','BOS02') THEN
      CASE
        WHEN v.[Quantité commandée] > 1 THEN CAST(v.[Quantité commandée] AS FLOAT)
        WHEN PATINDEX('%[0-9][0-9][0-9][ ]m%', v.[Nom du produit]) > 0
          THEN TRY_CAST(SUBSTRING(v.[Nom du produit], PATINDEX('%[0-9][0-9][0-9][ ]m%', v.[Nom du produit]), 3) AS FLOAT)
        WHEN PATINDEX('%[0-9][0-9][0-9]m%', v.[Nom du produit]) > 0
          THEN TRY_CAST(SUBSTRING(v.[Nom du produit], PATINDEX('%[0-9][0-9][0-9]m%', v.[Nom du produit]), 3) AS FLOAT)
        WHEN PATINDEX('%[0-9][0-9][ ]m%', v.[Nom du produit]) > 0
          THEN TRY_CAST(SUBSTRING(v.[Nom du produit], PATINDEX('%[0-9][0-9][ ]m%', v.[Nom du produit]), 2) AS FLOAT)
        WHEN PATINDEX('%[0-9][0-9]m%', v.[Nom du produit]) > 0
          THEN TRY_CAST(SUBSTRING(v.[Nom du produit], PATINDEX('%[0-9][0-9]m%', v.[Nom du produit]), 2) AS FLOAT)
        WHEN PATINDEX('%[0-9][ ]m%', v.[Nom du produit]) > 0
          THEN TRY_CAST(SUBSTRING(v.[Nom du produit], PATINDEX('%[0-9][ ]m%', v.[Nom du produit]), 1) AS FLOAT)
        WHEN PATINDEX('%[0-9]m%', v.[Nom du produit]) > 0
          THEN TRY_CAST(SUBSTRING(v.[Nom du produit], PATINDEX('%[0-9]m%', v.[Nom du produit]), 1) AS FLOAT)
        ELSE NULL
      END
    ELSE NULL END
  ) AS DECIMAL(18, 2)) AS stand_surface_sqm
FROM [dwh].[mvp_ai_vas_ventes] v
LEFT JOIN pred ON pred.product_name = v.[Nom du produit]
LEFT JOIN cat ON cat.article_nom = v.[Nom du produit]
WHERE v.[Compte] = @compte
  AND ${SALON_SESSIONS_FILTER_SQL}
GROUP BY v.[SESSION]
ORDER BY v.[SESSION]
OFFSET @offset ROWS FETCH NEXT @take ROWS ONLY
`,
      (req) => {
        this.bindPredJson(req, predJson);
        this.salonSessions.bindLabelsJson(req, salonSessionsJson);
        req.input('compte', sql.NVarChar(500), compte);
        req.input('offset', sql.Int, offset);
        req.input('take', sql.Int, take);
      },
    );

    const hasNextPage = rows.length === take;
    const page = hasNextPage ? rows.slice(0, take - 1) : rows;
    const edges = page.map((r, i) => ({
      cursor: encodeOffsetCursor(offset + i + 1),
      node: {
        session: r.session_name,
        lineCount: r.line_count,
        revenueHt: formatMoney(r.revenue_ht),
        vasRevenueHt: formatMoney(r.vas_revenue_ht),
        nonVasRevenueHt: formatMoney(r.non_vas_revenue_ht),
        vasLineCount: r.vas_line_count,
        nonVasLineCount: r.non_vas_line_count,
        standSurfaceSqm:
          r.stand_surface_sqm == null ? null : formatMoney(r.stand_surface_sqm),
      },
    }));
    const endCursor = edges.length > 0 ? edges[edges.length - 1].cursor : null;

    return {
      edges,
      hasNextPage,
      endCursor,
    };
  }

  async listSessionLineItemsPaged(
    companyName: string,
    /** Analytic code + lake label of the current session: scope the product referential to its salon. */
    codeAnalytique: string,
    sessionCurrent: string,
    /** Lake label of the edition whose lines are listed (current or past). */
    session: string,
    vasFilter: 'ALL' | 'VAS_ONLY' | 'NON_VAS_ONLY',
    first: number | null | undefined,
    after: string | null | undefined,
  ): Promise<{
    edges: Array<{
      cursor: string;
      node: {
        productName: string;
        orderedQuantity: number;
        unitPrice: string | null;
        orderDate: string | null;
        revenueHt: string;
        isVas: boolean;
        marketingCode: string | null;
      };
    }>;
    hasNextPage: boolean;
    endCursor: string | null;
  }> {
    const compte = companyName;
    const take = Math.min(first ?? LINE_PAGE_DEFAULT, LINE_PAGE_MAX) + 1;
    const offset = decodeOffsetCursor(after);

    const vasBit =
      vasFilter === 'VAS_ONLY' ? 1 : vasFilter === 'NON_VAS_ONLY' ? 2 : 0;

    const enriched = enrichedMarketingCodeExpr('v');
    const predJson = await this.marketingCodePredictions.loadPredictionsJson();
    const salonSessionsJson = await this.salonSessions.loadLabelsJson(
      codeAnalytique,
      sessionCurrent,
    );

    const rows = await this.lake.runQuery<LineRow>(
      `
${MARKETING_CODE_PREDICTION_CTE}
SELECT
  v.[Nom du produit] AS product_name,
  CAST(ROUND(ISNULL(CAST(v.[Quantité commandée] AS FLOAT), 0), 0) AS INT) AS ordered_quantity,
  v.[Prix du produit] AS unit_price,
  v.[Date de commande] AS order_date,
  v.[CA commandé HT] AS revenue_ht,
  CASE WHEN ${enriched} IS NOT NULL THEN 1 ELSE 0 END AS is_vas,
  ${enriched} AS marketing_code
FROM [dwh].[mvp_ai_vas_ventes] v
LEFT JOIN pred ON pred.product_name = v.[Nom du produit]
LEFT JOIN cat ON cat.article_nom = v.[Nom du produit]
WHERE v.[Compte] = @compte AND v.[SESSION] = @session
  AND (
    @vasBit = 0
    OR (@vasBit = 1 AND ${enriched} IS NOT NULL)
    OR (@vasBit = 2 AND ${enriched} IS NULL)
  )
ORDER BY v.[Date de commande] DESC, v.[Nom du produit] ASC
OFFSET @offset ROWS FETCH NEXT @take ROWS ONLY
`,
      (req) => {
        this.bindPredJson(req, predJson);
        this.salonSessions.bindLabelsJson(req, salonSessionsJson);
        req.input('compte', sql.NVarChar(500), compte);
        req.input('session', sql.NVarChar(400), session);
        req.input('vasBit', sql.TinyInt, vasBit);
        req.input('offset', sql.Int, offset);
        req.input('take', sql.Int, take);
      },
    );

    const hasNextPage = rows.length === take;
    const page = hasNextPage ? rows.slice(0, take - 1) : rows;
    const edges = page.map((r, i) => ({
      cursor: encodeOffsetCursor(offset + i + 1),
      node: {
        // GraphQL `productName: String!` — jamais null/undefined côté API.
        productName:
          r.product_name == null ? '' : String(r.product_name).trim(),
        orderedQuantity: Math.max(
          0,
          Math.round(Number(r.ordered_quantity ?? 0)),
        ),
        unitPrice:
          r.unit_price === null || r.unit_price === undefined
            ? null
            : formatMoney(r.unit_price),
        orderDate: r.order_date
          ? new Date(r.order_date).toISOString().slice(0, 10)
          : null,
        revenueHt: formatMoney(r.revenue_ht),
        isVas: r.is_vas > 0,
        marketingCode: r.marketing_code?.trim() || null,
      },
    }));
    const endCursor = edges.length > 0 ? edges[edges.length - 1].cursor : null;

    return {
      edges,
      hasNextPage,
      endCursor,
    };
  }

  async getCurrentEditionNonVas(
    companyName: string,
    /** Analytic code of the current session: scopes the product referential to its salon. */
    codeAnalytique: string,
    sessionCurrent: string,
    sessionPrevious: string | null,
  ): Promise<{
    sessionCurrent: string;
    nonVasLineCount: number;
    nonVasRevenueHt: string;
    previousSession: string | null;
    nonVasRevenueHtPrevious: string | null;
    revenueYoYRatio: number | null;
  }> {
    const compte = companyName;
    const enriched = enrichedMarketingCodeExpr('v');
    const predJson = await this.marketingCodePredictions.loadPredictionsJson();
    const salonSessionsJson = await this.salonSessions.loadLabelsJson(
      codeAnalytique,
      sessionCurrent,
    );

    if (!sessionPrevious) {
      const rows = await this.lake.runQuery<NonVasRow>(
        `
${MARKETING_CODE_PREDICTION_CTE}
SELECT
  SUM(CASE WHEN v.[SESSION] = @cur AND ${enriched} IS NULL THEN 1 ELSE 0 END) AS cur_lines,
  CAST(ISNULL(SUM(CASE WHEN v.[SESSION] = @cur AND ${enriched} IS NULL THEN v.[CA commandé HT] ELSE 0 END), 0) AS DECIMAL(18,2)) AS cur_rev,
  CAST(NULL AS DECIMAL(18,2)) AS prev_rev
FROM [dwh].[mvp_ai_vas_ventes] v
LEFT JOIN pred ON pred.product_name = v.[Nom du produit]
LEFT JOIN cat ON cat.article_nom = v.[Nom du produit]
WHERE v.[Compte] = @compte AND v.[SESSION] = @cur
`,
        (req) => {
          this.bindPredJson(req, predJson);
          this.salonSessions.bindLabelsJson(req, salonSessionsJson);
          req.input('compte', sql.NVarChar(500), compte);
          req.input('cur', sql.NVarChar(400), sessionCurrent);
        },
      );
      const r = rows[0];
      return {
        sessionCurrent,
        nonVasLineCount: r?.cur_lines ?? 0,
        nonVasRevenueHt: formatMoney(r?.cur_rev ?? 0),
        previousSession: null,
        nonVasRevenueHtPrevious: null,
        revenueYoYRatio: null,
      };
    }

    const rows = await this.lake.runQuery<NonVasRow>(
      `
${MARKETING_CODE_PREDICTION_CTE}
SELECT
  SUM(CASE WHEN v.[SESSION] = @cur AND ${enriched} IS NULL THEN 1 ELSE 0 END) AS cur_lines,
  CAST(ISNULL(SUM(CASE WHEN v.[SESSION] = @cur AND ${enriched} IS NULL THEN v.[CA commandé HT] ELSE 0 END), 0) AS DECIMAL(18,2)) AS cur_rev,
  CAST(ISNULL(SUM(CASE WHEN v.[SESSION] = @prev AND ${enriched} IS NULL THEN v.[CA commandé HT] ELSE 0 END), 0) AS DECIMAL(18,2)) AS prev_rev
FROM [dwh].[mvp_ai_vas_ventes] v
LEFT JOIN pred ON pred.product_name = v.[Nom du produit]
LEFT JOIN cat ON cat.article_nom = v.[Nom du produit]
WHERE v.[Compte] = @compte AND v.[SESSION] IN (@cur, @prev)
`,
      (req) => {
        this.bindPredJson(req, predJson);
        this.salonSessions.bindLabelsJson(req, salonSessionsJson);
        req.input('compte', sql.NVarChar(500), compte);
        req.input('cur', sql.NVarChar(400), sessionCurrent);
        req.input('prev', sql.NVarChar(400), sessionPrevious);
      },
    );
    const r = rows[0];
    const curRev = Number(r?.cur_rev ?? 0);
    const prevRev = Number(r?.prev_rev ?? 0);
    let revenueYoYRatio: number | null = null;
    if (prevRev > 0) {
      revenueYoYRatio = (curRev - prevRev) / prevRev;
    }

    return {
      sessionCurrent,
      nonVasLineCount: r?.cur_lines ?? 0,
      nonVasRevenueHt: formatMoney(r?.cur_rev ?? 0),
      previousSession: sessionPrevious,
      nonVasRevenueHtPrevious: formatMoney(r?.prev_rev ?? 0),
      revenueYoYRatio,
    };
  }
}

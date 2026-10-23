import { Injectable, Logger } from '@nestjs/common';
import sql from 'mssql';
import { DatalakeSqlService } from '../datalake-sql/datalake-sql.service';

const CACHE_TTL_MS = 60 * 60 * 1000;

/**
 * Every session label (`session_nom`, `session_nom_gc`, `session_nom_sf`) of the salon
 * that owns `@code`, from the lake salon referential `dwh.dim_salon_v2`.
 *
 * Grouped by `salon_nom` because `salon_id_gc` is NULL for salons not managed in GC
 * (Wine Paris, Rétromobile, One to One…). The referential separates sister events that
 * share a brand (INTERMAT ASEAN, SIAL CHINA, SILMO ISTANBUL…) and keeps the label drift of
 * the sales view (`CSF 2019`, `Wine Paris & Vinexpo Paris 23`, `Rétromobile 2024`…), which
 * a `LIKE '%brand%'` filter gets wrong both ways. The view `v_dim_salon_v2` is broken
 * (invalid column `ProjectStatus`), hence the table.
 *
 * Fallback: a session created ahead of time (e.g. `ASIAL28`) is in the referential with
 * its code and label, but `salon_nom` stays NULL until the session exists in GC or
 * Salesforce. The salon is then taken from the most recent session sharing the code
 * prefix followed by exactly two digits (`ASIAL28` → `ASIAL26` → SIAL). The two digits
 * keep sister events out (`ASIALINDIA19`, `ASIALME16`). Same SQL as
 * `vas_recommender.datalake.QUERY_SALON_SESSION_LABELS`.
 */
export const SALON_SESSION_LABELS_SQL = `
WITH p AS (
  SELECT CAST(@code AS NVARCHAR(50)) AS code
),
target AS (
  SELECT TOP (1) s.salon_nom
  FROM [dwh].[dim_salon_v2] AS s
  CROSS JOIN p
  WHERE s.salon_nom IS NOT NULL
    AND (
      LTRIM(RTRIM(s.session_code_analytique)) = p.code
      OR (
        LEN(p.code) > 2
        AND p.code LIKE N'%[0-9][0-9]'
        AND LTRIM(RTRIM(s.session_code_analytique)) LIKE LEFT(p.code, LEN(p.code) - 2) + N'[0-9][0-9]'
      )
    )
  ORDER BY
    CASE WHEN LTRIM(RTRIM(s.session_code_analytique)) = p.code THEN 0 ELSE 1 END,
    s.session_code_analytique DESC
)
SELECT DISTINCT LTRIM(RTRIM(x.label)) AS label
FROM [dwh].[dim_salon_v2] AS d
JOIN target AS t ON t.salon_nom = d.salon_nom
CROSS APPLY (VALUES (d.session_nom), (d.session_nom_gc), (d.session_nom_sf)) AS x(label)
WHERE NULLIF(LTRIM(RTRIM(x.label)), N'') IS NOT NULL
`;

/**
 * `IN (...)` list of the salon session labels. Requires the `@salonSessionsJson`
 * parameter (JSON array of labels, see {@link SalonSessionLabelsService.loadLabelsJson}).
 * Accent/case insensitive: labels drift on both (`RETROMOBILE 2022` → `Rétromobile 2023`).
 */
export const SALON_SESSIONS_IN_SQL = `IN (
    SELECT j.label COLLATE Latin1_General_CI_AI
    FROM OPENJSON(@salonSessionsJson) WITH (label NVARCHAR(400) '$') AS j
  )`;

/**
 * SQL predicate keeping only the sales rows of the current salon (`v` alias on
 * `dwh.mvp_ai_vas_ventes`).
 */
export const SALON_SESSIONS_FILTER_SQL = `LTRIM(RTRIM(v.[SESSION])) COLLATE Latin1_General_CI_AI ${SALON_SESSIONS_IN_SQL}`;

type LabelRow = { label: string };

@Injectable()
export class SalonSessionLabelsService {
  private readonly logger = new Logger(SalonSessionLabelsService.name);
  private readonly cache = new Map<
    string,
    { labels: string[]; expiresAt: number }
  >();

  constructor(private readonly lake: DatalakeSqlService) {}

  /**
   * JSON array of the salon session labels, for `OPENJSON(@salonSessionsJson)`.
   * The current session label is always included, so a session the referential does
   * not know yet (wrong or brand new analytic code) shows its own edition and never
   * another salon.
   */
  async loadLabelsJson(
    codeAnalytique: string,
    currentSessionLabel: string,
  ): Promise<string> {
    const labels = await this.loadLabels(codeAnalytique);
    const current = currentSessionLabel.trim();
    const all =
      current && !labels.includes(current) ? [...labels, current] : labels;
    return JSON.stringify(all);
  }

  bindLabelsJson(req: sql.Request, labelsJson: string): void {
    req.input('salonSessionsJson', sql.NVarChar(sql.MAX), labelsJson);
  }

  private async loadLabels(codeAnalytique: string): Promise<string[]> {
    const code = codeAnalytique.trim();
    if (!code) {
      return [];
    }
    const now = Date.now();
    const cached = this.cache.get(code);
    if (cached && now < cached.expiresAt) {
      return cached.labels;
    }

    const rows = await this.lake.runQuery<LabelRow>(
      SALON_SESSION_LABELS_SQL,
      (req) => {
        req.input('code', sql.NVarChar(50), code);
      },
    );
    const labels = rows.map((r) => r.label);
    if (labels.length === 0) {
      this.logger.warn(
        `Code analytique ${code} rattaché à aucun salon dans dwh.dim_salon_v2 (ni par préfixe) : historique limité à la session courante.`,
      );
    }
    this.cache.set(code, { labels, expiresAt: now + CACHE_TTL_MS });
    return labels;
  }
}

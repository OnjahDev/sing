-- =====================================================================
-- Pour chaque segment (budget tertile x Fidélité) calculé sur SILMO PARIS 2026 :
--   - nb_exposants    : nombre d'exposants distincts du segment
--   - ca_total_moyen  : CA HT moyen par exposant (tous produits, sur SILMO PARIS 2026)
--   - ca_non_vas_moyen: CA HT moyen par exposant sur les produits hors VAS
--   - ca_vas_moyen    : CA HT moyen par exposant sur les produits VAS
--
-- Le « CA moyen des exposants » étant ambigü, les 3 mesures sont fournies pour lever le doute.
-- Si une seule est attendue, garder `ca_total_moyen`.
--
-- Logique alignée sur le notebook (cf. ANALYSE_NOTEBOOK_DATASCIENCE.md, §3.2) :
--   - segment = (tertile de CA non-VAS sur SILMO PARIS 2026, Fidélité sur SILMO PARIS 2026)
--   - tertile : NTILE(3) approximation de pd.qcut(q=3)
-- =====================================================================

DECLARE @session NVARCHAR(100) = N'SILMO PARIS 2026';

WITH exposants_session AS (
    SELECT
        v.[Compte],
        v.[Fidélité],
        SUM(CASE
                WHEN v.[Code marketing] IS NULL
                  OR LTRIM(RTRIM(v.[Code marketing])) = N''
                THEN v.[CA commandé HT]
                ELSE 0
            END) AS ca_non_vas_26,
        SUM(CASE
                WHEN v.[Code marketing] IS NOT NULL
                 AND LTRIM(RTRIM(v.[Code marketing])) <> N''
                THEN v.[CA commandé HT]
                ELSE 0
            END) AS ca_vas_26,
        SUM(v.[CA commandé HT])  AS ca_total_26
    FROM [dwh].[mvp_ai_vas_ventes] AS v
    WHERE v.[SESSION] = @session
    GROUP BY
        v.[Compte],
        v.[Fidélité]
),
exposants_segmentes AS (
    SELECT
        e.[Compte],
        e.[Fidélité],
        e.ca_non_vas_26,
        e.ca_vas_26,
        e.ca_total_26,
        CASE NTILE(3) OVER (ORDER BY e.ca_non_vas_26)
            WHEN 1 THEN N'low_budg'
            WHEN 2 THEN N'medium_budg'
            WHEN 3 THEN N'high_budg'
        END AS budget_tier
    FROM exposants_session AS e
)
SELECT
    s.budget_tier,
    s.[Fidélité],
    COUNT(*)                                                       AS nb_exposants,
    SUM(CASE WHEN s.ca_vas_26 > 0 THEN 1 ELSE 0 END)               AS nb_acheteurs_vas,
    AVG(s.ca_total_26)                                             AS ca_total_moyen,
    AVG(s.ca_non_vas_26)                                           AS ca_non_vas_moyen,
    AVG(s.ca_vas_26)                                               AS ca_vas_moyen,
    SUM(s.ca_total_26)                                             AS ca_total_segment,
    SUM(s.ca_non_vas_26)                                           AS ca_non_vas_segment,
    SUM(s.ca_vas_26)                                               AS ca_vas_segment
FROM exposants_segmentes AS s
GROUP BY
    s.budget_tier,
    s.[Fidélité]
ORDER BY
    CASE s.budget_tier
        WHEN N'low_budg'    THEN 1
        WHEN N'medium_budg' THEN 2
        WHEN N'high_budg'   THEN 3
    END,
    s.[Fidélité];

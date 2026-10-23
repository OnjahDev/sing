-- =====================================================================
-- Pour chaque segment (budget tertile x Fidélité) calculé sur SILMO PARIS 2026,
-- compte le nombre d'exposants distincts du segment qui ont acheté chaque produit VAS.
--
-- Logique alignée sur le notebook (cf. ANALYSE_NOTEBOOK_DATASCIENCE.md, §3.2 - §3.4) :
--   1. Segment = (tertile de CA non-VAS sur SILMO PARIS 2026, Fidélité sur SILMO PARIS 2026)
--   2. Les achats VAS pris en compte couvrent TOUT l'historique des exposants segmentés
--      (et pas uniquement SILMO PARIS 2026), conformément à `achats_vas` du pseudo-code.
--
-- Notes :
--   - NTILE(3) approxime `pd.qcut(q=3)` ; pour des exposants avec un CA non-VAS identique,
--     NTILE peut les répartir dans des buckets différents (alors que qcut les regroupe).
--     Suffisant pour analyse, à raffiner avec PERCENTILE_CONT si besoin de strict iso-notebook.
--   - "Produit VAS" = `Code marketing` non NULL et non vide (cf. §3.2 du notebook).
-- =====================================================================

DECLARE @session NVARCHAR(100) = N'SILMO PARIS 2026';

WITH exposants_session AS (
    -- 1 ligne par (exposant, Fidélité) sur la session cible + ses CA non-VAS de la session
    SELECT
        v.[Compte],
        v.[Fidélité],
        SUM(CASE
                WHEN v.[Code marketing] IS NULL
                  OR LTRIM(RTRIM(v.[Code marketing])) = N''
                THEN v.[CA commandé HT]
                ELSE 0
            END) AS ca_non_vas_26
    FROM [dwh].[mvp_ai_vas_ventes] AS v
    WHERE v.[SESSION] = @session
    GROUP BY
        v.[Compte],
        v.[Fidélité]
),
exposants_segmentes AS (
    -- Tertile budget (low / medium / high) sur ca_non_vas_26
    SELECT
        e.[Compte],
        e.[Fidélité],
        e.ca_non_vas_26,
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
    v.[Code marketing],
    v.[Nom du produit],
    COUNT(DISTINCT v.[Compte])         AS nb_exposants_acheteurs,
    SUM(v.[CA commandé HT])            AS ca_vas_total_segment_produit,
    SUM(v.[Quantité commandée])        AS quantite_totale_segment_produit
FROM [dwh].[mvp_ai_vas_ventes]    AS v
INNER JOIN exposants_segmentes    AS s
        ON s.[Compte] = v.[Compte]
WHERE v.[Code marketing] IS NOT NULL
  AND LTRIM(RTRIM(v.[Code marketing])) <> N''
  AND v.[CA commandé HT] > 0
GROUP BY
    s.budget_tier,
    s.[Fidélité],
    v.[Code marketing],
    v.[Nom du produit]
ORDER BY
    CASE s.budget_tier
        WHEN N'low_budg'    THEN 1
        WHEN N'medium_budg' THEN 2
        WHEN N'high_budg'   THEN 3
    END,
    s.[Fidélité],
    nb_exposants_acheteurs DESC,
    v.[Nom du produit];

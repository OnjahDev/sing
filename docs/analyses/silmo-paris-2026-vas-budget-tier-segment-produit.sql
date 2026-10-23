-- Segments par produit (code marketing + nom du produit lake) pour import Postgres.
-- Les agrégats sans produit sont dans `silmo-paris-2026-vas-budget-tier-fidelite-aggregats.sql`.
-- Pour lier l’`Identifiant` catalogue SILMO, utiliser l’export enrichi
-- `silmo-paris-2026-vas-budget-tier-segment-produit-with-catalog-product-id.sql` (colonne catalog_product_id).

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
            END) AS ca_non_vas_26
    FROM [dwh].[mvp_ai_vas_ventes] AS v
    WHERE v.[SESSION] = @session
    GROUP BY v.[Compte], v.[Fidélité]
),
exposants_segmentes AS (
    SELECT
        e.[Compte], e.[Fidélité], e.ca_non_vas_26,
        CASE NTILE(3) OVER (ORDER BY e.ca_non_vas_26)
            WHEN 1 THEN N'low_budg'
            WHEN 2 THEN N'medium_budg'
            WHEN 3 THEN N'high_budg'
        END AS budget_tier
    FROM exposants_session AS e
)
SELECT
    s.budget_tier, s.[Fidélité],
    v.[Code marketing], v.[Nom du produit],
    COUNT(DISTINCT v.[Compte]) AS nb_exposants_acheteurs,
    SUM(v.[CA commandé HT])    AS ca_vas_total_segment_produit
FROM [dwh].[mvp_ai_vas_ventes] AS v
INNER JOIN exposants_segmentes AS s ON s.[Compte] = v.[Compte]
WHERE v.[Code marketing] IS NOT NULL
  AND LTRIM(RTRIM(v.[Code marketing])) <> N''
  AND v.[CA commandé HT] > 0
GROUP BY s.budget_tier, s.[Fidélité], v.[Code marketing], v.[Nom du produit]
ORDER BY
    s.budget_tier,
    s.[Fidélité],
    ca_vas_total_segment_produit DESC,
    v.[Code marketing],
    v.[Nom du produit];

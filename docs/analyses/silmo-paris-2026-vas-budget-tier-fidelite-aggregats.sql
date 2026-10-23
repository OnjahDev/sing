-- Agrégats CA par tier de budget et fidélité (pas de ligne produit ni code marketing).
-- Pour le code produit lake et le lien catalogue, voir
-- `silmo-paris-2026-vas-budget-tier-segment-produit*.sql`.

DECLARE @session NVARCHAR(100) = N'SILMO PARIS 2026';

WITH exposants_session AS (
    SELECT
        v.[Compte], v.[Fidélité],
        SUM(CASE WHEN v.[Code marketing] IS NULL OR LTRIM(RTRIM(v.[Code marketing])) = N''
                 THEN v.[CA commandé HT] ELSE 0 END) AS ca_non_vas_26,
        SUM(CASE WHEN v.[Code marketing] IS NOT NULL AND LTRIM(RTRIM(v.[Code marketing])) <> N''
                 THEN v.[CA commandé HT] ELSE 0 END) AS ca_vas_26,
        SUM(v.[CA commandé HT]) AS ca_total_26
    FROM [dwh].[mvp_ai_vas_ventes] AS v
    WHERE v.[SESSION] = @session
    GROUP BY v.[Compte], v.[Fidélité]
),
exposants_segmentes AS (
    SELECT e.*, CASE NTILE(3) OVER (ORDER BY e.ca_non_vas_26)
                  WHEN 1 THEN N'low_budg' WHEN 2 THEN N'medium_budg' WHEN 3 THEN N'high_budg'
                END AS budget_tier
    FROM exposants_session AS e
)
SELECT
    s.budget_tier, s.[Fidélité],
    COUNT(*)            AS nb_exposants,
    AVG(s.ca_total_26)  AS ca_total_moyen,
    AVG(s.ca_non_vas_26) AS ca_non_vas_moyen,
    AVG(s.ca_vas_26)    AS ca_vas_moyen
FROM exposants_segmentes AS s
GROUP BY s.budget_tier, s.[Fidélité]
ORDER BY
    CASE s.budget_tier
        WHEN N'low_budg' THEN 1
        WHEN N'medium_budg' THEN 2
        WHEN N'high_budg' THEN 3
    END,
    s.[Fidélité];

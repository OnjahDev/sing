-- Export segments produit + code marketing lake + identifiant catalogue (SILMO).
-- À exécuter sur Azure SQL ; CSV importé par `data:import-vas-analysis` / `data:import`.
--
-- Contexte :
-- - `silmo-paris-2026-vas-budget-tier-fidelite-aggregats.sql` = agrégats par tier/fidélité
--   **sans** ligne produit ni code lake.
-- - Ce script dérive du segment-produit de base et ajoute `catalog_product_id` via
--   `dwh.dim_article` (cf. notebook : jointure ventes.Code marketing = dim_article.code_marketing).
-- - Colonne retenue : `tarif_id_kli` (UUID proche de l’`Identifiant` produit du CSV SILMO).
--   À valider côté métier ; sinon tester `article_id_gc` ou `produit_id_kli`.
--
-- Colonnes CSV attendues par l’import Node (en-têtes) :
--   budget_tier, Fidélité, Code marketing, Nom du produit, catalog_product_id (optionnel),
--   nb_exposants_acheteurs, ca_vas_total_segment_produit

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
    s.budget_tier,
    s.[Fidélité],
    v.[Code marketing],
    v.[Nom du produit],
    (
        SELECT TOP (1) CAST(a.[tarif_id_kli] AS NVARCHAR(36))
        FROM [dwh].[dim_article] AS a
        WHERE LTRIM(RTRIM(a.[code_marketing])) = LTRIM(RTRIM(v.[Code marketing]))
          AND a.[session_code_analytique] LIKE N'ASILMO%'
        ORDER BY a.[ligne_dmod] DESC
    ) AS catalog_product_id,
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

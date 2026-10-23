SELECT
    v.[Compte],
    COUNT(DISTINCT v.[Nom du produit]) AS nb_produits_non_vas_distincts
FROM [dwh].[mvp_ai_vas_ventes] AS v
WHERE v.[SESSION] = N'SILMO PARIS 2026'
  AND (v.[Code marketing] IS NULL OR LTRIM(RTRIM(v.[Code marketing])) = N'')
GROUP BY
    v.[Compte]
ORDER BY
    nb_produits_non_vas_distincts DESC,
    v.[Compte];

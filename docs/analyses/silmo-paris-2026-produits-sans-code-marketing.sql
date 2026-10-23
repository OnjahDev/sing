SELECT
    v.[Nom du produit],
    v.[code analytique du produit] AS code_analytique_produit,
    COUNT(*) AS nb_lignes_commande,
    COUNT(DISTINCT v.[Compte]) AS nb_exposants_distincts,
    SUM(v.[Quantité commandée]) AS quantite_totale,
    SUM(v.[CA commandé HT]) AS ca_ht_total
FROM [dwh].[mvp_ai_vas_ventes] AS v
WHERE v.[SESSION] = N'SILMO PARIS 2026'
  AND (v.[Code marketing] IS NULL OR LTRIM(RTRIM(v.[Code marketing])) = N'')
GROUP BY
    v.[Nom du produit],
    v.[code analytique du produit]
ORDER BY
    ca_ht_total DESC,
    v.[Nom du produit];

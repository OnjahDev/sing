/** Texte SQL paramétré : @session (NVARCHAR). Panier moyen CA VAS par exposant acheteur VAS. */
export const SESSION_VAS_AVERAGE_BASKET_SQL = `
WITH base AS (
  SELECT
    v.[SESSION] AS session_cible,
    v.[Compte],
    SUM(
      CASE
        WHEN v.[Code marketing] IS NOT NULL
          AND LTRIM(RTRIM(v.[Code marketing])) <> N''
        THEN v.[CA commandé HT]
        ELSE 0
      END
    ) AS ca_vas,
    SUM(v.[CA commandé HT]) AS ca_total
  FROM [dwh].[mvp_ai_vas_ventes] v
  GROUP BY v.[SESSION], v.[Compte]
)
SELECT
  session_cible,
  AVG(CASE WHEN ca_vas > 0 THEN ca_vas END) AS panier_moyen_acheteur_vas
FROM base
WHERE session_cible = @session
GROUP BY session_cible
`;

export type SessionVasAverageBasketRow = {
  panier_moyen_acheteur_vas: unknown;
};

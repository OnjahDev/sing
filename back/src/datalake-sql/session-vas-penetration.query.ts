/** Texte SQL paramétré : @session (NVARCHAR). Ratio 0–1 dans taux_penetration_vas. */
export const SESSION_VAS_PENETRATION_SQL = `
SELECT
  CAST(
    COUNT(DISTINCT CASE
      WHEN v.[Code marketing] IS NOT NULL
        AND LTRIM(RTRIM(v.[Code marketing])) <> N''
      THEN v.[Compte]
    END) AS DECIMAL(18, 10)
  )
  / NULLIF(CAST(COUNT(DISTINCT v.[Compte]) AS DECIMAL(18, 10)), 0) AS taux_penetration_vas
FROM [dwh].[mvp_ai_vas_ventes] v
WHERE v.[SESSION] = @session
`;

export type SessionVasPenetrationRow = {
  taux_penetration_vas: unknown;
};

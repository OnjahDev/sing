/** Texte SQL paramétré : @session (NVARCHAR), @vasOnly (BIT). */
export const SESSION_REVENUE_SQL = `
SELECT CAST(ISNULL(SUM([CA commandé HT]), 0) AS DECIMAL(18, 2)) AS ca_ht
FROM [dwh].[mvp_ai_vas_ventes]
WHERE [SESSION] = @session
  AND (@vasOnly = 0 OR ([Code marketing] IS NOT NULL AND LTRIM(RTRIM([Code marketing])) <> N''))
`;

export type SessionRevenueRow = {
  ca_ht: unknown;
};

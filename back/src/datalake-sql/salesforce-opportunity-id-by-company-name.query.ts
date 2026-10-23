/**
 * Id opportunité Salesforce (006…) pour un compte, via `[ID SF opportunite]`
 * sur la vue prospection (session courante).
 *
 * Départage si plusieurs opportunités pour un même compte/session (cas marginal,
 * mesuré ~0,75 % sur SILMO PARIS 2026) : opportunité la plus récemment modifiée,
 * puis la plus récemment créée, puis l'id (départage stable). En SQL Server les
 * `NULL` trient en dernier sous `DESC` → les opportunités datées passent en tête.
 */
export const SALESFORCE_OPPORTUNITY_ID_FROM_PROSPECTION_SQL = `
SELECT TOP 1 LTRIM(RTRIM(p.[ID SF opportunite])) AS sf_opportunity_id
FROM [dwh].[mvp_ai_vas_prospection] AS p
WHERE LTRIM(RTRIM(p.[Compte])) = @companyName
  AND p.[Session] = @session
  AND NULLIF(LTRIM(RTRIM(p.[ID SF opportunite])), N'') IS NOT NULL
ORDER BY p.[Date modification opp] DESC, p.[Date de création opp] DESC, p.[ID SF opportunite] DESC
`;

export type SalesforceOpportunityIdRow = {
  sf_opportunity_id: string;
};

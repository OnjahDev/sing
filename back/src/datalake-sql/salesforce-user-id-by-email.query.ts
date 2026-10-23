/** Lookup `OwnerId` Salesforce via email commercial sur la vue prospection (session courante). */
export const SALESFORCE_USER_ID_FROM_PROSPECTION_SQL = `
SELECT TOP 1 LTRIM(RTRIM(p.[ID SF commercial])) AS sf_user_id
FROM [dwh].[mvp_ai_vas_prospection] AS p
WHERE LOWER(LTRIM(RTRIM(p.[Email commercial]))) = LOWER(@email)
  AND p.[Session] = @session
  AND NULLIF(LTRIM(RTRIM(p.[ID SF commercial])), N'') IS NOT NULL
`;

/**
 * Repli si aucune ligne prospection pour la session demandée
 * (commercial présent sur d’autres éditions lake).
 */
export const SALESFORCE_USER_ID_FROM_PROSPECTION_ANY_SESSION_SQL = `
SELECT TOP 1 LTRIM(RTRIM(p.[ID SF commercial])) AS sf_user_id
FROM [dwh].[mvp_ai_vas_prospection] AS p
WHERE LOWER(LTRIM(RTRIM(p.[Email commercial]))) = LOWER(@email)
  AND NULLIF(LTRIM(RTRIM(p.[ID SF commercial])), N'') IS NOT NULL
`;

export type SalesforceUserIdRow = {
  sf_user_id: string;
};

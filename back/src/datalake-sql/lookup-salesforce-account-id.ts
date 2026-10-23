import sql from 'mssql';

/** Id compte Salesforce (001…) depuis ventes, par nom compte + session. */
export const SALESFORCE_ACCOUNT_ID_FROM_VENTES_SQL = `
SELECT TOP 1 LTRIM(RTRIM(v.[Id SF du compte])) AS sf_account_id
FROM [dwh].[mvp_ai_vas_ventes] AS v
WHERE LTRIM(RTRIM(v.[Compte])) = @companyName
  AND v.[SESSION] = @session
  AND NULLIF(LTRIM(RTRIM(v.[Id SF du compte])), N'') IS NOT NULL
`;

export async function lookupSalesforceAccountIdByCompanyName(
  pool: sql.ConnectionPool,
  companyName: string,
  session: string,
): Promise<string | null> {
  const company = companyName.trim();
  const sess = session.trim();
  if (!company || !sess) {
    return null;
  }

  try {
    const result = await pool
      .request()
      .input('companyName', sql.NVarChar(500), company)
      .input('session', sql.NVarChar(400), sess)
      .query<{ sf_account_id: string }>(SALESFORCE_ACCOUNT_ID_FROM_VENTES_SQL);
    const id = result.recordset[0]?.sf_account_id?.trim();
    return id || null;
  } catch {
    return null;
  }
}

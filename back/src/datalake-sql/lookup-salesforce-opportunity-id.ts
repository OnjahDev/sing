import sql from 'mssql';
import {
  SALESFORCE_OPPORTUNITY_ID_FROM_PROSPECTION_SQL,
  type SalesforceOpportunityIdRow,
} from './salesforce-opportunity-id-by-company-name.query';

/** Id opportunité Salesforce (006…) pour un compte + session, ou `null`. */
export async function lookupSalesforceOpportunityIdByCompanyName(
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
      .query<SalesforceOpportunityIdRow>(
        SALESFORCE_OPPORTUNITY_ID_FROM_PROSPECTION_SQL,
      );
    const id = result.recordset[0]?.sf_opportunity_id?.trim();
    return id || null;
  } catch {
    return null;
  }
}

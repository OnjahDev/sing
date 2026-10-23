import sql from 'mssql';
import {
  SALESFORCE_USER_ID_FROM_PROSPECTION_ANY_SESSION_SQL,
  SALESFORCE_USER_ID_FROM_PROSPECTION_SQL,
  type SalesforceUserIdRow,
} from './salesforce-user-id-by-email.query';

async function runLookup(
  pool: sql.ConnectionPool,
  queryText: string,
  email: string,
  session?: string,
): Promise<string | null> {
  const request = pool.request().input('email', sql.NVarChar(500), email);
  if (session !== undefined) {
    request.input('session', sql.NVarChar(400), session);
  }
  const result = await request.query<SalesforceUserIdRow>(queryText);
  const id = result.recordset[0]?.sf_user_id?.trim();
  return id || null;
}

export async function lookupSalesforceUserIdByEmail(
  pool: sql.ConnectionPool,
  email: string,
  session: string,
): Promise<string | null> {
  const normalizedEmail = email.trim();
  const normalizedSession = session.trim();
  if (!normalizedEmail || !normalizedSession) {
    return null;
  }

  try {
    const forSession = await runLookup(
      pool,
      SALESFORCE_USER_ID_FROM_PROSPECTION_SQL,
      normalizedEmail,
      normalizedSession,
    );
    if (forSession) {
      return forSession;
    }
    return await runLookup(
      pool,
      SALESFORCE_USER_ID_FROM_PROSPECTION_ANY_SESSION_SQL,
      normalizedEmail,
    );
  } catch {
    /* colonne absente ou vue indisponible */
    return null;
  }
}

import type sql from 'mssql';
import { lookupSalesforceOpportunityIdByCompanyName } from './lookup-salesforce-opportunity-id';

type Recordset = Array<{ sf_opportunity_id: string }>;

function buildPool(behaviour: { recordset?: Recordset; throws?: boolean }) {
  const query = jest.fn(() => {
    if (behaviour.throws) {
      return Promise.reject(new Error('colonne absente'));
    }
    return Promise.resolve({ recordset: behaviour.recordset ?? [] });
  });
  const request = { input: jest.fn().mockReturnThis(), query };
  const pool = {
    request: jest.fn(() => request),
  } as unknown as sql.ConnectionPool;
  return { pool, query };
}

describe('lookupSalesforceOpportunityIdByCompanyName', () => {
  it('retourne l’id opportunité trimé', async () => {
    const { pool } = buildPool({
      recordset: [{ sf_opportunity_id: '  006ABC  ' }],
    });
    await expect(
      lookupSalesforceOpportunityIdByCompanyName(pool, 'ACME', 'SILMO'),
    ).resolves.toBe('006ABC');
  });

  it('retourne null si aucune ligne', async () => {
    const { pool } = buildPool({ recordset: [] });
    await expect(
      lookupSalesforceOpportunityIdByCompanyName(pool, 'ACME', 'SILMO'),
    ).resolves.toBeNull();
  });

  it('retourne null si l’id est vide', async () => {
    const { pool } = buildPool({ recordset: [{ sf_opportunity_id: '   ' }] });
    await expect(
      lookupSalesforceOpportunityIdByCompanyName(pool, 'ACME', 'SILMO'),
    ).resolves.toBeNull();
  });

  it('retourne null en cas d’erreur SQL (vue/colonne indisponible)', async () => {
    const { pool } = buildPool({ throws: true });
    await expect(
      lookupSalesforceOpportunityIdByCompanyName(pool, 'ACME', 'SILMO'),
    ).resolves.toBeNull();
  });

  it('ne requête pas si nom ou session vide', async () => {
    const { pool, query } = buildPool({ recordset: [] });
    await expect(
      lookupSalesforceOpportunityIdByCompanyName(pool, '  ', 'SILMO'),
    ).resolves.toBeNull();
    await expect(
      lookupSalesforceOpportunityIdByCompanyName(pool, 'ACME', '  '),
    ).resolves.toBeNull();
    expect(query).not.toHaveBeenCalled();
  });
});

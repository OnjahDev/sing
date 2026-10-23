import { parseDatalakeSqlConfig } from './datalake-sql.config';

describe('parseDatalakeSqlConfig', () => {
  it('applique les timeouts par défaut', () => {
    const cfg = parseDatalakeSqlConfig({
      DATALAKE_SQL_SERVER: 'srv',
      DATALAKE_SQL_DATABASE: 'db',
      DATALAKE_SQL_USER: 'user',
      DATALAKE_SQL_PASSWORD: 'pass',
    });
    expect(cfg).toMatchObject({
      requestTimeout: 120_000,
      connectionTimeout: 30_000,
    });
  });

  it('permet de surcharger les timeouts via env', () => {
    const cfg = parseDatalakeSqlConfig({
      DATALAKE_SQL_SERVER: 'srv',
      DATALAKE_SQL_DATABASE: 'db',
      DATALAKE_SQL_USER: 'user',
      DATALAKE_SQL_PASSWORD: 'pass',
      DATALAKE_SQL_REQUEST_TIMEOUT_MS: '300000',
      DATALAKE_SQL_CONNECTION_TIMEOUT_MS: '60000',
    });
    expect(cfg).toMatchObject({
      requestTimeout: 300_000,
      connectionTimeout: 60_000,
    });
  });
});

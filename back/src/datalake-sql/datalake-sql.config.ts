import type { config as MssqlConfig } from 'mssql';

/**
 * Lit les variables d'environnement pour Azure SQL.
 * Retourne `null` si la configuration est incomplète (dev sans lake, CI, etc.).
 */
export function parseDatalakeSqlConfig(
  env: NodeJS.ProcessEnv,
): MssqlConfig | null {
  const server = env.DATALAKE_SQL_SERVER?.trim();
  const database = env.DATALAKE_SQL_DATABASE?.trim();
  const user = env.DATALAKE_SQL_USER?.trim();
  const password = env.DATALAKE_SQL_PASSWORD;
  if (
    !server ||
    !database ||
    !user ||
    password === undefined ||
    password === ''
  ) {
    return null;
  }
  const encrypt = env.DATALAKE_SQL_ENCRYPT !== 'false';
  const trustServerCertificate =
    env.DATALAKE_SQL_TRUST_SERVER_CERTIFICATE === 'true';
  const requestTimeoutMs = parsePositiveInt(
    env.DATALAKE_SQL_REQUEST_TIMEOUT_MS,
    120_000,
  );
  const connectionTimeoutMs = parsePositiveInt(
    env.DATALAKE_SQL_CONNECTION_TIMEOUT_MS,
    30_000,
  );
  return {
    server,
    database,
    user,
    password,
    connectionTimeout: connectionTimeoutMs,
    requestTimeout: requestTimeoutMs,
    options: {
      encrypt,
      trustServerCertificate,
    },
    pool: {
      max: 10,
      min: 0,
      idleTimeoutMillis: 30_000,
    },
  };
}

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  const trimmed = raw?.trim();
  if (!trimmed) {
    return fallback;
  }
  const parsed = Number.parseInt(trimmed, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

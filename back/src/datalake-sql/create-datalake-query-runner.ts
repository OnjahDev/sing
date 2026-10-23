import sql from 'mssql';
import { parseDatalakeSqlConfig } from './datalake-sql.config';

export type DatalakeQueryRunner = {
  runQuery<T extends Record<string, unknown>>(
    queryText: string,
    setup?: (req: sql.Request) => void,
  ): Promise<T[]>;
  close(): Promise<void>;
};

export async function createDatalakeQueryRunner(
  env: NodeJS.ProcessEnv = process.env,
): Promise<DatalakeQueryRunner | null> {
  const config = parseDatalakeSqlConfig(env);
  if (!config) {
    return null;
  }
  const pool = await new sql.ConnectionPool(config).connect();
  return {
    async runQuery<T extends Record<string, unknown>>(
      queryText: string,
      setup?: (req: sql.Request) => void,
    ): Promise<T[]> {
      const request = pool.request();
      setup?.(request);
      const result = await request.query<T>(queryText);
      return result.recordset ?? [];
    },
    async close(): Promise<void> {
      await pool.close();
    },
  };
}

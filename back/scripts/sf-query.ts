import { resolve } from 'node:path';
import { config as loadEnv } from 'dotenv';
import {
  authenticateSalesforce,
  type SalesforceSession,
} from '../src/salesforce/salesforce-auth.service';
import { parseSalesforceConfig } from '../src/salesforce/salesforce.config';

type QueryResponse = {
  totalSize?: number;
  done?: boolean;
  nextRecordsUrl?: string;
  records?: Array<Record<string, unknown>>;
};

function parseArgs(argv: string[]): { query: string; envFile: string } {
  let query: string | undefined;
  let envFile = '.env.prod';
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--query' || arg === '-q') {
      query = argv[(i += 1)];
    } else if (arg === '--env-file' || arg === '-e') {
      envFile = argv[(i += 1)];
    }
  }
  if (!query) {
    query =
      'SELECT Id, Subject, Status, OwnerId, Owner.Name, CreatedDate, ' +
      'CreatedBy.Username FROM Task ' +
      "WHERE CreatedBy.Username = 'vasintegration@comexposium.com' " +
      'ORDER BY CreatedDate DESC';
  }
  return { query, envFile };
}

async function runQuery(
  session: SalesforceSession,
  soql: string,
): Promise<QueryResponse['records']> {
  const records: Array<Record<string, unknown>> = [];
  let url = `${session.instanceUrl}/services/data/${session.apiVersion}/query?q=${encodeURIComponent(soql)}`;
  let total: number | undefined;

  for (;;) {
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${session.accessToken}` },
    });
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`Requête SOQL échouée (${res.status}) : ${body}`);
    }
    const json = (await res.json()) as QueryResponse;
    total = total ?? json.totalSize;
    records.push(...(json.records ?? []));
    if (json.done || !json.nextRecordsUrl) {
      break;
    }
    url = `${session.instanceUrl}${json.nextRecordsUrl}`;
  }

  console.error(`totalSize = ${total ?? records.length}`);
  return records;
}

async function main(): Promise<void> {
  const { query, envFile } = parseArgs(process.argv.slice(2));
  loadEnv({ path: resolve(process.cwd(), envFile) });

  const config = parseSalesforceConfig();
  console.error(
    `Org de login : ${config.loginUrl} — utilisateur : ${config.username}`,
  );
  console.error(`SOQL : ${query}`);

  const session = await authenticateSalesforce(config);
  console.error(
    `Connecté à ${session.instanceUrl} (API ${session.apiVersion})`,
  );

  const records = await runQuery(session, query);
  console.log(JSON.stringify(records, null, 2));
}

void main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});

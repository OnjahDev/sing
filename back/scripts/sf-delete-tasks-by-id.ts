/**
 * Deletes Salesforce Tasks from an explicit, pre-computed list of record IDs.
 *
 * SCOPE SAFETY — this script never derives its own scope. It deletes exactly the
 * IDs listed in the `--ids` file and nothing else, so a mistake can only ever be
 * as wide as the file you hand it. Build that file with a session-scoped SQL
 * query (see `back/scripts/README.md`), review it, then run this.
 *
 * Two extra guards run before anything is deleted:
 *  - every ID must look like a Task ID (`00T` key prefix);
 *  - every task must have been created by the VAS integration user, so a stray
 *    ID can never delete a task a human created by hand.
 *
 * Dry-run by default: `--confirm` is required to actually delete. `--force` additionally
 * lifts the environment-level dry-run (`SF_TASK_SYNC_DRY_RUN`), which staging sets because
 * it shares the production org — without it, deletion is refused on such an environment.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { config as loadEnv } from 'dotenv';
import {
  authenticateSalesforce,
  type SalesforceSession,
} from '../src/salesforce/salesforce-auth.service';
import { parseSalesforceConfig } from '../src/salesforce/salesforce.config';
import { assertSalesforceWriteAllowed } from '../src/salesforce/sf-write-guard';

/** Salesforce caps `composite/sobjects` at 200 records per call. */
const BATCH_SIZE = 200;
const DEFAULT_CREATED_BY = 'vasintegration@comexposium.com';
/** Task key prefix + 12 (15-char form) or 15 (18-char form) trailing chars. */
const TASK_ID_PATTERN = /^00T[A-Za-z0-9]{12}([A-Za-z0-9]{3})?$/;

type Options = {
  idsFile: string;
  envFile: string;
  outFile: string | null;
  expectedCreatedBy: string;
  confirm: boolean;
  force: boolean;
};

type TaskRecord = {
  Id: string;
  Subject: string | null;
  Status: string | null;
  CreatedDate: string;
  CreatedBy: { Username: string } | null;
};

type DeleteResult = {
  id: string;
  success: boolean;
  errors?: Array<{ statusCode?: string; message?: string }>;
};

function parseArgs(argv: string[]): Options {
  let idsFile: string | undefined;
  let envFile = '.env.prod';
  let outFile: string | null = null;
  let expectedCreatedBy = DEFAULT_CREATED_BY;
  let confirm = false;
  let force = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--ids') {
      idsFile = argv[(i += 1)];
    } else if (arg === '--env-file' || arg === '-e') {
      envFile = argv[(i += 1)];
    } else if (arg === '--out') {
      outFile = argv[(i += 1)];
    } else if (arg === '--expect-created-by') {
      expectedCreatedBy = argv[(i += 1)];
    } else if (arg === '--confirm') {
      confirm = true;
    } else if (arg === '--force') {
      force = true;
    } else {
      throw new Error(`Argument inconnu : ${arg}`);
    }
  }

  if (!idsFile) {
    throw new Error(
      'Argument --ids <fichier> requis (une ID de tâche Salesforce par ligne).',
    );
  }
  return { idsFile, envFile, outFile, expectedCreatedBy, confirm, force };
}

/** Reads the ID file, ignoring blank lines and `#` comments. */
function readIds(path: string): string[] {
  const lines = readFileSync(resolve(process.cwd(), path), 'utf8').split('\n');
  const ids: string[] = [];
  const malformed: string[] = [];

  for (const line of lines) {
    const value = line.trim();
    if (!value || value.startsWith('#')) {
      continue;
    }
    if (TASK_ID_PATTERN.test(value)) {
      ids.push(value);
    } else {
      malformed.push(value);
    }
  }

  if (malformed.length > 0) {
    throw new Error(
      `${malformed.length} ligne(s) ne sont pas des IDs de tâche Salesforce valides ` +
        `(préfixe 00T attendu) : ${malformed.slice(0, 5).join(', ')}…`,
    );
  }
  if (ids.length === 0) {
    throw new Error(`Aucune ID exploitable dans ${path}.`);
  }

  const unique = [...new Set(ids)];
  if (unique.length !== ids.length) {
    console.error(`⚠️  ${ids.length - unique.length} doublon(s) ignoré(s).`);
  }
  return unique;
}

function chunk<T>(items: T[], size: number): T[][] {
  const batches: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    batches.push(items.slice(i, i + size));
  }
  return batches;
}

/** Fetches the tasks so we can report on them and enforce the CreatedBy guard. */
async function fetchTasks(
  session: SalesforceSession,
  ids: string[],
): Promise<TaskRecord[]> {
  const records: TaskRecord[] = [];

  for (const batch of chunk(ids, BATCH_SIZE)) {
    const inClause = batch.map((id) => `'${id}'`).join(',');
    const soql =
      'SELECT Id, Subject, Status, CreatedDate, CreatedBy.Username ' +
      `FROM Task WHERE Id IN (${inClause})`;
    const res = await fetch(
      `${session.instanceUrl}/services/data/${session.apiVersion}/query?q=${encodeURIComponent(soql)}`,
      { headers: { Authorization: `Bearer ${session.accessToken}` } },
    );
    if (!res.ok) {
      throw new Error(
        `Lecture des tâches échouée (${res.status}) : ${await res.text()}`,
      );
    }
    const json = (await res.json()) as { records?: TaskRecord[] };
    records.push(...(json.records ?? []));
  }

  return records;
}

async function deleteTasks(
  session: SalesforceSession,
  ids: string[],
): Promise<DeleteResult[]> {
  // Deletes with its own session, outside `SalesforceService`, so it carries the
  // environment guard itself. Pointed at `.env.prod` (which has no dry-run flag) it behaves
  // as before; run against a dry-run environment such as staging it refuses, because
  // staging shares the production org and must never write to it.
  assertSalesforceWriteAllowed('suppression Task (script scopé)');

  const results: DeleteResult[] = [];
  const batches = chunk(ids, BATCH_SIZE);

  for (const [index, batch] of batches.entries()) {
    const url =
      `${session.instanceUrl}/services/data/${session.apiVersion}/composite/sobjects` +
      `?ids=${batch.join(',')}&allOrNone=false`;
    const res = await fetch(url, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${session.accessToken}` },
    });
    if (!res.ok) {
      throw new Error(
        `Suppression du lot ${index + 1} échouée (${res.status}) : ${await res.text()}`,
      );
    }
    const batchResults = (await res.json()) as DeleteResult[];
    results.push(...batchResults);
    const ok = batchResults.filter((r) => r.success).length;
    console.error(
      `Lot ${index + 1}/${batches.length} — ${ok}/${batch.length} supprimée(s)`,
    );
  }

  return results;
}

async function main(): Promise<void> {
  const options = parseArgs(process.argv.slice(2));
  loadEnv({ path: resolve(process.cwd(), options.envFile) });

  // After the env file is loaded, otherwise the guard would read an incomplete process.env.
  if (options.force) {
    console.error(
      '⚠️  --force: environment dry-run lifted. Deletions will really reach the ' +
        'configured Salesforce org.',
    );
    process.env.SF_TASK_SYNC_DRY_RUN = 'false';
  }

  const ids = readIds(options.idsFile);
  const session = await authenticateSalesforce(parseSalesforceConfig());
  console.error(`Org Salesforce : ${session.instanceUrl}`);
  console.error(`${ids.length} ID(s) demandée(s) depuis ${options.idsFile}.`);

  const tasks = await fetchTasks(session, ids);
  const foundIds = new Set(tasks.map((t) => t.Id));
  const missing = ids.filter((id) => !foundIds.has(id));

  // Guard: refuse to touch anything the VAS integration user did not create.
  const foreign = tasks.filter(
    (t) => t.CreatedBy?.Username !== options.expectedCreatedBy,
  );
  if (foreign.length > 0) {
    throw new Error(
      `${foreign.length} tâche(s) n'ont pas été créées par ${options.expectedCreatedBy} ` +
        `(ex. ${foreign[0].Id} par ${foreign[0].CreatedBy?.Username ?? 'inconnu'}). ` +
        'Abandon : vérifiez la provenance du fichier d’IDs.',
    );
  }

  const byStatus = new Map<string, number>();
  for (const task of tasks) {
    const key = task.Status ?? '(sans statut)';
    byStatus.set(key, (byStatus.get(key) ?? 0) + 1);
  }

  console.error(`\nPrésentes dans Salesforce : ${tasks.length}`);
  console.error(`Déjà absentes (rien à faire) : ${missing.length}`);
  console.error('Répartition par statut :');
  for (const [status, count] of byStatus) {
    console.error(`  ${status} : ${count}`);
  }
  if (tasks.length > 0) {
    console.error(
      `Échantillon : ${tasks[0].Id} — « ${tasks[0].Subject ?? ''} » ` +
        `(${tasks[0].Status ?? '?'}, créée le ${tasks[0].CreatedDate})`,
    );
  }

  if (!options.confirm) {
    console.error(
      '\n🔎 DRY-RUN — aucune suppression effectuée. Relancer avec --confirm pour supprimer.',
    );
    console.log(
      JSON.stringify(
        {
          dryRun: true,
          requested: ids.length,
          presentInSalesforce: tasks.length,
          alreadyAbsent: missing.length,
        },
        null,
        2,
      ),
    );
    return;
  }

  const deletable = tasks.map((t) => t.Id);
  if (deletable.length === 0) {
    console.error('Rien à supprimer.');
    return;
  }

  console.error(`\n🔥 Suppression de ${deletable.length} tâche(s)…`);
  const results = await deleteTasks(session, deletable);
  const deleted = results.filter((r) => r.success).map((r) => r.id);
  const failures = results.filter((r) => !r.success);

  if (options.outFile) {
    writeFileSync(
      resolve(process.cwd(), options.outFile),
      `${deleted.join('\n')}\n`,
      'utf8',
    );
    console.error(
      `\nIDs réellement supprimées écrites dans ${options.outFile} ` +
        '(à utiliser pour le nettoyage en base).',
    );
  }

  console.log(
    JSON.stringify(
      {
        dryRun: false,
        requested: ids.length,
        alreadyAbsent: missing.length,
        deleted: deleted.length,
        failed: failures.length,
        failures: failures.slice(0, 20),
      },
      null,
      2,
    ),
  );
}

void main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});

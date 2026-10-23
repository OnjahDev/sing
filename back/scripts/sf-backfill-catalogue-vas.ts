import { resolve, dirname, join } from 'node:path';
import { writeFileSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { config as loadEnv } from 'dotenv';
import { parse as parseCsv } from 'csv-parse/sync';
import { PrismaService } from '../src/prisma/prisma.service';
import { authenticateSalesforce } from '../src/salesforce/salesforce-auth.service';
import {
  parseSalesforceConfig,
  resolveVasAppPublicUrl,
  buildVasExhibitorCatalogueUrl,
} from '../src/salesforce/salesforce.config';
import { isDryRunSfTaskId } from '../src/salesforce/sf-task-dry-run-id';
import { assertSalesforceWriteAllowed } from '../src/salesforce/sf-write-guard';

/**
 * Script ponctuel : réaligne le champ URL `Catalogue_VAS__c` de toutes les tâches
 * Salesforce VAS sur l'identifiant exposant **courant** (id compte SF `001…`).
 *
 * Contexte : les tâches créées avant la bascule d'identité legacy Klipso (`C00…`)
 * → id compte Salesforce (`001…`) portent un lien figé `/exhibitors/C00…` qui ne
 * résout plus rien dans le front VAS. L'id étant désormais stable, on recompose le
 * lien à partir de `Exhibitor.id` et on corrige côté Salesforce les tâches dont le
 * `Catalogue_VAS__c` diverge.
 *
 * ── Source des lignes (sfTaskId, exhibitorId, companyName) ───────────────────
 * En prod, la base (TacheSF) vit dans le container Postgres du compose (host
 * `postgres:5432`, injoignable depuis l'hôte). Trois sources possibles :
 *
 *   1. Prisma (défaut) — dans le container `back`, DATABASE_URL est déjà injecté :
 *        docker compose ... exec -T back npm run task:backfill-catalogue -- --dry-run
 *
 *   2. --docker — depuis l'hôte, lit la base prod via `docker compose exec postgres
 *      psql` (le script shell-out lui-même), puis tape Salesforce en HTTPS :
 *        npm run task:backfill-catalogue -- --docker --env .env.prod --dry-run
 *
 *   3. --from-csv <path> — flux en deux temps : on exporte d'abord les lignes en
 *      CSV (--export-csv), puis on rejoue la mise à jour depuis ce CSV :
 *        npm run task:backfill-catalogue -- --docker --env .env.prod --export-csv /tmp/taches.csv
 *        npm run task:backfill-catalogue -- --from-csv /tmp/taches.csv --env .env.prod --dry-run
 *
 * Salesforce + l'URL front (SF_VAS_APP_PUBLIC_URL) sont joignables depuis l'hôte ;
 * il faut surcharger l'environnement PROD via `--env .env.prod` (sinon on cible le
 * Salesforce de dev/sandbox). Le `.env.prod` doit exposer la clé privée SF lisible
 * sur l'hôte (SF_PRIVATE_KEY inline, ou SF_PRIVATE_KEY_PATH résoluble localement).
 *
 * Options :
 *   --dry-run            N'écrit rien sur Salesforce ; liste seulement les corrections.
 *   --force              Écrit même si l'environnement chargé a SF_TASK_SYNC_DRY_RUN=true
 *                        (staging → org de PRODUCTION). Sans cette option, l'écriture est
 *                        refusée sur un environnement en dry-run.
 *   --limit N            Ne traite que les N premières tâches (debug).
 *   --env <fichier>      Fichier d'environnement à surcharger par-dessus `.env`.
 *   --docker             Lit la base prod via `docker compose exec <service> psql`.
 *   --from-csv <path>    Lit les lignes depuis un CSV (sfTaskId,exhibitorId,companyName).
 *   --export-csv <path>  Écrit les lignes lues dans un CSV puis s'arrête (pas de SF).
 *   --compose-file <p>   Chemin docker-compose.yml (défaut /opt/comexposium_vas/deploy/docker-compose.yml).
 *   --compose-env-file <p> --env-file passé à compose (défaut <dir compose>/.env.prod).
 *   --pg-service <nom>   Service Postgres du compose (défaut: postgres).
 *   --sudo               Préfixe les commandes docker par sudo.
 */

const DEFAULT_COMPOSE_FILE = '/opt/comexposium_vas/deploy/docker-compose.yml';

type Source = 'prisma' | 'docker' | 'csv';

type Args = {
  dryRun: boolean;
  force: boolean;
  limit: number | null;
  envOverride: string | null;
  source: Source;
  fromCsv: string | null;
  exportCsv: string | null;
  composeFile: string;
  composeEnvFile: string | null;
  pgService: string;
  sudo: boolean;
};

type TaskRow = {
  sfTaskId: string;
  exhibitorId: string;
  companyName: string;
};

function flagValue(argv: string[], flag: string): string | null {
  const idx = argv.indexOf(flag);
  if (idx !== -1 && argv[idx + 1]) {
    return argv[idx + 1];
  }
  return null;
}

function parseArgs(argv: string[]): Args {
  const dryRun = argv.includes('--dry-run');
  const force = argv.includes('--force');

  let limit: number | null = null;
  const limitRaw = flagValue(argv, '--limit');
  if (limitRaw != null) {
    const n = Number.parseInt(limitRaw, 10);
    if (!Number.isFinite(n) || n <= 0) {
      throw new Error('--limit doit être un entier strictement positif');
    }
    limit = n;
  }

  const envOverride =
    flagValue(argv, '--env') ?? (process.env.SF_ENV_FILE?.trim() || null);
  const fromCsv = flagValue(argv, '--from-csv');
  const exportCsv = flagValue(argv, '--export-csv');
  const useDocker = argv.includes('--docker');

  if (fromCsv && useDocker) {
    throw new Error('--from-csv et --docker sont mutuellement exclusifs');
  }
  if (fromCsv && exportCsv) {
    throw new Error(
      '--export-csv n’a de sens qu’avec une source live (Prisma ou --docker), pas avec --from-csv',
    );
  }

  const source: Source = fromCsv ? 'csv' : useDocker ? 'docker' : 'prisma';

  const composeFile =
    flagValue(argv, '--compose-file') ??
    process.env.SFBF_COMPOSE_FILE?.trim() ??
    DEFAULT_COMPOSE_FILE;
  const composeEnvFile =
    flagValue(argv, '--compose-env-file') ??
    process.env.SFBF_COMPOSE_ENV_FILE?.trim() ??
    null;
  const pgService = flagValue(argv, '--pg-service') ?? 'postgres';
  const sudo = argv.includes('--sudo');

  return {
    dryRun,
    force,
    limit,
    envOverride,
    source,
    fromCsv,
    exportCsv,
    composeFile,
    composeEnvFile,
    pgService,
    sudo,
  };
}

/** Découpe un tableau en sous-lots de taille `size`. */
function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    out.push(items.slice(i, i + size));
  }
  return out;
}

function csvField(value: string): string {
  return /[",\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

function rowsToCsv(rows: TaskRow[]): string {
  const header = 'sfTaskId,exhibitorId,companyName';
  const lines = rows.map(
    (r) =>
      `${csvField(r.sfTaskId)},${csvField(r.exhibitorId)},${csvField(r.companyName)}`,
  );
  return [header, ...lines].join('\n') + '\n';
}

function parseRowsCsv(content: string, fileLabel: string): TaskRow[] {
  const records = parseCsv<Record<string, string | undefined>>(content, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
  });
  return records.map((rec, i) => {
    const sfTaskId = (rec.sfTaskId ?? '').trim();
    const exhibitorId = (rec.exhibitorId ?? '').trim();
    const companyName = (rec.companyName ?? '').trim();
    if (!sfTaskId || !exhibitorId) {
      throw new Error(
        `${fileLabel} ligne ${i + 2} : sfTaskId et exhibitorId requis`,
      );
    }
    return { sfTaskId, exhibitorId, companyName };
  });
}

/**
 * Requête de jointure TacheSF × Exhibitor, hors ids dry-run.
 * Noms de tables = `@@map` Prisma (snake_case préfixé `expo_`) ; colonnes non
 * remappées → identifiants camelCase entre guillemets (sensibles à la casse).
 */
const TASK_ROWS_SQL =
  'SELECT t."sfTaskId" AS "sfTaskId", e.id AS "exhibitorId", ' +
  'e."companyName" AS "companyName" ' +
  'FROM expo_tache_sf t JOIN expo_exhibitor e ON e.id = t."exhibitorId" ' +
  'WHERE t."sfTaskId" NOT LIKE \'00TDRYRUN_%\' ' +
  'ORDER BY t."createdAt" ASC';

/** Lit les lignes via `docker compose exec <service> psql` (sortie CSV). */
function readRowsViaDocker(args: Args): TaskRow[] {
  const composeEnvFile =
    args.composeEnvFile ?? join(dirname(args.composeFile), '.env.prod');
  // psql tourne DANS le container : POSTGRES_USER / POSTGRES_DB y sont déjà
  // présents (cf. compose). --csv produit un CSV propre (quoting des virgules).
  const psqlCmd =
    'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1 ' +
    `-P pager=off -P footer=off --csv -c '${TASK_ROWS_SQL.replace(/'/g, "'\\''")}'`;

  const dockerArgs = [
    'compose',
    '--env-file',
    composeEnvFile,
    '-f',
    args.composeFile,
    'exec',
    '-T',
    args.pgService,
    'bash',
    '-lc',
    psqlCmd,
  ];
  const file = args.sudo ? 'sudo' : 'docker';
  const argv = args.sudo ? ['docker', ...dockerArgs] : dockerArgs;

  console.error(
    `Lecture base prod via : ${file} ${argv.join(' ')}`.slice(0, 400),
  );
  const stdout = execFileSync(file, argv, {
    encoding: 'utf8',
    maxBuffer: 256 * 1024 * 1024,
  });
  return parseRowsCsv(stdout, '<docker psql>');
}

async function readRowsViaPrisma(): Promise<TaskRow[]> {
  if (!process.env.DATABASE_URL) {
    throw new Error(
      'DATABASE_URL manquant : lancer dans le container `back`, ou utiliser --docker / --from-csv depuis l’hôte.',
    );
  }
  const prisma = new PrismaService();
  await prisma.$connect();
  try {
    const taches = await prisma.tacheSF.findMany({
      include: { exhibitor: { select: { id: true, companyName: true } } },
      orderBy: { createdAt: 'asc' },
    });
    return taches
      .filter((t) => !isDryRunSfTaskId(t.sfTaskId))
      .map((t) => ({
        sfTaskId: t.sfTaskId,
        exhibitorId: t.exhibitor.id,
        companyName: t.exhibitor.companyName,
      }));
  } finally {
    await prisma.$disconnect();
  }
}

async function loadRows(args: Args): Promise<TaskRow[]> {
  if (args.source === 'csv') {
    const path = resolve(process.cwd(), args.fromCsv as string);
    return parseRowsCsv(readFileSync(path, 'utf8'), args.fromCsv as string);
  }
  if (args.source === 'docker') {
    return readRowsViaDocker(args);
  }
  return readRowsViaPrisma();
}

/** Lit Id + Catalogue_VAS__c pour un lot d'ids de tâches (SOQL `IN`). */
async function fetchCatalogueByTaskId(
  base: string,
  headers: Record<string, string>,
  taskIds: string[],
): Promise<Map<string, string | null>> {
  const result = new Map<string, string | null>();
  for (const ids of chunk(taskIds, 200)) {
    const inList = ids.map((id) => `'${id.replace(/'/g, "\\'")}'`).join(',');
    const soql = `SELECT Id, Catalogue_VAS__c FROM Task WHERE Id IN (${inList})`;
    const res = await fetch(`${base}/query?q=${encodeURIComponent(soql)}`, {
      headers,
    });
    if (!res.ok) {
      throw new Error(
        `Lecture SOQL Catalogue_VAS__c échouée (${res.status}) : ${await res.text()}`,
      );
    }
    const json = (await res.json()) as {
      records?: Array<{ Id: string; Catalogue_VAS__c: string | null }>;
    };
    for (const rec of json.records ?? []) {
      result.set(rec.Id, rec.Catalogue_VAS__c ?? null);
    }
  }
  return result;
}

type Plan = TaskRow & {
  current: string | null | undefined;
  expected: string;
};

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));

  // Dans le container `back`, DATABASE_URL + config SF + URL front sont déjà
  // injectés (docker-compose) : `process.env` fait foi. En local/hôte, on charge
  // `.env` puis l'overlay `--env <fichier>` (typiquement `.env.prod`) pour cibler
  // la bonne org Salesforce et la bonne URL front.
  loadEnv({ path: resolve(process.cwd(), '.env') });
  if (args.envOverride) {
    loadEnv({ path: resolve(process.cwd(), args.envOverride), override: true });
  }

  // Après chargement de l'environnement, sinon la garde lirait un `process.env` incomplet.
  if (args.force) {
    console.error(
      '⚠️  --force : dry-run d’environnement levé. Les corrections partiront ' +
        'réellement vers l’org Salesforce configurée.',
    );
    process.env.SF_TASK_SYNC_DRY_RUN = 'false';
  }

  const vasAppBase = resolveVasAppPublicUrl(process.env);
  if (!vasAppBase) {
    throw new Error(
      'URL publique du front VAS introuvable : définir SF_VAS_APP_PUBLIC_URL (ou FRONTEND_URL).',
    );
  }

  const allRows = await loadRows(args);
  const rows =
    args.limit != null && allRows.length > args.limit
      ? allRows.slice(0, args.limit)
      : allRows;

  console.error(
    `Source=${args.source} — base VAS ${vasAppBase} — ${allRows.length} tâche(s) lue(s), ${rows.length} traitée(s).`,
  );

  // Étape 1 du flux deux-temps : on exporte les lignes et on s'arrête (pas de SF).
  if (args.exportCsv) {
    const path = resolve(process.cwd(), args.exportCsv);
    writeFileSync(path, rowsToCsv(rows), 'utf8');
    console.error(`Lignes exportées → ${path}`);
    console.log(JSON.stringify({ exported: rows.length, path }, null, 2));
    return;
  }

  if (rows.length === 0) {
    console.log(
      JSON.stringify(
        { scanned: 0, mismatched: 0, updated: 0, failures: [] },
        null,
        2,
      ),
    );
    return;
  }

  const session = await authenticateSalesforce(parseSalesforceConfig());
  const base = `${session.instanceUrl}/services/data/${session.apiVersion}`;
  const headers = { Authorization: `Bearer ${session.accessToken}` };

  const currentById = await fetchCatalogueByTaskId(
    base,
    headers,
    rows.map((r) => r.sfTaskId),
  );

  const plans: Plan[] = rows.map((r) => ({
    ...r,
    current: currentById.get(r.sfTaskId),
    expected: buildVasExhibitorCatalogueUrl(vasAppBase, r.exhibitorId),
  }));

  // Tâche absente côté SF (id en base mais introuvable via SOQL) : signalée.
  const missing = plans.filter((p) => !currentById.has(p.sfTaskId));
  for (const p of missing) {
    console.error(
      `! ${p.companyName} [${p.sfTaskId}] : introuvable côté Salesforce (ignorée).`,
    );
  }

  const mismatched = plans.filter(
    (p) => currentById.has(p.sfTaskId) && p.current !== p.expected,
  );

  console.error(
    `${mismatched.length} tâche(s) à corriger (Catalogue_VAS__c divergent).`,
  );
  for (const p of mismatched) {
    console.error(
      `- ${p.companyName} [${p.sfTaskId}] : ${p.current ?? '∅'} → ${p.expected}`,
    );
  }

  if (args.dryRun) {
    console.log(
      JSON.stringify(
        {
          dryRun: true,
          scanned: plans.length,
          missingOnSf: missing.length,
          mismatched: mismatched.length,
          updated: 0,
          failures: [],
        },
        null,
        2,
      ),
    );
    return;
  }

  // Ce script écrit avec sa propre session, hors de `SalesforceService` : il porte donc
  // lui-même la garde d'environnement. Sans elle, un lancement depuis staging (sans
  // `--dry-run`, qui n'est pas le défaut ici) modifierait des tâches de PRODUCTION.
  assertSalesforceWriteAllowed('backfill Catalogue_VAS__c');

  let updated = 0;
  const failures: Array<{ sfTaskId: string; status: number; body: string }> =
    [];
  for (const p of mismatched) {
    const res = await fetch(`${base}/sobjects/Task/${p.sfTaskId}`, {
      method: 'PATCH',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ Catalogue_VAS__c: p.expected }),
    });
    if (res.status === 204) {
      updated += 1;
      console.error(`OK   ${p.sfTaskId} (${p.companyName})`);
    } else {
      const body = await res.text();
      failures.push({ sfTaskId: p.sfTaskId, status: res.status, body });
      console.error(`FAIL ${p.sfTaskId} (${res.status})`);
    }
  }

  console.log(
    JSON.stringify(
      {
        dryRun: false,
        scanned: plans.length,
        missingOnSf: missing.length,
        mismatched: mismatched.length,
        updated,
        failures,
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

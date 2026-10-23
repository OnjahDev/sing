import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { execa } from 'execa';

import { getRepoRoot } from './preflightChecks.js';
import { PROD_PG_CONTAINER, type DbEnvName } from './db.js';

/**
 * Accès aux données du rapport de synchronisation Salesforce, par environnement.
 * Le `cli-admin` n'a pas de connexion base : il délègue.
 * - LOCAL / STAGING : Postgres natif → on relance `back/scripts/sf-sync-report.ts`
 *   (Prisma) en surchargeant `DATABASE_URL` (dotenv ne réécrit pas une variable
 *   déjà posée → l'override gagne).
 * - PROD : Postgres conteneurisé (inatteignable directement depuis l'hôte) → on
 *   interroge via `docker exec … psql` en TSV, comme le wizard `db` pour ses dumps.
 */

export type SfRunHeader = {
  id: string;
  trigger: string;
  recoJobId: string | null;
  productScoreGenerationId: string | null;
  dataLakeSession: string;
  dryRun: boolean;
  exhibitorCount: number;
  created: number;
  updated: number;
  unchanged: number;
  skipped: number;
  startedAt: string;
  finishedAt: string | null;
};

export type SfRunAction = 'created' | 'updated' | 'unchanged' | 'skipped';

export type SfRunItem = {
  companyName: string;
  action: SfRunAction;
  reason: string | null;
  sfTaskId: string | null;
  ownerEmail: string | null;
  statutBefore: string | null;
  statutAfter: string | null;
  scoreBefore: number | null;
  scoreAfter: number | null;
  caYBefore: string | number | null;
  caYAfter: string | number | null;
  caYMinus1Before: string | number | null;
  caYMinus1After: string | number | null;
  potentielBefore: string | number | null;
  potentielAfter: string | number | null;
  /** Payload VAS exact transmis à Salesforce (create/update) ; null si aucun écrit. */
  sfPayload: Record<string, unknown> | null;
};

// --- LOCAL / STAGING : script TS back avec override DATABASE_URL ---------------

function backDir(): string {
  return join(getRepoRoot(), 'back');
}

function envFileFor(env: 'LOCAL' | 'STAGING'): string {
  return env === 'LOCAL'
    ? join(homedir(), 'comexposium_vas', 'back', '.env')
    : join(getRepoRoot(), 'back', '.env.staging');
}

function readDatabaseUrl(env: 'LOCAL' | 'STAGING'): string {
  const p = envFileFor(env);
  if (!existsSync(p)) {
    throw new Error(`Env ${env} indisponible — ${p} introuvable.`);
  }
  const m = readFileSync(p, 'utf8').match(
    /^\s*DATABASE_URL\s*=\s*"?([^"\n]+)"?\s*$/m,
  );
  if (!m) {
    throw new Error(`Env ${env} : DATABASE_URL absente de ${p}.`);
  }
  return m[1].trim();
}

async function runReportNative(
  env: 'LOCAL' | 'STAGING',
  args: string[],
): Promise<string> {
  const databaseUrl = readDatabaseUrl(env);
  try {
    const { stdout } = await execa(
      'npx',
      ['tsx', 'scripts/sf-sync-report.ts', ...args],
      {
        cwd: backDir(),
        encoding: 'utf8',
        env: { ...process.env, DATABASE_URL: databaseUrl },
      },
    );
    return stdout;
  } catch (err) {
    throw mapDbError(env, err);
  }
}

/** Traduit les erreurs techniques en messages exploitables dans le wizard. */
function mapDbError(env: DbEnvName, err: unknown): Error {
  const e = err as { stderr?: string; shortMessage?: string; message?: string };
  const stderr = (e.stderr ?? e.message ?? '').trim();
  if (/does not exist in the current database|relation .* does not exist/i.test(stderr)) {
    return new Error(
      `Tables d'audit absentes sur ${env} — migration « sf_task_sync_audit » non déployée sur cet environnement.`,
    );
  }
  const lastLine = stderr.split('\n').filter(Boolean).pop();
  return new Error(lastLine || e.shortMessage || `Échec du rapport sur ${env}.`);
}

/** Isole le JSON dans stdout (tolère un éventuel préfixe non-JSON). */
function extractJson(raw: string): string {
  const trimmed = raw.trim();
  const start = trimmed.search(/[[{]/);
  return start > 0 ? trimmed.slice(start) : trimmed;
}

// --- PROD : docker exec psql en TSV ------------------------------------------

const TAB = '\t';

async function psqlProd(sql: string): Promise<string> {
  const inner = `psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -tAqX -F'${TAB}'`;
  try {
    const { stdout } = await execa(
      'docker',
      ['exec', '-i', PROD_PG_CONTAINER, 'sh', '-c', inner],
      { input: sql, encoding: 'utf8' },
    );
    return stdout;
  } catch (err) {
    throw mapDbError('PROD', err);
  }
}

function sqlHeaders(last: number): string {
  const lim = Math.max(1, Math.floor(last));
  return (
    `SELECT id, trigger, "recoJobId", "productScoreGenerationId", "dataLakeSession", ` +
    `"dryRun", "exhibitorCount", created, updated, unchanged, skipped, ` +
    `to_char("startedAt",'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'), ` +
    `COALESCE(to_char("finishedAt",'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),'') ` +
    `FROM expo_sf_task_sync_run WHERE created > 0 OR updated > 0 ` +
    `ORDER BY "startedAt" DESC LIMIT ${lim};`
  );
}

function sqlItems(runId: string): string {
  return (
    `SELECT "companyName", action, COALESCE(reason,''), COALESCE("sfTaskId",''), ` +
    `COALESCE("ownerEmail",''), COALESCE("statutBefore",''), COALESCE("statutAfter",''), ` +
    `COALESCE("scoreBefore"::text,''), COALESCE("scoreAfter"::text,''), ` +
    `COALESCE("caYBefore"::text,''), COALESCE("caYAfter"::text,''), ` +
    `COALESCE("caYMinus1Before"::text,''), COALESCE("caYMinus1After"::text,''), ` +
    `COALESCE("potentielBefore"::text,''), COALESCE("potentielAfter"::text,''), ` +
    `COALESCE("sfPayload"::text,'') ` +
    `FROM expo_sf_task_sync_run_item WHERE "runId" = '${runId}' ` +
    `ORDER BY action, "companyName";`
  );
}

function parseHeaders(tsv: string): SfRunHeader[] {
  return tsv
    .split('\n')
    .filter((l) => l.length > 0)
    .map((line) => {
      const f = line.split(TAB);
      return {
        id: f[0],
        trigger: f[1],
        recoJobId: f[2] || null,
        productScoreGenerationId: f[3] || null,
        dataLakeSession: f[4],
        dryRun: f[5] === 't',
        exhibitorCount: Number(f[6]),
        created: Number(f[7]),
        updated: Number(f[8]),
        unchanged: Number(f[9]),
        skipped: Number(f[10]),
        startedAt: f[11],
        finishedAt: f[12] || null,
      };
    });
}

function parseItems(tsv: string): SfRunItem[] {
  const num = (s: string): number | null => (s === '' ? null : Number(s));
  const json = (s: string): Record<string, unknown> | null => {
    if (!s) return null;
    try {
      return JSON.parse(s) as Record<string, unknown>;
    } catch {
      return null;
    }
  };
  return tsv
    .split('\n')
    .filter((l) => l.length > 0)
    .map((line) => {
      const f = line.split(TAB);
      return {
        companyName: f[0],
        action: f[1] as SfRunAction,
        reason: f[2] || null,
        sfTaskId: f[3] || null,
        ownerEmail: f[4] || null,
        statutBefore: f[5] || null,
        statutAfter: f[6] || null,
        scoreBefore: num(f[7]),
        scoreAfter: num(f[8]),
        caYBefore: f[9] || null,
        caYAfter: f[10] || null,
        caYMinus1Before: f[11] || null,
        caYMinus1After: f[12] || null,
        potentielBefore: f[13] || null,
        potentielAfter: f[14] || null,
        sfPayload: json(f[15]),
      };
    });
}

// --- API ---------------------------------------------------------------------

/** En-têtes des runs ayant agi (created+updated > 0), du plus récent au plus ancien. */
export async function fetchActedRuns(
  env: DbEnvName,
  last = 50,
): Promise<SfRunHeader[]> {
  if (env === 'PROD') {
    return parseHeaders(await psqlProd(sqlHeaders(last)));
  }
  const out = await runReportNative(env, [
    '--list',
    '--acted',
    '--last',
    String(last),
  ]);
  const parsed = JSON.parse(extractJson(out)) as unknown;
  return Array.isArray(parsed) ? (parsed as SfRunHeader[]) : [];
}

/** Détail (items) d'un run précis. */
export async function fetchRunItems(
  env: DbEnvName,
  runId: string,
): Promise<SfRunItem[]> {
  if (env === 'PROD') {
    return parseItems(await psqlProd(sqlItems(runId)));
  }
  const out = await runReportNative(env, ['--run', runId, '--format', 'json']);
  const parsed = JSON.parse(extractJson(out)) as Array<{ items?: SfRunItem[] }>;
  return parsed[0]?.items ?? [];
}

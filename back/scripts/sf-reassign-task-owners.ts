import 'reflect-metadata';
import 'dotenv/config';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import sql from 'mssql';
import { NestFactory } from '@nestjs/core';
import { parseDatalakeSqlConfig } from '../src/datalake-sql/datalake-sql.config';
import { lookupSalesforceUserIdByEmail } from '../src/datalake-sql/lookup-salesforce-user-id';
import { defaultSessionLabelFromEnv } from '../src/lib/current-datalake-session';
import { isComexposiumCommercialEmail } from '../src/lib/salesperson-upsert';
import { PrismaService } from '../src/prisma/prisma.service';
import { SalesforceCliModule } from '../src/salesforce/salesforce-cli.module';
import {
  isSalesforceId,
  SalesforceService,
} from '../src/salesforce/salesforce.service';
import { isDryRunSfTaskId } from '../src/salesforce/sf-task-dry-run-id';
import {
  buildOwnerRevertPlan,
  computeOwnerEmailPair,
  ownerReassignRowsToCsv,
  reassignSalesforceTaskOwners,
  reportRowsToShare,
  summarizeOwnerReassign,
  type CurrentTaskOwner,
  type OwnerReassignCandidate,
} from '../src/salesforce/sf-task-owner-reassign';

/**
 * Reassigns the `OwnerId` of existing VAS Salesforce tasks created under the pre-#60
 * agency rule (task sent to the secondary salesperson of a Comexposium-owned account).
 *
 * DRY-RUN BY DEFAULT: reads the database and Salesforce, writes only the CSV report.
 * `--apply` writes `OwnerId` (and nothing else) in Salesforce.
 *
 * Order (see knowledge/sf-task-owner-reassign.md):
 *   1. deploy the #60 fix;
 *   2. re-import the exhibitors of the salon (`npm run data:import -- --exhibitors`)
 *      so that `managedByAgency` (the agency badge) is recomputed. The reassignment
 *      itself does not depend on it: the expected owner comes from the owner email;
 *   3. dry-run, check the CSV;
 *   4. `--apply`, share the CSV.
 *
 * Undo: `--revert-from <apply report>` puts every `updated` task of that report back
 * to its former owner, again dry-run by default and `--apply` to write. A task moved
 * by hand since the apply is left alone. No database access in this mode.
 */

function printUsage(): void {
  console.error(
    [
      'Usage:',
      '  npm run task:reassign-owners -- [--session <id>] [--csv <fichier>] [--apply]',
      '  npm run task:reassign-owners -- --revert-from <rapport apply.csv> [--csv <fichier>] [--apply]',
      '',
      'Options:',
      '  --session <id>           Un seul salon (id ExpoSession, ex. sia-2027). Défaut : salons actifs.',
      '  --include-sync-disabled  Inclut les salons dont la synchro Salesforce est désactivée.',
      '  --csv <fichier>          Rapport CSV (défaut : sf-task-owner-reassign-<date>.csv).',
      '  --apply                  Écrit réellement OwnerId dans Salesforce (sinon dry-run).',
      '  --revert-from <fichier>  Annule un --apply : remet chaque tâche « updated » du rapport',
      '                           à son ancien propriétaire (si personne ne l’a modifiée depuis).',
      '  -h, --help               Affiche cette aide',
    ].join('\n'),
  );
}

type Args = {
  apply: boolean;
  session: string | null;
  includeSyncDisabled: boolean;
  csvPath: string;
  revertFrom: string | null;
  help: boolean;
};

const KNOWN_FLAGS = new Set([
  '--apply',
  '--session',
  '--include-sync-disabled',
  '--csv',
  '--revert-from',
  '--help',
  '-h',
]);

function parseArgs(argv: string[]): Args {
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!KNOWN_FLAGS.has(a)) {
      throw new Error(`Option inconnue : ${a} (voir --help)`);
    }
    if (a === '--session' || a === '--csv' || a === '--revert-from') {
      if (!argv[i + 1] || argv[i + 1].startsWith('--')) {
        throw new Error(`${a} attend une valeur`);
      }
      i++;
    }
  }
  const valueOf = (flag: string): string | null => {
    const idx = argv.indexOf(flag);
    return idx !== -1 ? (argv[idx + 1]?.trim() ?? null) : null;
  };
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const revertFrom = valueOf('--revert-from');
  return {
    revertFrom: revertFrom ? resolve(process.cwd(), revertFrom) : null,
    apply: argv.includes('--apply'),
    session: valueOf('--session'),
    includeSyncDisabled: argv.includes('--include-sync-disabled'),
    csvPath: resolve(
      process.cwd(),
      valueOf('--csv') ?? `sf-task-owner-reassign-${stamp}.csv`,
    ),
    help: argv.includes('--help') || argv.includes('-h'),
  };
}

async function createDatalakePool(): Promise<sql.ConnectionPool | null> {
  const cfg = parseDatalakeSqlConfig(process.env);
  if (!cfg) {
    console.error(
      '[reassign] Datalake non configuré : résolution des utilisateurs via SOQL User uniquement.',
    );
    return null;
  }
  const pool = new sql.ConnectionPool(cfg);
  await pool.connect();
  return pool;
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    printUsage();
    return;
  }

  if (args.revertFrom) {
    await runRevert(args, args.revertFrom);
    return;
  }

  // Fail before any Salesforce write if the report cannot be written: after --apply,
  // the CSV is the only list of changed tasks (a rerun shows them as already_ok).
  writeFileSync(args.csvPath, ownerReassignRowsToCsv([]), 'utf8');

  const prisma = new PrismaService();
  await prisma.$connect();
  const app = await NestFactory.createApplicationContext(SalesforceCliModule, {
    logger: false,
  });
  const salesforce = app.get(SalesforceService);
  let lakePool: sql.ConnectionPool | null = null;

  try {
    const sessions = await prisma.expoSession.findMany({
      where: args.session ? { id: args.session } : { isActive: true },
      select: {
        id: true,
        isActive: true,
        sfTaskSyncEnabled: true,
        dataLakeSessionLabel: true,
      },
      orderBy: { id: 'asc' },
    });
    if (args.session && sessions.length === 0) {
      throw new Error(`Salon inconnu : « ${args.session} »`);
    }

    // Per-salon opt-in: a salon that has not agreed to Salesforce task sync is left
    // alone unless the operator says otherwise.
    const inScope = sessions.filter((s) => {
      if (s.sfTaskSyncEnabled || args.includeSyncDisabled) {
        return true;
      }
      console.error(
        `[reassign] « ${s.id} » ignoré : synchro Salesforce désactivée (--include-sync-disabled pour l’inclure).`,
      );
      return false;
    });

    const candidates: OwnerReassignCandidate[] = [];
    for (const s of inScope) {
      const taches = await prisma.tacheSF.findMany({
        where: { exhibitor: { sessionId: s.id } },
        select: {
          sfTaskId: true,
          exhibitor: {
            select: {
              id: true,
              sfAccountId: true,
              companyName: true,
              opportunityOwnerEmail: true,
              salesRepEmail: true,
              managedByAgency: true,
              salesperson: { select: { email: true } },
              secondarySalesperson: { select: { email: true } },
            },
          },
        },
        orderBy: { createdAt: 'asc' },
      });

      // Informational only: the reassignment ignores the stored flag, but a stale flag
      // still shows the agency badge in the app until the salon is re-imported.
      const staleFlags = taches.filter(
        (t) =>
          t.exhibitor.managedByAgency &&
          isComexposiumCommercialEmail(
            t.exhibitor.opportunityOwnerEmail?.trim().toLowerCase() ?? null,
          ),
      ).length;
      if (staleFlags > 0) {
        console.error(
          `[reassign] ⚠️  « ${s.id} » : ${staleFlags} compte(s) Comexposium encore marqué(s) régie. ` +
            'Badge « régie » encore affiché : ré-importer les exposants du salon (la réattribution n’en dépend pas).',
        );
      }

      let count = 0;
      for (const t of taches) {
        if (isDryRunSfTaskId(t.sfTaskId)) {
          continue;
        }
        if (!isSalesforceId(t.sfTaskId)) {
          console.error(
            `[reassign] « ${s.id} » : sfTaskId mal formé ignoré (${t.exhibitor.companyName}).`,
          );
          continue;
        }
        const pair = computeOwnerEmailPair(t.exhibitor);
        if (!pair) {
          continue;
        }
        count++;
        candidates.push({
          ...pair,
          sessionId: s.id,
          dataLakeSessionLabel:
            s.dataLakeSessionLabel?.trim() || defaultSessionLabelFromEnv(),
          exhibitorId: t.exhibitor.id,
          sfAccountId: t.exhibitor.sfAccountId,
          companyName: t.exhibitor.companyName,
          sfTaskId: t.sfTaskId,
        });
      }
      console.error(
        `[reassign] « ${s.id} » : ${taches.length} tâche(s), ${count} à contrôler dans Salesforce.`,
      );
    }

    console.error(
      `[reassign] Mode ${args.apply ? 'APPLY (écriture OwnerId)' : 'DRY-RUN (aucune écriture)'} : ` +
        `${candidates.length} tâche(s) candidate(s).`,
    );

    if (candidates.length > 0) {
      lakePool = await createDatalakePool();
    }
    const pool = lakePool;

    const rows = await reassignSalesforceTaskOwners(
      {
        getTaskOwners: async (ids) => {
          const records = await salesforce.getTaskOwnersByIds(ids);
          return new Map<string, CurrentTaskOwner>(
            records.map((r) => [
              r.Id,
              {
                ownerId: r.OwnerId ?? null,
                ownerName: r.Owner?.Name ?? null,
                ownerEmail: r.Owner?.Email ?? null,
              },
            ]),
          );
        },
        // Same order as task creation: data lake first, then SOQL User.
        resolveUserId: async (email, label) =>
          (pool
            ? await lookupSalesforceUserIdByEmail(pool, email, label)
            : null) ?? (await salesforce.findActiveUserIdByEmail(email)),
        updateTaskOwners: (updates) => salesforce.updateTaskOwners(updates),
      },
      candidates,
      { apply: args.apply, log: (line) => console.error(`[reassign] ${line}`) },
    );

    const summary = summarizeOwnerReassign(rows);
    if (summary.error > 0) {
      process.exitCode = 1;
    }
    const shared = reportRowsToShare(rows);
    const csv = ownerReassignRowsToCsv(shared);
    try {
      writeFileSync(args.csvPath, csv, 'utf8');
    } catch (error) {
      // Last resort: never lose the list of changed tasks.
      process.exitCode = 1;
      console.error(
        `[reassign] Écriture du CSV impossible (${error instanceof Error ? error.message : String(error)}), rapport sur stdout :`,
      );
      console.log(csv);
    }
    console.error(
      `[reassign] Rapport CSV (${shared.length} ligne(s)) → ${args.csvPath}`,
    );
    console.log(
      JSON.stringify(
        {
          apply: args.apply,
          sessions: inScope.map((s) => s.id),
          candidates: candidates.length,
          summary,
          csv: args.csvPath,
        },
        null,
        2,
      ),
    );
  } finally {
    if (lakePool) {
      await lakePool.close();
    }
    await prisma.$disconnect();
    await app.close();
  }
}

/** `--revert-from`: undo an `--apply` run from its report, Salesforce only. */
async function runRevert(args: Args, reportPath: string): Promise<void> {
  if (args.session || args.includeSyncDisabled) {
    throw new Error(
      '--revert-from rejoue un rapport : --session et --include-sync-disabled ne s’appliquent pas.',
    );
  }
  if (reportPath === args.csvPath) {
    throw new Error(
      '--csv doit être un autre fichier que le rapport à annuler (il serait écrasé).',
    );
  }
  const plan = buildOwnerRevertPlan(
    readFileSync(reportPath, 'utf8'),
    isSalesforceId,
  );
  // Same guarantee as a normal run: the report exists before any write.
  writeFileSync(args.csvPath, ownerReassignRowsToCsv([]), 'utf8');
  console.error(
    `[revert] ${plan.candidates.length} tâche(s) à remettre à leur ancien propriétaire ` +
      `(${plan.ignored} ligne(s) du rapport ignorée(s) : non « updated » ou ids invalides).`,
  );
  console.error(
    `[revert] Mode ${args.apply ? 'APPLY (écriture OwnerId)' : 'DRY-RUN (aucune écriture)'}.`,
  );

  const app = await NestFactory.createApplicationContext(SalesforceCliModule, {
    logger: false,
  });
  const salesforce = app.get(SalesforceService);
  try {
    const rows = await reassignSalesforceTaskOwners(
      {
        getTaskOwners: async (ids) => {
          const records = await salesforce.getTaskOwnersByIds(ids);
          return new Map<string, CurrentTaskOwner>(
            records.map((r) => [
              r.Id,
              {
                ownerId: r.OwnerId ?? null,
                ownerName: r.Owner?.Name ?? null,
                ownerEmail: r.Owner?.Email ?? null,
              },
            ]),
          );
        },
        resolveUserId: (key) => Promise.resolve(plan.userIds.get(key) ?? null),
        updateTaskOwners: (updates) => salesforce.updateTaskOwners(updates),
      },
      plan.candidates,
      { apply: args.apply, log: (line) => console.error(`[revert] ${line}`) },
    );
    const summary = summarizeOwnerReassign(rows);
    if (summary.error > 0) {
      process.exitCode = 1;
    }
    const csv = ownerReassignRowsToCsv(reportRowsToShare(rows));
    try {
      writeFileSync(args.csvPath, csv, 'utf8');
    } catch (error) {
      process.exitCode = 1;
      console.error(
        `[revert] Écriture du CSV impossible (${error instanceof Error ? error.message : String(error)}), rapport sur stdout :`,
      );
      console.log(csv);
    }
    console.log(
      JSON.stringify(
        {
          revert: true,
          apply: args.apply,
          source: reportPath,
          candidates: plan.candidates.length,
          summary,
          csv: args.csvPath,
        },
        null,
        2,
      ),
    );
  } finally {
    await app.close();
  }
}

void main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});

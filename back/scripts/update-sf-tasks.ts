import 'reflect-metadata';
import 'dotenv/config';
import sql from 'mssql';
import { NestFactory } from '@nestjs/core';
import { ExhibitorCatalogService } from '../src/graphql-api/exhibitor-catalog.service';
import { ExhibitorScoredProductService } from '../src/graphql-api/exhibitor-scored-product.service';
import { parseDatalakeSqlConfig } from '../src/datalake-sql/datalake-sql.config';
import { lookupSalesforceAccountIdByCompanyName } from '../src/datalake-sql/lookup-salesforce-account-id';
import { lookupSalesforceOpportunityIdByCompanyName } from '../src/datalake-sql/lookup-salesforce-opportunity-id';
import { lookupSalesforceUserIdByEmail } from '../src/datalake-sql/lookup-salesforce-user-id';
import { PrismaService } from '../src/prisma/prisma.service';
import { SalesforceCliModule } from '../src/salesforce/salesforce-cli.module';
import { SalesforceService } from '../src/salesforce/salesforce.service';
import { createConsoleSfTasksLifecycleLogger } from '../src/salesforce/sf-tasks-lifecycle-logger';
import { updateSFTasksLifecycle } from '../src/salesforce/sf-tasks.service';
import { persistSfTaskSyncRun } from '../src/salesforce/persist-sf-task-sync-run';
import { isSfTaskSyncEnabledForSession } from '../src/salesforce/sf-task-sync-permission';
import { getLatestProductScoreGenerationId } from '../src/recommendations/product-score-generation.repository';
import { defaultSessionIdFromEnv } from '../src/lib/current-datalake-session';
import { slugifySession } from '../src/lib/data-paths';

function printUsage(): void {
  console.error(
    [
      'Usage:',
      '  npm run task:update-sf',
      '  npm run task:update-sf -- "<NOM EXPOSANT>"',
      '',
      'Options:',
      '  --dry-run              Pas d’appel Salesforce ; TacheSF en base avec sfTaskId 00TDRYRUN_*',
      '  --session "..."        Session datalake (défaut: COMEXPOSIUM_CURRENT_SESSION)',
      '  --force                Passe outre le drapeau de synchro du salon (opt-in /manage-sessions)',
      '  -h, --help             Affiche cette aide',
      '',
      'Sans nom d’exposant : cycle de vie pour tous les exposants éligibles.',
    ].join('\n'),
  );
}

function parseArgs(argv: string[]): {
  exhibitorCompanyName: string | null;
  dryRun: boolean;
  session: string | undefined;
  force: boolean;
  help: boolean;
} {
  if (argv.includes('--help') || argv.includes('-h')) {
    return {
      exhibitorCompanyName: null,
      dryRun: false,
      session: undefined,
      force: false,
      help: true,
    };
  }

  const dryRun = argv.includes('--dry-run');
  const force = argv.includes('--force');
  let session: string | undefined;
  const sessionIdx = argv.indexOf('--session');
  if (sessionIdx !== -1 && argv[sessionIdx + 1]) {
    session = argv[sessionIdx + 1];
  }

  const positionals = argv.filter(
    (a, i) =>
      a !== '--dry-run' &&
      a !== '--force' &&
      a !== '--session' &&
      (sessionIdx === -1 || i !== sessionIdx + 1),
  );

  return {
    exhibitorCompanyName: positionals[0]?.trim() || null,
    dryRun,
    session,
    force,
    help: false,
  };
}

async function createDatalakePool(): Promise<sql.ConnectionPool> {
  const cfg = parseDatalakeSqlConfig(process.env);
  if (!cfg) {
    throw new Error(
      'Connexion Azure SQL DataLake non configurée (DATALAKE_SQL_SERVER, DATALAKE_SQL_DATABASE, DATALAKE_SQL_USER, DATALAKE_SQL_PASSWORD)',
    );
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

  const app = await NestFactory.createApplicationContext(SalesforceCliModule, {
    logger: false,
  });
  const salesforce = app.get(SalesforceService);
  const prisma = new PrismaService();
  await prisma.$connect();

  let lakePool: sql.ConnectionPool | null = null;
  if (!args.dryRun) {
    lakePool = await createDatalakePool();
  }

  const exhibitors = new ExhibitorCatalogService(prisma);
  const scored = new ExhibitorScoredProductService(prisma);
  const datalake = {
    getSalesforceUserIdByEmail: async (email: string, s: string) => {
      if (!lakePool) {
        return null;
      }
      return lookupSalesforceUserIdByEmail(lakePool, email, s);
    },
    getSalesforceAccountIdByCompanyName: async (
      companyName: string,
      s: string,
    ) => {
      if (!lakePool) {
        return null;
      }
      return lookupSalesforceAccountIdByCompanyName(lakePool, companyName, s);
    },
    getSalesforceOpportunityIdByCompanyName: async (
      companyName: string,
      s: string,
    ) => {
      if (!lakePool) {
        return null;
      }
      return lookupSalesforceOpportunityIdByCompanyName(
        lakePool,
        companyName,
        s,
      );
    },
  };

  try {
    const startedAt = new Date();
    const sessionId = args.session?.trim()
      ? slugifySession(args.session.trim())
      : defaultSessionIdFromEnv();

    // Même autorisation que la synchro applicative : la CLI ne doit pas être un chemin
    // détourné pour pousser sur un salon qui n'a pas donné son accord. `--force` reste
    // possible pour une intervention délibérée, mais elle est alors explicite et loguée.
    if (
      !args.dryRun &&
      !(await isSfTaskSyncEnabledForSession(prisma, sessionId))
    ) {
      if (!args.force) {
        throw new Error(
          `Synchronisation Salesforce désactivée pour le salon « ${sessionId} ». ` +
            'Activer la synchro depuis « Gérer les sessions », ou relancer avec --force.',
        );
      }
      console.error(
        `[sf-tasks] ⚠️  --force : synchro désactivée pour « ${sessionId} », on pousse quand même.`,
      );
    }

    const result = await updateSFTasksLifecycle(
      {
        prisma,
        exhibitors,
        scored,
        datalake,
        salesforce: {
          getTask: (id) => salesforce.getTask(id),
          updateTask: (id, patch) => salesforce.updateTask(id, patch),
        },
      },
      {
        exhibitorCompanyName: args.exhibitorCompanyName,
        sessionId,
        dryRun: args.dryRun,
        logger: createConsoleSfTasksLifecycleLogger(),
      },
    );

    // Journal d'audit a posteriori (même table que l'auto-sync).
    const generationId = await getLatestProductScoreGenerationId(
      prisma,
      sessionId,
    );
    const runId = await persistSfTaskSyncRun(
      prisma,
      {
        trigger: 'CLI',
        productScoreGenerationId: generationId,
        sessionId,
        dryRun: args.dryRun,
        startedAt,
      },
      result,
    );
    if (runId) {
      console.log(`[sf-tasks] journal persisté : SfTaskSyncRun ${runId}`);
    }

    console.log(JSON.stringify(result, null, 2));
  } finally {
    if (lakePool) {
      await lakePool.close();
    }
    await prisma.$disconnect();
    await app.close();
  }
}

void main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});

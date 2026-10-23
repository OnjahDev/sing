import 'dotenv/config';
import sql from 'mssql';
import { ExhibitorCatalogService } from '../src/graphql-api/exhibitor-catalog.service';
import { ExhibitorScoredProductService } from '../src/graphql-api/exhibitor-scored-product.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { parseDatalakeSqlConfig } from '../src/datalake-sql/datalake-sql.config';
import { lookupSalesforceAccountIdByCompanyName } from '../src/datalake-sql/lookup-salesforce-account-id';
import { lookupSalesforceOpportunityIdByCompanyName } from '../src/datalake-sql/lookup-salesforce-opportunity-id';
import { lookupSalesforceUserIdByEmail } from '../src/datalake-sql/lookup-salesforce-user-id';
import { createRichSalesforceTask } from '../src/salesforce/create-rich-salesforce-task';

function printUsage(): void {
  console.error(
    [
      'Usage:',
      '  npm run task:create-rich -- "<NOM EXPOSANT>" "<email commercial>"',
      '',
      'Options:',
      '  --dry-run              Affiche le JSON sans créer la Task Salesforce',
      '  --force                Crée même si SF_TASK_SYNC_DRY_RUN est actif (staging → org de PRODUCTION)',
      '  --locale fr|en         Locale de la description (défaut: fr)',
      '  --session "..."        Session datalake (défaut: COMEXPOSIUM_CURRENT_SESSION)',
    ].join('\n'),
  );
}

function parseArgs(argv: string[]): {
  exhibitorName: string;
  salesRepEmail: string;
  dryRun: boolean;
  force: boolean;
  locale: 'fr' | 'en';
  session: string | undefined;
} {
  const dryRun = argv.includes('--dry-run');
  const force = argv.includes('--force');
  let locale: 'fr' | 'en' = 'fr';
  const localeIdx = argv.indexOf('--locale');
  if (localeIdx !== -1 && argv[localeIdx + 1]) {
    const v = argv[localeIdx + 1];
    if (v === 'en' || v === 'fr') {
      locale = v;
    } else {
      throw new Error('--locale doit être fr ou en');
    }
  }
  let session: string | undefined;
  const sessionIdx = argv.indexOf('--session');
  if (sessionIdx !== -1 && argv[sessionIdx + 1]) {
    session = argv[sessionIdx + 1];
  }

  const positionals = argv.filter(
    (a, i) =>
      a !== '--dry-run' &&
      a !== '--force' &&
      a !== '--locale' &&
      a !== '--session' &&
      (localeIdx === -1 || i !== localeIdx + 1) &&
      (sessionIdx === -1 || i !== sessionIdx + 1),
  );

  if (positionals.length < 2) {
    printUsage();
    process.exit(1);
  }

  return {
    exhibitorName: positionals[0],
    salesRepEmail: positionals[1],
    dryRun,
    force,
    locale,
    session,
  };
}

function createPrisma(): PrismaService {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL manquant');
  }
  return new PrismaService();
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

  // Commande humaine ponctuelle : `--force` lève le dry-run pour ce seul processus.
  // Bruyant à dessein — sur staging, l'org visée est celle de production.
  if (args.force) {
    console.error(
      '⚠️  --force : dry-run levé pour cette commande. La tâche sera réellement ' +
        'créée dans l’org Salesforce configurée.',
    );
    process.env.SF_TASK_SYNC_DRY_RUN = 'false';
  }

  const prisma = createPrisma();
  await prisma.$connect();
  const lakePool = await createDatalakePool();

  const exhibitors = new ExhibitorCatalogService(prisma);
  const scored = new ExhibitorScoredProductService(prisma);
  const datalake = {
    getSalesforceUserIdByEmail: (email: string, s: string) =>
      lookupSalesforceUserIdByEmail(lakePool, email, s),
    getSalesforceAccountIdByCompanyName: (companyName: string, s: string) =>
      lookupSalesforceAccountIdByCompanyName(lakePool, companyName, s),
    getSalesforceOpportunityIdByCompanyName: (companyName: string, s: string) =>
      lookupSalesforceOpportunityIdByCompanyName(lakePool, companyName, s),
  };

  try {
    const result = await createRichSalesforceTask(
      {
        exhibitors,
        scored,
        datalake,
        loadExhibitorPrio: (companyName, sessionId) =>
          prisma.exhibitorPrio.findFirst({
            where: {
              sessionId: sessionId.trim(),
              companyName: companyName.trim(),
            },
          }),
      },
      {
        exhibitorCompanyName: args.exhibitorName,
        salesRepEmail: args.salesRepEmail,
        dryRun: args.dryRun,
        locale: args.locale,
        dataLakeSession: args.session,
      },
    );
    console.log(JSON.stringify(result, null, 2));
  } finally {
    await lakePool.close();
    await prisma.$disconnect();
  }
}

void main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});

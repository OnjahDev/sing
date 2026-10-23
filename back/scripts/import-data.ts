import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { defaultSessionIdFromEnv } from '../src/lib/current-datalake-session';
import {
  getDataAnalysesDir,
  getDataGeneratedDir,
  getImportReportsDir,
} from '../src/lib/data-paths';
import {
  DEFAULT_VAS_FIDELITY_CSV,
  DEFAULT_VAS_PRODUCT_CSV,
  defaultVasAnalysisCsvPaths,
  defaultVasAnalysisSession,
  importVasAnalysisFromCsv,
} from './lib/vas-analysis-csv-import';
import { ImportReport } from '../src/lib/import-report';
import { importGeneratedCatalogFromCsv } from '../src/data-import/generated-catalog-import';
import { importExhibitorsCibleFromCsv } from '../src/data-import/exhibitors-cible-import';
import {
  enrichExhibitorsKlipsoGuids,
  enrichProductsKlipsoQteMaxi,
  enrichSessionKlipsoContext,
} from '../src/data-import/klipso-guid-enrichment';
import {
  createDatalakeQueryRunner,
  type DatalakeQueryRunner,
} from '../src/datalake-sql/create-datalake-query-runner';
import { importPrioExposantsFromCsv } from '../src/data-import/prio-exposants-import';
import { importMarketingCodePredictionsFromCsv } from './lib/marketing-code-predictions-import';
import { importExhibitorRecommendationsFromCsv } from '../src/data-import/recommendations-import';
import { importProductGroupsFromSessionCache } from './lib/import-product-groups-from-session';
import { syncProductGroupsFromRecommendations } from './lib/sync-product-groups-from-recommendations';
import {
  findLatestGeneration,
  findLatestExposantsCibleCsv,
  bootstrapGeneration,
  type GenerationPaths,
} from './lib/reco-generation';

type Args = {
  dryRun: boolean;
  catalog: boolean;
  withBootstrap: boolean;
  groups: boolean;
  exhibitors: boolean;
  recoProduits: boolean;
  vasAnalysis: boolean;
  codeMarketingPredictions: boolean;
};

function parseArgs(argv: string[]): Args {
  const dryRun = argv.includes('--dry-run');
  const hasScopeFlag =
    argv.includes('--catalog') ||
    argv.includes('--exhibitors') ||
    argv.includes('--reco-produits') ||
    argv.includes('--groups') ||
    argv.includes('--vas-analysis') ||
    argv.includes('--code-marketing-predictions') ||
    argv.includes('--all');
  const catalog =
    !hasScopeFlag || argv.includes('--all') || argv.includes('--catalog');
  const exhibitors =
    !hasScopeFlag || argv.includes('--all') || argv.includes('--exhibitors');
  const groups =
    !hasScopeFlag ||
    argv.includes('--all') ||
    argv.includes('--groups') ||
    argv.includes('--catalog');
  const recoProduits =
    !hasScopeFlag || argv.includes('--all') || argv.includes('--reco-produits');
  const vasAnalysis =
    !hasScopeFlag || argv.includes('--all') || argv.includes('--vas-analysis');
  const codeMarketingPredictions =
    !hasScopeFlag ||
    argv.includes('--all') ||
    argv.includes('--code-marketing-predictions');
  const withBootstrap = argv.includes('--with-bootstrap');
  return {
    dryRun,
    catalog,
    withBootstrap,
    groups,
    exhibitors,
    recoProduits,
    vasAnalysis,
    codeMarketingPredictions,
  };
}

function createPrisma(): PrismaClient {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error('DATABASE_URL manquant');
  }
  return new PrismaClient({ adapter: new PrismaPg(url) });
}

/** Wrapper CLI : lit `COMEXPOSIUM_GENERATED_CATALOG_CSV` puis délègue à l'import partagé. */
async function importGeneratedCatalog(
  prisma: PrismaClient,
  dryRun: boolean,
  report: ImportReport,
): Promise<void> {
  const csvPath = process.env.COMEXPOSIUM_GENERATED_CATALOG_CSV?.trim();
  if (!csvPath) {
    throw new Error(
      'Catalogue généré requis (COMEXPOSIUM_GENERATED_CATALOG_CSV) — ' +
        'lancez `npm run data:reco` ou passez `--with-bootstrap`.',
    );
  }
  await importGeneratedCatalogFromCsv(prisma, dryRun, report, csvPath);
}

async function importExhibitorsFromCsv(
  prisma: PrismaClient,
  dryRun: boolean,
  report: ImportReport,
): Promise<void> {
  const cibleCsv = findLatestExposantsCibleCsv();
  if (!cibleCsv) {
    throw new Error(
      'exposants_cible.csv introuvable — lancez `npm run data:reco` ou passez `--with-bootstrap`.',
    );
  }
  console.log(
    `Import exposants : génération vas_recommender (${path.basename(cibleCsv)})`,
  );
  await importExhibitorsCibleFromCsv(prisma, dryRun, report, cibleCsv);
}

async function importVasAnalysisCsvStep(
  prisma: PrismaClient,
  dryRun: boolean,
): Promise<void> {
  const paths = defaultVasAnalysisCsvPaths();
  if (
    !fs.existsSync(paths.productCsvPath) ||
    !fs.existsSync(paths.fidelityCsvPath)
  ) {
    console.warn(
      `[warn] analyses VAS : import ignoré (fichiers absents — attendus : ${DEFAULT_VAS_PRODUCT_CSV}, ${DEFAULT_VAS_FIDELITY_CSV} dans ${getDataAnalysesDir()} ; override COMEXPOSIUM_DATA_ANALYSES_DIR ou régénérer les CSV).`,
    );
    return;
  }
  await importVasAnalysisFromCsv(prisma, {
    dryRun,
    sessionId: defaultVasAnalysisSession(),
    paths,
  });
}

/**
 * Résout les inputs reco/prio/catalogue : env explicite (ex. injecté par data:reco) >
 * dernière génération vas_recommender > (--with-bootstrap → déclenche une génération).
 * Injecte les chemins dans process.env sans écraser un env explicite.
 */
async function resolveGenerationInputs(args: Args): Promise<void> {
  if (!process.env.COMEXPOSIUM_RECO_PRODUITS_CSV?.trim()) {
    let gen: GenerationPaths | null = findLatestGeneration();
    if (gen) {
      console.log(`Inputs reco : dernière génération ${gen.id}`);
    } else if (args.withBootstrap) {
      console.log(
        'Aucune génération disponible — --with-bootstrap : déclenchement vas_recommender…',
      );
      gen = await bootstrapGeneration((m) => console.log(`  ${m}`));
      console.log(`Génération bootstrap : ${gen.id}`);
    }
    if (gen) {
      process.env.COMEXPOSIUM_RECO_PRODUITS_CSV ||= gen.recommendations;
      process.env.COMEXPOSIUM_PRIO_EXPOSANTS_CSV ||= gen.priorisation;
      process.env.COMEXPOSIUM_GENERATED_CATALOG_CSV ||= gen.catalogue;
    }
  }

  if (args.catalog && !process.env.COMEXPOSIUM_GENERATED_CATALOG_CSV?.trim()) {
    throw new Error(
      'Catalogue généré introuvable — lancez `npm run data:reco` ou passez `--with-bootstrap`.',
    );
  }
}

/**
 * Ouvre un runner datalake le temps d'une étape d'enrichissement, puis le ferme.
 * Absence de configuration `DATALAKE_SQL_*` → étape simplement ignorée.
 */
async function withDatalakeRunner(
  run: (runner: DatalakeQueryRunner) => Promise<void>,
): Promise<void> {
  const runner = await createDatalakeQueryRunner();
  if (!runner) {
    console.warn(
      '[warn] Enrichissement Klipso ignoré (DATALAKE_SQL_* non configuré).',
    );
    return;
  }
  try {
    await run(runner);
  } finally {
    await runner.close();
  }
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  // Fail before any read or write when COMEXPOSIUM_DATA_GENERATED_DIR targets another salon.
  getDataGeneratedDir();
  await resolveGenerationInputs(args);
  const prisma = createPrisma();
  const report = new ImportReport();
  try {
    if (args.catalog) {
      // Devise du salon résolue avant l'import : `Product.currency` la reprend.
      if (!args.dryRun) {
        await withDatalakeRunner(async (runner) => {
          await enrichSessionKlipsoContext(
            prisma,
            runner,
            defaultSessionIdFromEnv(),
          );
        });
      }
      await importGeneratedCatalog(prisma, args.dryRun, report);
      if (!args.dryRun) {
        await withDatalakeRunner(async (runner) => {
          const updated = await enrichProductsKlipsoQteMaxi(
            prisma,
            runner,
            defaultSessionIdFromEnv(),
          );
          console.log(
            `Quantités maximales Klipso : ${updated} produit(s) mis à jour (QteMaxi).`,
          );
        });
      }
    }
    if (args.groups) {
      const sessionId = defaultSessionIdFromEnv();
      const fromCache = await importProductGroupsFromSessionCache(prisma, {
        sessionId,
        dryRun: args.dryRun,
        acceptAll: true,
        onLog: (msg) => console.log(msg),
      });
      if (fromCache.source === 'session-cache') {
        console.log(
          `Groupes produits : ${fromCache.imported} importé(s) depuis caches session ${sessionId}`,
        );
      } else {
        const recoPath = process.env.COMEXPOSIUM_RECO_PRODUITS_CSV?.trim();
        if (!recoPath) {
          console.warn(
            '[warn] Groupes produits : aucun cache session ni génération reco — import groupes ignoré.',
          );
        } else {
          console.warn(
            `[warn] Fallback déprécié : import groupes depuis ${recoPath} (préférer data:provision-session).`,
          );
          const groups = await syncProductGroupsFromRecommendations(prisma, {
            recommendationsPath: recoPath,
            dryRun: args.dryRun,
            acceptAll: true,
            mock: process.env.LLM_MODE === 'MOCK',
            sessionId,
          });
          console.log(
            `Groupes produits : ${groups.imported} importé(s) depuis ${recoPath}`,
          );
        }
      }
    }
    if (args.exhibitors) {
      await importExhibitorsFromCsv(prisma, args.dryRun, report);
      await importPrioExposantsFromCsv(prisma, args.dryRun, report);
      if (!args.dryRun) {
        await withDatalakeRunner(async (runner) => {
          const sessionId = defaultSessionIdFromEnv();
          await enrichSessionKlipsoContext(prisma, runner, sessionId);
          const enriched = await enrichExhibitorsKlipsoGuids(
            prisma,
            runner,
            sessionId,
          );
          console.log(
            `Klipso GUIDs : ${enriched} exposant(s) enrichi(s) (repli datalake — préférer les colonnes CSV du recommender).`,
          );
        });
      }
    }
    if (args.vasAnalysis) {
      await importVasAnalysisCsvStep(prisma, args.dryRun);
    }
    if (args.recoProduits) {
      await importExhibitorRecommendationsFromCsv(prisma, args.dryRun, report);
    }
    if (args.codeMarketingPredictions) {
      await importMarketingCodePredictionsFromCsv(prisma, args.dryRun, report);
    }
  } finally {
    await prisma.$disconnect();
  }

  const reportPath = report.writeIfAny(getImportReportsDir());
  if (reportPath) {
    console.warn(
      `⚠ ${report.errorCount()} erreurs collectées — rapport : ${reportPath}`,
    );
    console.warn(
      'Import terminé : ces lignes ont été ignorées, le reste est importé. ' +
        'Code de sortie 2 : les « npm error » qui suivent ne signalent pas un échec.',
    );
    process.exitCode = 2;
  }
}

void main().catch((e) => {
  console.error(e);
  console.error(
    'Import interrompu (code de sortie 1) : les étapes affichées « OK » ci-dessus sont écrites, les suivantes non.',
  );
  process.exit(1);
});

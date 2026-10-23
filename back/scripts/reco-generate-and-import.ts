/**
 * Orchestrateur local : déclenche le moteur vas_recommender, attend la fin du job,
 * puis lance `data:import` en pointant sur les CSV de la **génération** produite.
 *
 * Flux (pas de webhook : on poll le statut) :
 *   1. POST {VAS_RECOMMENDER_URL}/jobs       (défaut http://127.0.0.1:8001, sans callback)
 *   2. poll GET /jobs/{id} jusqu'à DONE/ERROR
 *   3. injecte COMEXPOSIUM_{RECO_PRODUITS,PRIO_EXPOSANTS,GENERATED_CATALOG}_CSV
 *      depuis les chemins renvoyés par le job
 *   4. spawn `npm run data:import -- <args forwardés>` avec cet env augmenté
 *
 * Usage :
 *   npm run data:reco                         # génère puis import (scope par défaut de data:import)
 *   npm run data:reco -- --reco-produits      # génère puis n'importe que les recommandations
 *   npm run data:reco -- --dry-run --exhibitors
 *   npm run data:reco -- --no-import          # génère seulement, log les chemins
 *   npm run data:reco -- --url http://127.0.0.1:8100   # autre port
 */
import 'dotenv/config';
import { spawnSync } from 'node:child_process';
import {
  triggerViaHttp,
  EngineUnreachableError,
  DEFAULT_RECOMMENDER_URL,
} from './lib/reco-generation';

type Options = { url: string; runImport: boolean; importArgs: string[] };

function parseArgs(argv: string[]): Options {
  let url = process.env.VAS_RECOMMENDER_URL?.trim() || DEFAULT_RECOMMENDER_URL;
  let runImport = true;
  const importArgs: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--url') {
      url = argv[++i] ?? url;
    } else if (a === '--no-import') {
      runImport = false;
    } else {
      importArgs.push(a); // forwardé tel quel à data:import
    }
  }
  return { url: url.replace(/\/+$/, ''), runImport, importArgs };
}

async function main(): Promise<void> {
  const { url, runImport, importArgs } = parseArgs(process.argv.slice(2));

  console.log(`▶ Déclenchement du moteur : ${url}/jobs`);
  let gen;
  try {
    gen = await triggerViaHttp(url, (m) => console.log(m));
  } catch (e) {
    if (e instanceof EngineUnreachableError) {
      console.error(
        `✗ ${e.message}\n` +
          `  Démarre-le d'abord : (cd ../vas_recommender && poetry run vas_recommender serve --port 8001)\n` +
          `  ou pointe une autre URL : npm run data:reco -- --url <url>`,
      );
      process.exit(1);
    }
    throw e;
  }

  console.log(`✓ Génération ${gen.id} terminée :`);
  console.log(`    recommandations : ${gen.recommendations || '(absent)'}`);
  console.log(`    priorisation    : ${gen.priorisation || '(absent)'}`);
  console.log(`    catalogue       : ${gen.catalogue || '(absent)'}`);

  if (!runImport) {
    console.log('▶ --no-import : génération seule, import non lancé.');
    return;
  }

  // Injecte les chemins de la génération comme inputs de data:import.
  const env = { ...process.env };
  if (gen.recommendations)
    env.COMEXPOSIUM_RECO_PRODUITS_CSV = gen.recommendations;
  if (gen.priorisation) env.COMEXPOSIUM_PRIO_EXPOSANTS_CSV = gen.priorisation;
  if (gen.catalogue) env.COMEXPOSIUM_GENERATED_CATALOG_CSV = gen.catalogue;

  console.log(`▶ data:import ${importArgs.join(' ')}`.trim());
  const result = spawnSync('npm', ['run', 'data:import', '--', ...importArgs], {
    stdio: 'inherit',
    env,
  });
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

void main().catch((e) => {
  console.error(e);
  process.exit(1);
});

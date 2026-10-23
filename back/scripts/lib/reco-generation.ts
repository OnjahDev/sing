/**
 * Liaison back → moteur vas_recommender : localisation de la dernière génération sur disque
 * et déclenchement d'une génération (HTTP service, fallback CLI poetry).
 *
 * Partagé par `reco-generate-and-import.ts` (orchestrateur) et `import-data.ts` (--with-bootstrap).
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { getDataGeneratedDir } from '../../src/lib/data-paths';

export type GenerationPaths = {
  id: string;
  recommendations: string;
  priorisation: string;
  catalogue: string;
  exposantsCible: string;
};

export const DEFAULT_RECOMMENDER_URL = 'http://127.0.0.1:8001';
/** Id de génération horodaté (cf. vas_recommender/generations.py). */
const GENERATION_ID_RE = /^\d{8}T\d{6}Z-[0-9a-f]{6}$/;
const POLL_INTERVAL_MS = 2000;
const POLL_TIMEOUT_MS = 30 * 60 * 1000;

type Logger = (msg: string) => void;
const noop: Logger = () => {};

export { getDataGeneratedDir } from '../../src/lib/data-paths';

function generationPaths(dir: string, id: string): GenerationPaths {
  const interimDir = path.join(dir, id, 'interim');
  return {
    id,
    recommendations: path.join(dir, id, 'processed', 'recommendations.csv'),
    priorisation: path.join(dir, id, 'processed', 'priorisation.csv'),
    catalogue: path.join(interimDir, 'catalogue_vas_26.csv'),
    exposantsCible: path.join(interimDir, 'exposants_cible.csv'),
  };
}

/** Dernier `exposants_cible.csv` d'une génération vas_recommender exploitable. */
export function findLatestExposantsCibleCsv(): string | null {
  const gen = findLatestGeneration();
  if (!gen) {
    return null;
  }
  return fs.existsSync(gen.exposantsCible) ? gen.exposantsCible : null;
}

/**
 * Dernière génération (id horodaté → tri lexical décroissant) dont les recommandations
 * existent. `null` si aucune génération exploitable.
 */
export function findLatestGeneration(): GenerationPaths | null {
  const dir = getDataGeneratedDir();
  if (!fs.existsSync(dir)) return null;
  const ids = fs
    .readdirSync(dir)
    .filter(
      (n) =>
        GENERATION_ID_RE.test(n) &&
        fs.statSync(path.join(dir, n)).isDirectory(),
    )
    .sort()
    .reverse();
  for (const id of ids) {
    const paths = generationPaths(dir, id);
    if (fs.existsSync(paths.recommendations)) return paths;
  }
  return null;
}

const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

type EngineJob = {
  id: string;
  status: 'PENDING' | 'RUNNING' | 'DONE' | 'ERROR';
  phase?: string | null;
  percent?: number | null;
  error?: string | null;
  recommendations_path?: string | null;
  priorisation_path?: string | null;
  catalogue_path?: string | null;
};

/** Erreur de connexion au service (vs erreur métier du job) → autorise le fallback CLI. */
export class EngineUnreachableError extends Error {}

/**
 * Déclenche une génération via le service HTTP : POST /jobs (sans callback) puis poll
 * jusqu'à DONE/ERROR. Lève {@link EngineUnreachableError} si le POST échoue (service down).
 */
export async function triggerViaHttp(
  url: string,
  log: Logger = noop,
): Promise<GenerationPaths> {
  const base = url.replace(/\/+$/, '');
  let submitted: EngineJob;
  try {
    const res = await fetch(`${base}/jobs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ref: 'data:import' }),
    });
    if (!res.ok) throw new Error(`POST /jobs → HTTP ${res.status}`);
    submitted = (await res.json()) as EngineJob;
  } catch (e) {
    throw new EngineUnreachableError(
      `Service ${base} injoignable : ${String(e)}`,
    );
  }

  log(`Job ${submitted.id} enfilé — attente…`);
  const deadline = Date.now() + POLL_TIMEOUT_MS;
  let lastPhase = '';
  for (;;) {
    const res = await fetch(`${base}/jobs/${submitted.id}`);
    if (!res.ok)
      throw new Error(`GET /jobs/${submitted.id} → HTTP ${res.status}`);
    const job = (await res.json()) as EngineJob;
    const phase = `${job.phase ?? '?'} ${job.percent ?? 0}%`;
    if (phase !== lastPhase) {
      log(`  … ${job.status} — ${phase}`);
      lastPhase = phase;
    }
    if (job.status === 'DONE') {
      const paths = generationPaths(getDataGeneratedDir(), job.id);
      return {
        id: job.id,
        recommendations: job.recommendations_path ?? paths.recommendations,
        priorisation: job.priorisation_path ?? paths.priorisation,
        catalogue: job.catalogue_path ?? paths.catalogue,
        exposantsCible: paths.exposantsCible,
      };
    }
    if (job.status === 'ERROR') {
      throw new Error(`Job ${job.id} en erreur : ${job.error ?? 'inconnue'}`);
    }
    if (Date.now() > deadline) {
      throw new Error(`Timeout : job ${job.id} toujours ${job.status}`);
    }
    await sleep(POLL_INTERVAL_MS);
  }
}

/** Répertoire du package vas_recommender (défaut ../vas_recommender depuis back/). */
function getRecommenderDir(): string {
  const fromEnv = process.env.COMEXPOSIUM_RECOMMENDER_DIR;
  if (fromEnv?.trim()) return path.resolve(fromEnv);
  return path.resolve(process.cwd(), '..', 'vas_recommender');
}

/**
 * Déclenche une génération via la CLI one-shot (`poetry run vas_recommender run`) puis
 * résout la dernière génération produite. Nécessite Python/poetry (dev local).
 */
export function triggerViaCli(log: Logger = noop): GenerationPaths {
  const cwd = getRecommenderDir();
  log(`CLI : poetry run vas_recommender run (cwd=${cwd})`);
  const res = spawnSync('poetry', ['run', 'vas_recommender', 'run'], {
    cwd,
    stdio: 'inherit',
  });
  if (res.error) {
    throw new Error(`Échec CLI vas_recommender : ${String(res.error)}`);
  }
  if (res.status !== 0) {
    throw new Error(`vas_recommender run a échoué (exit ${res.status})`);
  }
  const gen = findLatestGeneration();
  if (!gen) {
    throw new Error(
      `Aucune génération trouvée après la CLI (${getDataGeneratedDir()}).`,
    );
  }
  return gen;
}

/**
 * Déclenche une génération : tente le service HTTP, retombe sur la CLI poetry si le
 * service est injoignable. Une erreur métier du job (engine ERROR) n'entraîne PAS de fallback.
 */
export async function bootstrapGeneration(
  log: Logger = noop,
): Promise<GenerationPaths> {
  const url =
    process.env.VAS_RECOMMENDER_URL?.trim() || DEFAULT_RECOMMENDER_URL;
  try {
    log(`Bootstrap via service HTTP : ${url}`);
    return await triggerViaHttp(url, log);
  } catch (e) {
    if (e instanceof EngineUnreachableError) {
      log(`${e.message} → fallback CLI poetry`);
      return triggerViaCli(log);
    }
    throw e;
  }
}

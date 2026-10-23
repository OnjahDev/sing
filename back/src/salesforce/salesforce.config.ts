import { readFileSync } from 'node:fs';
import path from 'node:path';
import { isDryRunSfTaskId } from './sf-task-dry-run-id';

export type SalesforceConfig = {
  loginUrl: string;
  clientId: string;
  username: string;
  privateKey: string;
  /** null = résoudre automatiquement via /services/data/ */
  apiVersion: string | null;
  /** ID explicite du record type Task (prioritaire) */
  taskRecordTypeId: string | null;
  /** Nom du record type Task si l’ID n’est pas fourni (défaut : VAS) */
  taskRecordTypeName: string;
};

function assertPrivateKeyPem(content: string, source: string): string {
  const trimmed = content.trim();
  if (trimmed.includes('BEGIN CERTIFICATE')) {
    throw new Error(
      `${source} contient un certificat public, pas une clé privée. ` +
        'Utiliser le fichier .key (ex. server.key) ; le .pem/.crt est celui uploadé sur la Connected App.',
    );
  }
  if (
    !trimmed.includes('BEGIN PRIVATE KEY') &&
    !trimmed.includes('BEGIN RSA PRIVATE KEY') &&
    !trimmed.includes('BEGIN EC PRIVATE KEY')
  ) {
    throw new Error(
      `${source} ne semble pas être une clé privée PEM valide (attendu BEGIN PRIVATE KEY ou BEGIN RSA PRIVATE KEY).`,
    );
  }
  return trimmed;
}

function resolvePrivateKey(env: NodeJS.ProcessEnv, baseDir: string): string {
  const keyPath = env.SF_PRIVATE_KEY_PATH?.trim();
  if (keyPath) {
    const resolved = path.isAbsolute(keyPath)
      ? keyPath
      : path.resolve(baseDir, keyPath);
    const content = readFileSync(resolved, 'utf8');
    return assertPrivateKeyPem(content, `SF_PRIVATE_KEY_PATH (${resolved})`);
  }

  const inline = env.SF_PRIVATE_KEY?.trim();
  if (inline) {
    return assertPrivateKeyPem(inline.replace(/\\n/g, '\n'), 'SF_PRIVATE_KEY');
  }

  throw new Error(
    'Configuration Salesforce incomplète : définir SF_PRIVATE_KEY_PATH (recommandé) ou SF_PRIVATE_KEY.',
  );
}

/**
 * Lit les variables d'environnement Salesforce (JWT Bearer).
 * @param env source des variables (process.env par défaut)
 * @param baseDir répertoire de résolution des chemins relatifs (défaut : cwd, typiquement `back/`)
 */
export function parseSalesforceConfig(
  env: NodeJS.ProcessEnv = process.env,
  baseDir: string = process.cwd(),
): SalesforceConfig {
  const loginUrl = env.SF_LOGIN_URL?.trim();
  const clientId = env.SF_CLIENT_ID?.trim();
  const username = env.SF_USERNAME?.trim();
  const apiVersion = env.SF_API_VERSION?.trim() || null;
  const taskRecordTypeId = env.SF_TASK_RECORD_TYPE_ID?.trim() || null;
  const taskRecordTypeName = env.SF_TASK_RECORD_TYPE?.trim() || 'VAS';

  if (!loginUrl || !clientId || !username) {
    throw new Error(
      'Configuration Salesforce incomplète (SF_LOGIN_URL, SF_CLIENT_ID, SF_USERNAME).',
    );
  }

  const privateKey = resolvePrivateKey(env, baseDir);

  return {
    loginUrl: loginUrl.replace(/\/$/, ''),
    clientId,
    username,
    privateKey,
    apiVersion,
    taskRecordTypeId,
    taskRecordTypeName,
  };
}

/** URL publique du front VAS (lien « Catalogue VAS » sur la Task SF). */
export function resolveVasAppPublicUrl(
  env: NodeJS.ProcessEnv = process.env,
): string | null {
  const raw =
    env.SF_VAS_APP_PUBLIC_URL?.trim() || env.FRONTEND_URL?.trim() || null;
  return raw ? raw.replace(/\/$/, '') : null;
}

export function buildVasExhibitorCatalogueUrl(
  baseUrl: string,
  exhibitorId: string,
): string {
  const base = baseUrl.replace(/\/$/, '');
  return `${base}/exhibitors/${encodeURIComponent(exhibitorId)}`;
}

/** Base Lightning (ex. https://comexposium--staging.sandbox.lightning.force.com). */
export function resolveSfLightningBaseUrl(
  env: NodeJS.ProcessEnv = process.env,
): string | null {
  const raw = env.SF_LIGHTNING_BASE_URL?.trim();
  return raw ? raw.replace(/\/$/, '') : null;
}

export function buildSalesforceTaskUrl(
  sfTaskId: string,
  env: NodeJS.ProcessEnv = process.env,
): string | null {
  const base = resolveSfLightningBaseUrl(env);
  const id = sfTaskId?.trim();
  if (!base || !id) {
    return null;
  }
  if (isDryRunSfTaskId(id)) {
    return null;
  }
  return `${base}/lightning/r/Task/${encodeURIComponent(id)}/view`;
}

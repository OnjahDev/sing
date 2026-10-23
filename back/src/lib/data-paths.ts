import path from 'node:path';

/** Slug de session (ex. « SILMO PARIS 2026 » → `silmo-paris-2026`). */
export function slugifySession(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-');
}

/**
 * Repli unique du libellé de session quand `COMEXPOSIUM_CURRENT_SESSION` n'est
 * pas défini. Seul littéral salon en dur côté back : tous les helpers legacy
 * (chemins de données, `current-datalake-session`) passent par lui plutôt que
 * de redupliquer la valeur. En runtime GraphQL, préférer
 * `SessionService.resolve(sessionId)`.
 */
export const FALLBACK_SESSION_LABEL = 'SILMO PARIS 2026';

/** Libellé de session par défaut (env `COMEXPOSIUM_CURRENT_SESSION`, repli `FALLBACK_SESSION_LABEL`). */
export function defaultSessionLabelFromEnv(): string {
  return (
    process.env.COMEXPOSIUM_CURRENT_SESSION?.trim() || FALLBACK_SESSION_LABEL
  );
}

/** Slug de session par défaut, dérivé de `defaultSessionLabelFromEnv()`. */
export function defaultSessionIdFromEnv(): string {
  return slugifySession(defaultSessionLabelFromEnv());
}

/**
 * Répertoire d'entrée CSV (défaut : `data/input` à la racine du monorepo si cwd = `back/`).
 * Override : `COMEXPOSIUM_DATA_INPUT_DIR`.
 */
export function getDataInputDir(): string {
  const fromEnv = process.env.COMEXPOSIUM_DATA_INPUT_DIR;
  if (fromEnv && fromEnv.length > 0) {
    return path.resolve(fromEnv);
  }
  return path.resolve(process.cwd(), '..', 'data', 'input');
}

/**
 * Templates de prompt d'initialisation versionnés (`data/input/prompts` par défaut).
 * Sert à seeder les prompts par défaut des nouvelles sessions (snapshot Silmo courant).
 * Override : `COMEXPOSIUM_PROMPTS_INPUT_DIR`.
 */
export function getPromptsInputDir(): string {
  const fromEnv = process.env.COMEXPOSIUM_PROMPTS_INPUT_DIR;
  if (fromEnv && fromEnv.length > 0) {
    return path.resolve(fromEnv);
  }
  return path.resolve(getDataInputDir(), 'prompts');
}

/**
 * Racine des fichiers image produit (`data/input/images` par défaut).
 * Override : `COMEXPOSIUM_ITEMS_IMAGE_DIR`.
 */
export function getItemsImageDir(): string {
  const fromEnv = process.env.COMEXPOSIUM_ITEMS_IMAGE_DIR;
  if (fromEnv && fromEnv.length > 0) {
    return path.resolve(fromEnv);
  }
  return path.resolve(process.cwd(), '..', 'data', 'input', 'images');
}

/**
 * CSV d’analyses (exports Azure / scripts). Défaut : `docs/analyses` à la racine du monorepo si cwd = `back/`.
 * Override : `COMEXPOSIUM_DATA_ANALYSES_DIR`.
 */
export function getDataAnalysesDir(): string {
  const fromEnv = process.env.COMEXPOSIUM_DATA_ANALYSES_DIR;
  if (fromEnv && fromEnv.length > 0) {
    return path.resolve(fromEnv);
  }
  return path.resolve(process.cwd(), '..', 'docs', 'analyses');
}

/**
 * Entrées fixes vas_recommender d'une session (`data/input/sessions/<slug>/recommender`).
 * Override : `COMEXPOSIUM_RECOMMENDER_INPUT_DIR` (chemin complet du dossier recommender).
 */
export function getSessionRecommenderInputDir(sessionId?: string): string {
  const fromEnv = process.env.COMEXPOSIUM_RECOMMENDER_INPUT_DIR;
  if (fromEnv && fromEnv.length > 0) {
    return path.resolve(fromEnv);
  }
  const slug = sessionId?.trim() || defaultSessionIdFromEnv();
  return path.join(getSessionInputDir(slug), 'recommender');
}

/**
 * Entrées sources du moteur vas_recommender.
 * Délègue à `getSessionRecommenderInputDir`.
 *
 * @deprecated Préférer `getSessionRecommenderInputDir(sessionId)`.
 */
export function getRecommenderInputDir(sessionId?: string): string {
  return getSessionRecommenderInputDir(sessionId);
}

/**
 * Racine des données spécifiques à une session (`data/input/sessions` par défaut).
 * Override : `COMEXPOSIUM_DATA_SESSIONS_DIR`.
 */
export function getDataSessionsDir(): string {
  const fromEnv = process.env.COMEXPOSIUM_DATA_SESSIONS_DIR;
  if (fromEnv && fromEnv.length > 0) {
    return path.resolve(fromEnv);
  }
  return path.resolve(getDataInputDir(), 'sessions');
}

/** Répertoire d'entrée d'une session (`data/input/sessions/<slug>`). */
export function getSessionInputDir(sessionId: string): string {
  const slug = slugifySession(sessionId.trim());
  return path.resolve(getDataSessionsDir(), slug);
}

/** Artefact taxonomy d'une session (`…/taxonomy.json`). */
export function getSessionTaxonomyFile(sessionId: string): string {
  return path.join(getSessionInputDir(sessionId), 'taxonomy.json');
}

/** Cache descriptions groupes d'une session (`…/groups/`). */
export function getSessionGroupsDir(sessionId: string): string {
  return path.join(getSessionInputDir(sessionId), 'groups');
}

/** Config groupes partagée back + vas_recommender (`…/groups-config.json`). */
export function getSessionGroupsConfigFile(sessionId: string): string {
  return path.join(getSessionInputDir(sessionId), 'groups-config.json');
}

/**
 * Descriptions de groupes produits (cache JSON LLM).
 * Délègue à la session courante (`getSessionGroupsDir`).
 *
 * @deprecated Préférer `getSessionGroupsDir(sessionId)`.
 */
export function getDataGroupsDir(sessionId?: string): string {
  const slug = sessionId?.trim() || defaultSessionIdFromEnv();
  return getSessionGroupsDir(slug);
}

/**
 * Rapports d'audit d'import (`data/import-reports` par défaut).
 * Override : `COMEXPOSIUM_IMPORT_REPORTS_DIR`.
 */
export function getImportReportsDir(): string {
  const fromEnv = process.env.COMEXPOSIUM_IMPORT_REPORTS_DIR;
  if (fromEnv && fromEnv.length > 0) {
    return path.resolve(fromEnv);
  }
  return path.resolve(process.cwd(), '..', 'data', 'import-reports');
}

/**
 * Refuse un `COMEXPOSIUM_DATA_GENERATED_DIR` qui pointe le dossier d'un autre salon
 * (`…/recommender/<autre-slug>/generated`). Sans ce contrôle, un import lancé pour un
 * salon lit les fichiers d'un autre et les écrit dans sa session (incident du
 * 21/10/2026 : prio SILMO importée dans RETROMOBILE 2027). Un dossier hors de cette
 * convention n'est pas contrôlé.
 */
export function assertGeneratedDirMatchesSession(
  generatedDir: string,
  sessionSlug: string,
): void {
  if (path.basename(generatedDir) !== 'generated') {
    return;
  }
  const dirSlug = path.basename(path.dirname(generatedDir));
  if (
    path.basename(path.dirname(path.dirname(generatedDir))) !== 'recommender'
  ) {
    return;
  }
  if (dirSlug !== sessionSlug) {
    throw new Error(
      `COMEXPOSIUM_DATA_GENERATED_DIR (${generatedDir}) correspond au salon « ${dirSlug} », ` +
        `pas à la session visée « ${sessionSlug} ». Aucune donnée n'a été lue ni écrite. ` +
        `Relancer avec -e COMEXPOSIUM_DATA_GENERATED_DIR=${path.join(path.dirname(path.dirname(generatedDir)), sessionSlug, 'generated')}`,
    );
  }
}

/**
 * Racine des générations vas_recommender pour une session
 * (`data/recommender/<slug>/generated`). Un override `COMEXPOSIUM_DATA_GENERATED_DIR`
 * doit viser le dossier du même salon (cf. {@link assertGeneratedDirMatchesSession}).
 */
export function getDataGeneratedDir(sessionId?: string): string {
  const slug = sessionId?.trim() || defaultSessionIdFromEnv();
  const fromEnv = process.env.COMEXPOSIUM_DATA_GENERATED_DIR;
  if (fromEnv?.trim()) {
    const resolved = path.resolve(fromEnv);
    assertGeneratedDirMatchesSession(resolved, slug);
    return resolved;
  }
  return path.resolve(
    process.cwd(),
    '..',
    'data',
    'recommender',
    slug,
    'generated',
  );
}

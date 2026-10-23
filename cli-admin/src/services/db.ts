import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { basename, join } from "node:path";

import type { EnvName } from "./env.js";
import { getRepoRoot } from "./preflightChecks.js";

/**
 * Environnements de la commande `db`. On élargit `EnvName` (STAGING|PROD, partagé
 * avec deploy) avec **LOCAL**, exclusif à `db` : la base de dev locale du compte,
 * dont l'URI est lue dynamiquement dans `$HOME/comexposium_vas/back/.env`.
 */
export type DbEnvName = EnvName | "LOCAL";

/**
 * Service dump/restore Postgres pour la commande `db` du REPL.
 *
 * Deux lignées de dumps cohabitent sur la VM, **volontairement distinctes** :
 * - les `*.sql.gz` (format *plain* + gzip) générés automatiquement avant chaque
 *   déploiement par `deploy/prod-refresh.sh` / `staging-refresh.sh` (rollback) ;
 * - les `*.dump` (format **custom** `pg_dump -Fc`) produits à la demande par cette
 *   commande, restaurables via `pg_restore`. C'est cette seconde lignée qu'on gère ici.
 *
 * La mécanique d'accès diffère selon l'environnement :
 * - STAGING : Postgres natif local (127.0.0.1:5432). On parse la `DATABASE_URL`
 *   de `back/.env.staging` et on appelle `pg_dump`/`pg_restore` natifs (16.14),
 *   mot de passe passé via `PGPASSWORD` (jamais en argv → pas de fuite dans `ps`/logs).
 * - PROD : Postgres dans un conteneur Docker. On passe par `docker exec` sur le
 *   conteneur nommé. Le binaire produit/consommé étant **binaire**, il ne peut pas
 *   transiter par `spawnAndStream` (qui décode en UTF-8 et découpe sur `\n`) : on
 *   enveloppe dans `bash -c` pour que la **redirection `>`** (dump) ou le **pipe
 *   `cat | … -i`** (restore) se fassent côté hôte, hors du flux lu par la CLI.
 */

/** Dossier partagé (root:vas-staging, 2770 setgid) — lisible/écrivable par les 3 comptes Singulier. */
export const DUMPS_DIR = "/srv/vas-dumps";

/** Conteneur Postgres de la stack prod (cf. container_name dans deploy/docker-compose.yml). */
export const PROD_PG_CONTAINER = "comexposium-vas-postgres";

/** Fichier d'env staging (relatif au clone perso) d'où on lit la DATABASE_URL. */
const STAGING_ENV_RELATIVE = "back/.env.staging";

export type DbAction = "dump" | "restore";

export type DbCommand = {
  cmd: string;
  args: string[];
  /** Surcharge d'env (mergée avec process.env par spawnAndStream → PGPASSWORD). */
  env?: NodeJS.ProcessEnv;
};

export type EnvAvailability = { ok: true } | { ok: false; reason: string };

export type DumpEntry = {
  name: string;
  path: string;
  size: number;
  mtimeMs: number;
};

type PgConn = {
  host: string;
  port: string;
  user: string;
  password: string;
  database: string;
};

/**
 * Horodatage UTC pour le nom de dump : `2026-06-01T14-15-16` (les `:` deviennent
 * des `-`, sûrs pour le FS). L'ordre alphabétique suit alors la chronologie.
 */
function utcStamp(now: Date): string {
  return now
    .toISOString()
    .replace(/\.\d+Z$/, "")
    .replace(/:/g, "-");
}

/**
 * Nom de fichier d'un dump. Le tag d'env est placé **après** le timestamp pour que
 * le tri alphabétique reste chronologique (le timestamp domine), tout en rendant
 * l'origine visible dans la liste de restore.
 *   db-dump-vascockpit-<UTC>[-<tag>]-<ENV>.dump
 * `tag` distingue p. ex. les dumps de sécurité pré-restore (`pre-restore`).
 */
export function dumpFileName(env: DbEnvName, now: Date, tag?: string): string {
  const parts = ["db-dump-vascockpit", utcStamp(now)];
  if (tag) parts.push(tag);
  parts.push(env);
  return `${parts.join("-")}.dump`;
}

/** Chemin de log d'un run db, aligné sur le naming des logs de deploy. */
export function dbLogFileName(
  action: DbAction,
  env: DbEnvName,
  now: Date,
): string {
  const ts = now.toISOString().replace(/[-:T]/g, "").replace(/\..*$/, "");
  return `db-${action}-${env.toLowerCase()}-${ts}.log`;
}

/**
 * Liste les `.dump` du dossier partagé, **le plus récent en premier**. Le tri se
 * fait sur le nom (décroissant) : comme le timestamp est en tête et zero-paddé,
 * l'ordre alphabétique inverse = ordre chronologique inverse. Confiné à DUMPS_DIR.
 */
export function listDumps(): DumpEntry[] {
  let names: string[];
  try {
    names = readdirSync(DUMPS_DIR);
  } catch {
    return [];
  }
  return names
    .filter((n) => n.endsWith(".dump"))
    .sort((a, b) => (a < b ? 1 : a > b ? -1 : 0))
    .map((name) => {
      const path = join(DUMPS_DIR, name);
      let size = 0;
      let mtimeMs = 0;
      try {
        const st = statSync(path);
        size = st.size;
        mtimeMs = st.mtimeMs;
      } catch {
        // fichier disparu entre readdir et stat : on le liste quand même à 0o.
      }
      return { name, path, size, mtimeMs };
    });
}

/**
 * Fichier `.env` source de la connexion pour les environnements **natifs**
 * (non conteneurisés) :
 * - LOCAL : `$HOME/comexposium_vas/back/.env` (DATABASE_URL dynamique du dev).
 * - STAGING : `<repoRoot>/back/.env.staging`.
 */
function nativeEnvFile(env: "LOCAL" | "STAGING"): string {
  return env === "LOCAL"
    ? join(homedir(), "comexposium_vas", "back", ".env")
    : join(getRepoRoot(), STAGING_ENV_RELATIVE);
}

/**
 * Lit et parse la connexion Postgres d'un env natif depuis son `.env` (DATABASE_URL).
 * **Refuse explicitement** si le fichier est absent ou la variable manquante
 * (notamment pour LOCAL, où l'on n'invente pas de fallback). Le `?schema=public`
 * (prismaïsme) est ignoré : libpq rejette ce paramètre.
 */
function readConn(env: "LOCAL" | "STAGING"): PgConn {
  const envPath = nativeEnvFile(env);
  if (!existsSync(envPath)) {
    throw new Error(
      `Env ${env} indisponible — fichier ${envPath} introuvable.`,
    );
  }
  const content = readFileSync(envPath, "utf8");
  const match = content.match(/^\s*DATABASE_URL\s*=\s*"?([^"\n]+)"?\s*$/m);
  if (!match) {
    throw new Error(
      `Env ${env} indisponible — DATABASE_URL absente de ${envPath}.`,
    );
  }
  let url: URL;
  try {
    url = new URL(match[1].trim());
  } catch {
    throw new Error(`Env ${env} : DATABASE_URL non parsable dans ${envPath}.`);
  }
  return {
    host: url.hostname,
    port: url.port || "5432",
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: url.pathname.replace(/^\//, ""),
  };
}

/**
 * Vérifie qu'un env est exploitable **avant** d'entrer dans le wizard. Pour LOCAL,
 * c'est ici qu'on refuse de poursuivre si le `.env` ou la DATABASE_URL manque.
 * PROD (conteneur) est supposé disponible — vérifié au run via `docker`.
 */
export function checkDbEnv(env: DbEnvName): EnvAvailability {
  if (env === "PROD") return { ok: true };
  try {
    readConn(env);
    return { ok: true };
  } catch (err) {
    return { ok: false, reason: (err as Error).message };
  }
}

/** Échappe une valeur pour une simple-quote shell (pour les chemins dans bash -c). */
function shquote(value: string): string {
  return `'${value.replace(/'/g, `'\\''`)}'`;
}

/**
 * Construit la commande de **dump** (`pg_dump -Fc`) écrivant `outPath`.
 * - LOCAL / STAGING : pg_dump natif `-f outPath`, mot de passe via PGPASSWORD.
 * - PROD : `bash -c 'docker exec … pg_dump -Fc … > outPath'` — la redirection est
 *   côté hôte (binaire hors du flux spawnAndStream). `$POSTGRES_USER/$POSTGRES_DB`
 *   sont résolus **dans** le conteneur (single-quotes pour ne pas les expand côté hôte).
 */
export function buildDumpCommand(env: DbEnvName, outPath: string): DbCommand {
  if (env !== "PROD") {
    const c = readConn(env);
    return {
      cmd: "pg_dump",
      args: [
        "-Fc",
        "-h",
        c.host,
        "-p",
        c.port,
        "-U",
        c.user,
        "-d",
        c.database,
        "-f",
        outPath,
      ],
      env: { ...process.env, PGPASSWORD: c.password },
    };
  }
  const script =
    `docker exec ${PROD_PG_CONTAINER} ` +
    `sh -c 'pg_dump -Fc -U "$POSTGRES_USER" "$POSTGRES_DB"' > ${shquote(outPath)}`;
  return { cmd: "bash", args: ["-c", script] };
}

/**
 * SQL de **reset complet** exécuté avant le `pg_restore`. Indispensable pour un
 * restore vraiment « from scratch » : `pg_restore --clean` ne droppe que les objets
 * **présents dans le dump**, donc tout objet créé *après* le dump (p. ex. une table
 * d'une migration ultérieure comme `expo_session`) survivrait et laisserait la base
 * dans un état hybride incohérent (→ migrate deploy échoue sur « already exists »).
 *
 * On `DROP SCHEMA public CASCADE` pour tout effacer, puis on **recrée** `public`
 * nous-mêmes : `pg_dump -Fc` ne scripte PAS la création du schéma `public` (il
 * l'assume pré-existant et ne dumpe que son ACL/commentaire), donc sans ce
 * `CREATE SCHEMA` le `pg_restore` échouerait (« schema public does not exist »).
 * On termine d'abord les autres connexions (sinon le DROP attend un lock). Pré-requis,
 * vérifiés sur DEV/STAGING/PROD : l'utilisateur possède `public` et a `CREATE` sur la
 * base, donc peut dropper puis recréer le schéma (le dump réapplique ensuite l'ACL).
 */
const RESET_SCHEMA_SQL =
  "SELECT pg_terminate_backend(pid) FROM pg_stat_activity " +
  "WHERE datname = current_database() AND pid <> pg_backend_pid(); " +
  "DROP SCHEMA public CASCADE; CREATE SCHEMA public;";

/**
 * Origine d'un dump, déduite du suffixe d'environnement de son nom
 * (`db-dump-vascockpit-<UTC>[-<tag>]-<ENV>.dump`). `null` = nom non reconnu.
 */
export function dumpEnvTag(name: string): DbEnvName | null {
  if (name.includes("-PROD.")) return "PROD";
  if (name.includes("-STAGING.")) return "STAGING";
  if (name.includes("-LOCAL.")) return "LOCAL";
  return null;
}

/**
 * Faut-il purger les crédentials après le restore ?
 *
 * Oui dès que l'origine du dump n'est pas l'environnement cible. Une crédential est
 * émise pour un environnement, elle n'a rien à faire dans un autre : un dump PROD
 * restauré sur STAGING y installait des identifiants Gaia de production utilisables,
 * et staging sort du dry-run dès qu'un jeton est présent.
 *
 * **Fail-closed sur l'inconnu.** Un nom de fichier non reconnu (dump renommé, copié,
 * produit à la main) est traité comme une origine étrangère. Purger à tort coûte une
 * ressaisie ; ne pas purger à tort laisse une crédential de production vivante là où
 * personne ne l'attend.
 */
export function shouldScrubCredentials(
  dumpName: string,
  target: DbEnvName,
): boolean {
  return dumpEnvTag(dumpName) !== target;
}

/**
 * Purge des crédentials portées par la base, exécutée après un restore inter-environnements.
 *
 * Trois porteuses, toutes vérifiées en base :
 * - `expo_session.klipso_basic_token` : le compte Gaia du salon. Chiffré au repos
 *   depuis `941154a`, donc déjà indéchiffrable avec une clé par environnement — cette
 *   purge est la ceinture par-dessus les bretelles, et elle couvre le cas où les deux
 *   environnements partageraient la même clé ;
 * - `account.*Token` / `password` : les jetons OAuth Microsoft délégués, qui eux ne
 *   sont pas chiffrés et valent pour de vrai chez le fournisseur d'identité ;
 * - `session` : les sessions de connexion. Vidées plutôt que modifiées, `token` étant
 *   NOT NULL et unique. Aucune perte : le restore venait de toute façon de remplacer
 *   les sessions de l'environnement cible par celles du dump, il faut se reconnecter
 *   dans les deux cas.
 */
const SCRUB_CREDENTIALS_SQL =
  "UPDATE expo_session SET klipso_basic_token = NULL " +
  "WHERE klipso_basic_token IS NOT NULL; " +
  'UPDATE account SET "accessToken" = NULL, "refreshToken" = NULL, ' +
  '"idToken" = NULL, password = NULL; ' +
  "DELETE FROM session;";

/**
 * Construit la commande de **restore**. Désormais en deux temps, enveloppés dans
 * `bash -c` (fail-closed via `&&` + `ON_ERROR_STOP`) :
 *   1. `psql … -c "<RESET_SCHEMA_SQL>"` — reset complet du schéma (cf. ci-dessus) ;
 *   2. `pg_restore --clean --if-exists --no-owner` — recrée tout depuis le dump ;
 *   3. `psql … -c "<SCRUB_CREDENTIALS_SQL>"` — purge des crédentials, **uniquement**
 *      si le dump ne vient pas de l'environnement cible (cf. `shouldScrubCredentials`).
 * Si l'étape 1 échoue, l'étape 2 n'est pas lancée (pas de restore sur base à moitié
 * droppée). Idem pour l'étape 3 : elle ne tourne que sur un restore réussi, sans quoi
 * elle échouerait sur des tables absentes et masquerait l'erreur d'origine. Le mot de passe reste hors argv (PGPASSWORD via `env`, hérité par bash).
 * - LOCAL / STAGING : psql + pg_restore natifs.
 * - PROD : via `docker exec` (psql dans le conteneur), puis `cat dump | docker exec -i`.
 */
export function buildRestoreCommand(
  env: DbEnvName,
  dumpPath: string,
): DbCommand {
  const scrub = shouldScrubCredentials(basename(dumpPath), env);
  if (env !== "PROD") {
    const c = readConn(env);
    const flags =
      `-h ${shquote(c.host)} -p ${shquote(c.port)} ` +
      `-U ${shquote(c.user)} -d ${shquote(c.database)}`;
    const script =
      `psql ${flags} -v ON_ERROR_STOP=1 -c ${shquote(RESET_SCHEMA_SQL)} && ` +
      `pg_restore --clean --if-exists --no-owner ${flags} ${shquote(dumpPath)}` +
      (scrub
        ? ` && psql ${flags} -v ON_ERROR_STOP=1 -c ${shquote(SCRUB_CREDENTIALS_SQL)}`
        : "");
    return {
      cmd: "bash",
      args: ["-c", script],
      env: { ...process.env, PGPASSWORD: c.password },
    };
  }
  const inContainer = (inner: string) =>
    `docker exec ${PROD_PG_CONTAINER} sh -c ${shquote(inner)}`;
  const script =
    inContainer(
      `psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" ` +
        `-c "${RESET_SCHEMA_SQL}"`,
    ) +
    ` && cat ${shquote(dumpPath)} | docker exec -i ${PROD_PG_CONTAINER} ` +
    `sh -c 'pg_restore --clean --if-exists --no-owner -U "$POSTGRES_USER" -d "$POSTGRES_DB"'` +
    (scrub
      ? " && " +
        inContainer(
          `psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" ` +
            `-c ${shquote(SCRUB_CREDENTIALS_SQL)}`,
        )
      : "");
  return { cmd: "bash", args: ["-c", script] };
}

export type EnvName = 'STAGING' | 'PROD';

/**
 * Constantes par environnement de déploiement. Les deux environnements partagent
 * la même mécanique (wizard, push refspec, refresh script via sudo) mais diffèrent
 * sur trois axes :
 * - où vit le script à invoquer
 * - la branche cible côté origin
 * - l'URL publique affichée dans la confirmation
 *
 * Le `scriptPath` est une fonction qui prend le `repoRoot` du clone perso :
 * - STAGING : path absolu fixe (/srv/...) — le clone système est la source de vérité
 * - PROD    : <repoRoot>/deploy/prod-refresh.sh — le clone perso est la source de
 *   vérité (pas de /srv équivalent côté prod ; le script vit dans le clone d'où
 *   on lance la cli-admin et il est chargé directement, pas synchronisé vers /opt).
 */
export type EnvConfig = {
  name: EnvName;
  scriptPath: (repoRoot: string) => string;
  url: string;
  branch: string;
  /**
   * Commande à suggérer pour suivre les logs de l'environnement. Les deux
   * stacks n'ont rien en commun : systemd côté staging, Docker compose côté
   * prod — d'où une chaîne par env plutôt qu'un message unique.
   */
  logsCommand: string;
};

// Nom de l'unité systemd côté staging, déclaré avant les configs pour être
// réutilisable dans `logsCommand` sans dupliquer la chaîne.
export const STAGING_SERVICE = 'vas-staging.service';
// Racine de la stack Docker prod (PROD_DIR dans deploy/prod-refresh.sh).
const PROD_COMPOSE_DIR = '/opt/comexposium_vas/deploy';

export const STAGING_CONFIG: EnvConfig = {
  name: 'STAGING',
  scriptPath: () => '/srv/vas-staging/comexposium_vas/deploy/staging-refresh.sh',
  url: 'https://vas-staging.comexposium.com/',
  branch: 'staging',
  logsCommand: `sudo journalctl -u ${STAGING_SERVICE} -f`,
};

export const PROD_CONFIG: EnvConfig = {
  name: 'PROD',
  scriptPath: (repoRoot) => `${repoRoot}/deploy/prod-refresh.sh`,
  url: 'https://vas.comexposium.com/',
  branch: 'main',
  logsCommand:
    `sudo docker compose --env-file ${PROD_COMPOSE_DIR}/.env.prod ` +
    `-f ${PROD_COMPOSE_DIR}/docker-compose.yml logs -f`,
};

export function envConfig(env: EnvName): EnvConfig {
  return env === 'PROD' ? PROD_CONFIG : STAGING_CONFIG;
}

// Staging-specific : clone système /srv, user dédié, service systemd.
export const STAGING_ROOT = '/srv/vas-staging/comexposium_vas';
export const STAGING_SCRIPT = STAGING_CONFIG.scriptPath('');
export const STAGING_GROUP = 'vas-staging';
export const STAGING_USER = 'vas-staging';
export const STAGING_URL = STAGING_CONFIG.url;
export const STAGING_BRANCH = STAGING_CONFIG.branch;

// Prod-specific : chemin relatif au clone perso, résolu via getRepoRoot() à l'usage.
export const PROD_SCRIPT_RELATIVE = 'deploy/prod-refresh.sh';
export const PROD_URL = PROD_CONFIG.url;
export const PROD_BRANCH = PROD_CONFIG.branch;

export const DEFAULT_SOURCE_BRANCH = 'dev';

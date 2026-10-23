#!/usr/bin/env bash
# deploy/prod-refresh.sh — mise à jour de la stack prod vas.comexposium.com (Docker compose).
#
# Hypothèses :
#   - Branche cible : main. Le merge dev→staging→main est fait manuellement en amont
#     (la cli-admin pousse origin/<src>→origin/main en refspec avant d'invoquer ce script).
#   - Clone source : le clone perso du dev (typiquement ~/comexposium_vas) — pas de
#     user système dédié comme côté staging. Le script tourne sous sudo, mais les
#     opérations git/build qui touchent le clone perso sont exécutées en tant que
#     $SUDO_USER pour ne pas casser les ownerships.
#   - Stack Docker prod déjà bootstrapée (cf. deploy/README.md) : /opt/comexposium_vas/
#     existe, postgres healthy, cert TLS en place.
#   - back/.env.prod source de vérité de l'env prod, gitignored, édité localement,
#     synchronisé vers $PROD_DIR/.env.prod à chaque deploy (chmod 600).
#
# Usage :
#   sudo .../deploy/prod-refresh.sh                                # update non destructif (migrate deploy)
#   sudo .../deploy/prod-refresh.sh --no-pull                      # skip git fetch+merge (le clone est déjà à jour)
#   sudo .../deploy/prod-refresh.sh --reset                        # idem + DB reset + reimport (réutilise la dernière génération)
#   sudo .../deploy/prod-refresh.sh --reset --with-bootstrap       # + régénère une reco fraîche (datalake) avant l'import
#   sudo .../deploy/prod-refresh.sh --reset --preserve-prompts     # + backup/restore prompts custom + settings
#   sudo .../deploy/prod-refresh.sh --reset --preserve-attachments # + backup/restore pièces jointes LLM
#   sudo .../deploy/prod-refresh.sh --reset --preserve-action-plans# + backup/restore plans d'action commerciale
#   (--with-bootstrap et les --preserve-* sont cumulables ; rejetés sans --reset)
#
# Backups pg_dump dans /opt/comexposium_vas/backups/ (créé au besoin).

set -euo pipefail

# ── Args ────────────────────────────────────────────────────────────────────
RESET=0
WITH_BOOTSTRAP=0
PRESERVE_PROMPTS=0
PRESERVE_ATTACHMENTS=0
PRESERVE_ACTION_PLANS=0
NO_PULL=0
ORIG_ARGS=("$@")
while [[ $# -gt 0 ]]; do
  case "$1" in
    --reset|--reset-data) RESET=1 ;;
    --with-bootstrap) WITH_BOOTSTRAP=1 ;;
    --preserve-prompts) PRESERVE_PROMPTS=1 ;;
    --preserve-attachments) PRESERVE_ATTACHMENTS=1 ;;
    --preserve-action-plans) PRESERVE_ACTION_PLANS=1 ;;
    --no-pull) NO_PULL=1 ;;
    -h|--help) sed -n '2,30p' "$0"; exit 0 ;;
    *) echo "Argument inconnu : $1. Usage : sudo $0 [--no-pull] [--reset] [--with-bootstrap] [--preserve-prompts] [--preserve-attachments] [--preserve-action-plans]"; exit 2 ;;
  esac
  shift
done

if [[ $RESET -eq 0 && ( $WITH_BOOTSTRAP -eq 1 || $PRESERVE_PROMPTS -eq 1 || $PRESERVE_ATTACHMENTS -eq 1 || $PRESERVE_ACTION_PLANS -eq 1 ) ]]; then
  echo "ERREUR : --with-bootstrap et les --preserve-* ne peuvent être utilisés qu'avec --reset."
  exit 2
fi

if [[ $EUID -ne 0 ]]; then
  echo "ERREUR : ce script doit être lancé en root (sudo)."
  echo "  Exemple : sudo $0 ${ORIG_ARGS[*]:-}"
  exit 1
fi

if [[ -z "${SUDO_USER:-}" || "$SUDO_USER" == "root" ]]; then
  echo "ERREUR : SUDO_USER non défini (lance via 'sudo' depuis ton compte, pas en root direct)."
  exit 1
fi

# ── Constantes ──────────────────────────────────────────────────────────────
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
PROD_DIR="${PROD_DIR:-/opt/comexposium_vas/deploy}"
BACKUP_DIR="${BACKUP_DIR:-/opt/comexposium_vas/backups}"
URL_PUBLIC="https://vas.comexposium.com/"
BRANCH="main"
TS="$(date -u +%Y%m%d-%H%M%S)"

# (logging vers un fichier : fait côté cli-admin dans RunPage.tsx, qui tee chaque
# ligne reçue de spawnAndStream vers <repoRoot>/deploy/logs/prod-deploy-<UTC>.log.
# Tenter le tee ici via `exec > >(tee -a)` cassait le pipe que spawnAndStream
# écoute — la CLI voyait le process comme terminé instantanément.)

# Wrappers ─ exécute la commande en tant que $SUDO_USER dans ROOT_DIR.
# (les opérations git/build qui touchent le clone perso doivent rester sous l'UID
# du dev pour ne pas créer de fichiers root:root dans son home).
as_user() {
  sudo -u "$SUDO_USER" -H bash -c "cd '$ROOT_DIR' && $*"
}

compose_exec() {
  docker compose --env-file "$PROD_DIR/.env.prod" -f "$PROD_DIR/docker-compose.yml" "$@"
}

# ── Pré-vol ─────────────────────────────────────────────────────────────────
if [[ ! -f "$ROOT_DIR/back/.env.prod" ]]; then
  echo "ERREUR : $ROOT_DIR/back/.env.prod absent. Crée-le depuis back/.env.example puis relance."
  exit 1
fi

branch=$(as_user "git branch --show-current")
if [[ "$branch" != "$BRANCH" ]]; then
  echo "ERREUR : branche courante '$branch' dans $ROOT_DIR, attendu '$BRANCH'."
  echo "  Le merge vers main se fait manuellement en amont (cli-admin push refspec),"
  echo "  puis le clone source doit être checkout sur main avant de lancer ce script."
  exit 1
fi

# ── Compteur d'étapes ───────────────────────────────────────────────────────
# Base : (git pull?)1 + sync data/input(1) + sync items/image(1) + build(1) + pg_dump(1) + sync config(1) + up(1) + ownership volume(1) + wait healthy(1) + restart nginx(1) = 10
# Sans --reset : + migrate deploy(1) = 11
# Avec --reset : + db:reset(1) + reco run(1) + data:import(1) = 13
TOTAL=10
[[ $NO_PULL -eq 0 ]] && TOTAL=$((TOTAL + 1))
if [[ $RESET -eq 1 ]]; then
  TOTAL=$((TOTAL + 4))
  [[ $PRESERVE_PROMPTS -eq 1 ]] && TOTAL=$((TOTAL + 2))
  [[ $PRESERVE_ATTACHMENTS -eq 1 ]] && TOTAL=$((TOTAL + 2))
  [[ $PRESERVE_ACTION_PLANS -eq 1 ]] && TOTAL=$((TOTAL + 2))
else
  TOTAL=$((TOTAL + 1))
fi
N=0
step() { N=$((N+1)); echo ""; echo "==> [$N/$TOTAL] $1"; }

# ── Étapes ──────────────────────────────────────────────────────────────────

if [[ $NO_PULL -eq 0 ]]; then
  step "git fetch + fast-forward origin/$BRANCH"
  as_user "git fetch origin && git merge --ff-only origin/$BRANCH"
  echo ""
  as_user "git log --oneline -3"
fi

# Le mount Docker data/input pointe sur /opt/comexposium_vas/data/input/ (cf.
# HOST_DATA_INPUT_DIR dans back/.env.prod). Les CSV versionnés du repo (en
# particulier prediction_codemarketing.csv, mapping LLM lu par vas_recommender)
# vivent dans $ROOT_DIR/data/input/ — on les copie côté /opt sans --delete pour
# préserver les fichiers générés runtime (import-report-*.json, etc.).
step "Sync data/input du repo → /opt/comexposium_vas/data/input/ (mapping LLM, CSV versionnés)"
HOST_INPUT_DIR="/opt/comexposium_vas/data/input"
mkdir -p "$HOST_INPUT_DIR"
rsync -a "$ROOT_DIR/data/input/" "$HOST_INPUT_DIR/"
# Le rsync préserve l'UID du clone perso (Guillaume 1002, Benoit autre) ; le
# container back (user `app` UID 100) peut échouer en EACCES s'il écrit ici.
# On rend le dir + les fichiers monde-writable : acceptable sur une VM privée
# à 2-3 devs ; refactor possible plus tard via `user: "${HOST_UID}:${HOST_GID}"`.
find "$HOST_INPUT_DIR" -type d -exec chmod 0777 {} +
find "$HOST_INPUT_DIR" -type f -exec chmod 0666 {} +
echo "    $(ls "$HOST_INPUT_DIR" | wc -l) fichier(s) dans $HOST_INPUT_DIR (chmod 0666/0777 pour écriture container)"

# Images produit (montées /data/input/images:ro côté back). Versionnées dans le repo
# (data/input/images/) mais le mount pointe sur /opt → il faut les y copier, sinon une
# image ajoutée au repo n'apparaît pas en prod (cf. PUBEDIT_010). Sans --delete : on
# préserve d'éventuels uploads manuels côté /opt.
step "Sync data/input/images du repo → /opt/comexposium_vas/data/input/images/ (images produit versionnées)"
HOST_IMAGE_DIR="/opt/comexposium_vas/data/input/images"
mkdir -p "$HOST_IMAGE_DIR"
rsync -a "$ROOT_DIR/data/input/images/" "$HOST_IMAGE_DIR/"
# Lecture seule côté container : on garantit juste la lisibilité (dirs +x, fichiers +r).
find "$HOST_IMAGE_DIR" -type d -exec chmod 0755 {} +
find "$HOST_IMAGE_DIR" -type f -exec chmod 0644 {} +
echo "    $(ls "$HOST_IMAGE_DIR" | wc -l) fichier(s) dans $HOST_IMAGE_DIR"

step "Build images Docker (back + front + reco)"
as_user "bash '$SCRIPT_DIR/build-for-deploy.sh'"

step "Sync config + .env.prod vers $PROD_DIR"
mkdir -p "$PROD_DIR/config"
cp "$SCRIPT_DIR/docker-compose.yml" "$PROD_DIR/"
cp "$SCRIPT_DIR/config/nginx.conf" "$PROD_DIR/config/"
# Refus de pousser un env qui ouvrirait l'accès : secret de session devinable
# ou tenant Entra ouvert à tout compte Microsoft (cf. check-env-security.sh).
bash "$SCRIPT_DIR/check-env-security.sh" "$ROOT_DIR/back/.env.prod"
cp "$ROOT_DIR/back/.env.prod" "$PROD_DIR/.env.prod"
chmod 600 "$PROD_DIR/.env.prod"

# pg_dump du container postgres EN COURS, avant tout up/restart. Tag selon mode
# (pre-deploy si on va juste migrate, pre-reset si on s'apprête à db:reset).
mkdir -p "$BACKUP_DIR"
DUMP_TAG=$([[ $RESET -eq 1 ]] && echo "pre-reset" || echo "pre-deploy")
DUMP_PATH="$BACKUP_DIR/${DUMP_TAG}-${TS}.sql.gz"
step "pg_dump → $DUMP_PATH"
# Les vars POSTGRES_USER/DB sont déjà dans l'env du container postgres (cf. compose).
# bash -c '...' lit ces vars côté container, pg_dump produit sur stdout, gzip sur host.
compose_exec exec -T postgres bash -c 'pg_dump -U "$POSTGRES_USER" "$POSTGRES_DB"' \
  | gzip > "$DUMP_PATH"
echo "    $(du -h "$DUMP_PATH" | cut -f1) — conservé pour rollback éventuel"

# Migrations AVANT le up -d, et dans un container jetable (`run`, pas `exec`).
# Le back n'applique pas ses migrations au démarrage : il les attend déjà
# appliquées. Une migration nécessaire à son boot — le 31/07/2026, une colonne
# lue par un onApplicationBootstrap — le faisait donc crasher en boucle, ce qui
# rendait le `exec` impossible ("container is restarting") : le deploy mourait à
# mi-chemin en laissant la prod HS, base non migrée et back en restart loop.
# `--no-deps` est sûr ici : postgres tourne déjà, le pg_dump ci-dessus vient
# d'y accéder.
if [[ $RESET -eq 0 ]]; then
  step "prisma migrate deploy (container jetable, avant le up -d)"
  compose_exec run --rm --no-deps back npx prisma migrate deploy
fi

step "docker compose up -d (recrée les containers avec images à jour)"
compose_exec up -d

# Le volume nommé reco_generated est créé root-owned s'il n'a pas été initialisé depuis
# une image contenant /data/recommender/.../generated → le user app ne pourrait pas y écrire les
# générations. On garantit l'ownership (idempotent, couvre aussi un volume préexistant).
# Monté sur le parent /data/recommender (multi-tenant, toutes les sessions).
step "Ownership volume générations (/data/recommender → app)"
compose_exec exec -T -u 0 reco chown -R app:app /data/recommender || true

step "Attente back healthy (max 60s)"
for _ in $(seq 1 30); do
  if compose_exec ps back --format json 2>/dev/null | grep -q '"Health":"healthy"'; then
    break
  fi
  sleep 2
done
compose_exec ps

if [[ $RESET -eq 1 && $PRESERVE_PROMPTS -eq 1 ]]; then
  step "data:export-prompts (backup prompts custom + settings côté back)"
  compose_exec exec -T back npm run data:export-prompts
fi

if [[ $RESET -eq 1 && $PRESERVE_ATTACHMENTS -eq 1 ]]; then
  step "data:export-attachments (backup pièces jointes LLM)"
  compose_exec exec -T back npm run data:export-attachments
fi

if [[ $RESET -eq 1 && $PRESERVE_ACTION_PLANS -eq 1 ]]; then
  step "data:export-action-plans (backup plans d'action commerciale)"
  compose_exec exec -T back npm run data:export-action-plans
fi

if [[ $RESET -eq 1 ]]; then
  step "⚠ db:reset (drop schema + replay migrations + seed users demo)"
  compose_exec exec -T back npm run db:reset

  if [[ $WITH_BOOTSTRAP -eq 1 ]]; then
    step "vas_recommender run (reco + prio depuis le datalake → /data/recommender/silmo-paris-2026/generated/<id>)"
    compose_exec exec -T reco vas_recommender run --data-dir /data
  else
    step "Bootstrap désactivé — réutilise la dernière génération existante (/data/recommender/silmo-paris-2026/generated/)"
  fi

  # data:import est generation-aware : résout la dernière génération sous /data/recommender/<slug>/generated
  # (volume reco_generated partagé) et importe catalogue + groupes + exposants + reco.
  step "data:import (catalogue généré + exposants + prio + analyses + reco + groupes)"
  compose_exec exec -T back npm run data:import

  if [[ $PRESERVE_PROMPTS -eq 1 ]]; then
    step "data:import-prompts (restaurer prompts custom + settings depuis backup)"
    compose_exec exec -T back npm run data:import-prompts
  fi
  if [[ $PRESERVE_ATTACHMENTS -eq 1 ]]; then
    step "data:import-attachments (restaurer pièces jointes LLM depuis backup)"
    compose_exec exec -T back npm run data:import-attachments
  fi
  if [[ $PRESERVE_ACTION_PLANS -eq 1 ]]; then
    step "data:import-action-plans (restaurer plans d'action depuis backup)"
    compose_exec exec -T back npm run data:import-action-plans
  fi
fi
# Note : le chemin --reset ci-dessus reste exposé au même piège, tous ses
# `exec back` supposant un back démarré. Il n'est pas corrigé ici faute de pouvoir
# l'exercer sans détruire la base de prod ; s'il devait resservir, basculer ses
# étapes sur `run --rm --no-deps back …` comme la migration.

# nginx cache l'IP des upstreams (back:3000, front:80) au boot. Le `docker
# compose up -d` plus haut a recréé back/front avec de nouvelles IPs dans le
# réseau Docker, donc nginx tape sur les anciennes → Connection refused → 502
# sur toute requête (auth, GraphQL, etc.). Restart force la re-résolution.
step "Restart nginx (re-résolution des upstreams back:3000 / front:80)"
compose_exec restart nginx

echo ""
echo "==> Prod à jour."
echo "    Branche : $(as_user "git rev-parse --abbrev-ref HEAD") @ $(as_user "git rev-parse --short HEAD")"
echo "    URL     : $URL_PUBLIC"
echo "    Backup  : $DUMP_PATH"
echo "    Logs    : sudo docker compose --env-file $PROD_DIR/.env.prod -f $PROD_DIR/docker-compose.yml logs -f"

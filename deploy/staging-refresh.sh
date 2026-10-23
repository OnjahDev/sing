#!/usr/bin/env bash
# deploy/staging-refresh.sh — mise à jour du staging vas-staging.comexposium.com.
#
# Hypothèses :
#   - Repo cloné dans /srv/vas-staging/comexposium_vas, branche staging.
#   - Service système : vas-staging.service (User=vas-staging, Group=vas-staging).
#   - DB postgres dédiée comexposium_vas_staging (user vas_staging) sur 127.0.0.1:5432.
#   - URL publique : https://vas-staging.comexposium.com (routée via nginx Docker prod
#     vers host.docker.internal:5273).
#   - Lancé en root via sudo. Toi (Guillaume) et Benoit avez sudo NOPASSWD ALL.
#
# Le merge dev→staging est manuel en amont (depuis un autre clone, ex.
# ~/comexposium_vas) et poussé sur origin/staging — ce script ne fait que
# ramener cet état localement et l'appliquer.
#
# Usage :
#   sudo .../deploy/staging-refresh.sh                                # update non destructif
#   sudo .../deploy/staging-refresh.sh --reset                        # idem + DB reset + reimport (réutilise la dernière génération)
#   sudo .../deploy/staging-refresh.sh --reset --with-bootstrap       # + régénère une reco fraîche (datalake) avant l'import
#   sudo .../deploy/staging-refresh.sh --reset --preserve-prompts     # + backup/restore prompts custom + settings
#   sudo .../deploy/staging-refresh.sh --reset --preserve-attachments # + backup/restore pièces jointes LLM
#   sudo .../deploy/staging-refresh.sh --reset --preserve-action-plans# + backup/restore plans d'action commerciale
#   (--with-bootstrap et les --preserve-* sont cumulables)
#
# Backups dans /srv/vas-staging/backups/. --with-bootstrap / --preserve-* rejetés sans --reset.

set -euo pipefail

RESET=0
WITH_BOOTSTRAP=0
PRESERVE_PROMPTS=0
PRESERVE_ATTACHMENTS=0
PRESERVE_ACTION_PLANS=0
ORIG_ARGS=("$@")
while [[ $# -gt 0 ]]; do
  case "$1" in
    --reset|--reset-data) RESET=1 ;;
    --with-bootstrap) WITH_BOOTSTRAP=1 ;;
    --preserve-prompts) PRESERVE_PROMPTS=1 ;;
    --preserve-attachments) PRESERVE_ATTACHMENTS=1 ;;
    --preserve-action-plans) PRESERVE_ACTION_PLANS=1 ;;
    -h|--help) sed -n '2,24p' "$0"; exit 0 ;;
    *) echo "Argument inconnu : $1. Usage : sudo $0 [--reset] [--with-bootstrap] [--preserve-prompts] [--preserve-attachments] [--preserve-action-plans]"; exit 2 ;;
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

ROOT="/srv/vas-staging/comexposium_vas"
RUNAS="vas-staging"
SERVICE="vas-staging.service"
URL_PUBLIC="https://vas-staging.comexposium.com/"
VITE_PORT=5273
NEST_PORT=3100
BACKUP_DIR="/srv/vas-staging/backups"
RECO_SERVICE="vas-recommender-staging.service"
RECO_VENV="/opt/vas_recommender"
RECO_PORT=8100

if [[ $RESET -eq 1 ]]; then
  # base 10 + déploiement vas_recommender (1) + run reco one-shot (1) = 12
  TOTAL=12
  [[ $PRESERVE_PROMPTS -eq 1 ]] && TOTAL=$((TOTAL + 2))
  [[ $PRESERVE_ATTACHMENTS -eq 1 ]] && TOTAL=$((TOTAL + 2))
  [[ $PRESERVE_ACTION_PLANS -eq 1 ]] && TOTAL=$((TOTAL + 2))
else
  # base 7 + déploiement vas_recommender (1) = 8
  TOTAL=8
fi
N=0
step() { N=$((N+1)); echo ""; echo "==> [$N/$TOTAL] $1"; }

# Wrapper : exécute la commande en tant que vas-staging dans ROOT (HOME=/srv/vas-staging).
as_runas() {
  sudo -u "$RUNAS" -H bash -c "cd '$ROOT' && $*"
}

# Validation pré-vol : branche staging obligatoire dans /srv/vas-staging/.../
branch=$(as_runas "git branch --show-current")
if [[ "$branch" != "staging" ]]; then
  echo "ERREUR : branche courante '$branch' dans $ROOT, attendu 'staging'."
  echo "  Le merge dev→staging se fait manuellement en amont, sur un autre clone."
  exit 1
fi

# Self-update : si /srv n'est pas à jour avec origin/staging, fetch + re-exec UNE FOIS
# pour éviter le piège du self-modifying script (bash a chargé l'ancienne version en
# mémoire au démarrage ; le fetch interne ne prendrait effet qu'au deploy suivant).
# La cli-admin fait déjà ce pré-fetch côté A, mais on garde cette défense pour les
# invocations manuelles (`sudo /srv/.../staging-refresh.sh ...` hors cli-admin).
if [[ "${STAGING_REFRESH_REEXEC:-0}" -ne 1 ]]; then
  as_runas "git fetch origin --quiet"
  current_sha=$(as_runas "git rev-parse HEAD")
  upstream_sha=$(as_runas "git rev-parse origin/staging")
  if [[ "$current_sha" != "$upstream_sha" ]]; then
    echo "==> [self-update] /srv pas à jour ($current_sha → $upstream_sha) — fast-forward + re-exec"
    as_runas "git merge --ff-only origin/staging"
    export STAGING_REFRESH_REEXEC=1
    exec "$0" "${ORIG_ARGS[@]}"
  fi
fi

if [[ $PRESERVE_PROMPTS -eq 1 || $PRESERVE_ATTACHMENTS -eq 1 || $PRESERVE_ACTION_PLANS -eq 1 ]]; then
  mkdir -p "$BACKUP_DIR"
  chown "$RUNAS:$RUNAS" "$BACKUP_DIR"
  chmod 750 "$BACKUP_DIR"
fi

step "Stop $SERVICE + $RECO_SERVICE"
systemctl stop "$SERVICE" 2>/dev/null || true
systemctl stop "$RECO_SERVICE" 2>/dev/null || true

step "git fetch + fast-forward origin/staging"
as_runas "git fetch origin && git merge --ff-only origin/staging"
echo ""
as_runas "git log --oneline -3"

step "npm ci (deps reproductibles depuis package-lock)"
as_runas "npm ci"

step "codegen GraphQL"
as_runas "npm run codegen"

step "prisma generate"
as_runas "cd back && npx prisma generate"

step "Déploiement vas_recommender (venv $RECO_VENV + unit $RECO_SERVICE)"
python3 -m venv "$RECO_VENV"
"$RECO_VENV/bin/pip" install --quiet --upgrade pip
"$RECO_VENV/bin/pip" install --quiet "$ROOT/vas_recommender"
chmod -R a+rX "$RECO_VENV"
install -m 644 "$ROOT/deploy/$RECO_SERVICE" "/etc/systemd/system/$RECO_SERVICE"
systemctl daemon-reload
systemctl enable "$RECO_SERVICE" >/dev/null 2>&1 || true

if [[ $RESET -eq 1 && $PRESERVE_PROMPTS -eq 1 ]]; then
  step "data:export-prompts (backup prompts custom + settings → $BACKUP_DIR)"
  as_runas "npm run data:export-prompts"
fi

if [[ $RESET -eq 1 && $PRESERVE_ATTACHMENTS -eq 1 ]]; then
  step "data:export-attachments (backup pièces jointes LLM → $BACKUP_DIR)"
  as_runas "npm run data:export-attachments"
fi

if [[ $RESET -eq 1 && $PRESERVE_ACTION_PLANS -eq 1 ]]; then
  step "data:export-action-plans (backup plans d'action commerciale → $BACKUP_DIR)"
  as_runas "npm run data:export-action-plans"
fi

if [[ $RESET -eq 1 ]]; then
  step "⚠ db:reset (drop schema + replay migrations + seed users demo)"
  as_runas "npm run db:reset"
  if [[ $WITH_BOOTSTRAP -eq 1 ]]; then
    step "vas_recommender run (reco + prio depuis le datalake → data/recommender/silmo-paris-2026/generated/<id>)"
    as_runas "cd vas_recommender && '$RECO_VENV/bin/vas_recommender' run --data-dir '$ROOT/data'"
  else
    step "Bootstrap désactivé — réutilise la dernière génération existante (data/recommender/silmo-paris-2026/generated/)"
  fi
  # data:import est generation-aware : résout la dernière génération sous data/recommender/<slug>/generated/.
  step "data:import (catalogue généré + exposants + prio + analyses + reco + groupes)"
  as_runas "COMEXPOSIUM_DATA_GENERATED_DIR='$ROOT/data/recommender/silmo-paris-2026/generated' npm run data:import"
  if [[ $PRESERVE_PROMPTS -eq 1 ]]; then
    step "data:import-prompts (restaurer prompts custom + settings depuis backup)"
    as_runas "npm run data:import-prompts"
  fi
  if [[ $PRESERVE_ATTACHMENTS -eq 1 ]]; then
    step "data:import-attachments (restaurer pièces jointes LLM depuis backup)"
    as_runas "npm run data:import-attachments"
  fi
  if [[ $PRESERVE_ACTION_PLANS -eq 1 ]]; then
    step "data:import-action-plans (restaurer plans d'action depuis backup)"
    as_runas "npm run data:import-action-plans"
  fi
else
  step "prisma migrate deploy (non destructif, applique migrations en attente)"
  as_runas "cd back && npx prisma migrate deploy"
fi

step "Start $SERVICE + $RECO_SERVICE + attente ports $VITE_PORT/$NEST_PORT/$RECO_PORT"
systemctl start "$SERVICE"
systemctl start "$RECO_SERVICE"
for _ in $(seq 1 60); do
  if ss -tlnp 2>/dev/null | grep -q ":$VITE_PORT " \
     && ss -tlnp 2>/dev/null | grep -q ":$NEST_PORT " \
     && ss -tlnp 2>/dev/null | grep -q ":$RECO_PORT "; then
    break
  fi
  sleep 1
done

echo ""
echo "==> Staging à jour."
echo "    Branche : $(as_runas 'git rev-parse --abbrev-ref HEAD') @ $(as_runas 'git rev-parse --short HEAD')"
echo "    Service : $(systemctl is-active "$SERVICE") | reco : $(systemctl is-active "$RECO_SERVICE")"
echo "    URL     : $URL_PUBLIC"
echo "    Logs    : sudo journalctl -u $SERVICE -f"

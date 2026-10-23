#!/usr/bin/env bash
# Déploiement in-place de la stack prod sur la VM.
#
# Sans flag : build → cert → sync config → up -d → prisma migrate deploy
#             (non destructif, garde les données prod en l'état)
#
# --reset-data : en plus, db:reset (drop + remigrate + seed user demo) et
#             data:import (catalogue SILMO + exposants + scores reco) à exécuter
#             dans le container back. ⚠ DESTRUCTIF — efface les données prod.
#
# Pré-requis (one-time) : voir deploy/README.md.

set -euo pipefail

RESET_DATA=0
for arg in "$@"; do
  case "$arg" in
    --reset-data) RESET_DATA=1 ;;
    -h|--help)
      echo "Usage: $0 [--reset-data]"
      echo ""
      echo "  --reset-data   ⚠ DESTRUCTIF : db:reset + data:import dans le container"
      echo "                 prod. À utiliser uniquement quand on veut repartir d'une"
      echo "                 DB propre avec les CSV d'import (ex. première démo, refresh"
      echo "                 d'un environnement de test)."
      exit 0
      ;;
    *) echo "Option inconnue : $arg" >&2; exit 2 ;;
  esac
done

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"

PROD_DIR="${PROD_DIR:-/opt/comexposium_vas/deploy}"
# SSL_DIR contient toujours fullchain.pem + privkey.pem fournis manuellement par
# un Cloudflare Origin Certificate (validité 15 ans). Fallback self-signed si vide.
SSL_DIR="${SSL_DIR:-/etc/ssl/comexposium_vas}"
SSL_CN="${SSL_CN:-vas.comexposium.com}"
SSL_DAYS="${SSL_DAYS:-365}"

require_root_access() {
  if ! sudo -n true 2>/dev/null; then
    echo "Ce script a besoin de sudo (création /etc/ssl, sync /opt). Lance-le avec un user sudoer."
    exit 1
  fi
}

TOTAL_STEPS=4
[[ "$RESET_DATA" -eq 1 ]] && TOTAL_STEPS=5

step_build() {
  echo "==> [1/$TOTAL_STEPS] Build images Docker"
  bash "$SCRIPT_DIR/build-for-deploy.sh"
}

step_cert() {
  echo "==> [2/$TOTAL_STEPS] Cert TLS ($SSL_DIR)"
  sudo mkdir -p "$SSL_DIR"
  # Mode normal : cert fourni manuellement (Cloudflare Origin Certificate, 15 ans).
  if sudo test -f "$SSL_DIR/fullchain.pem" && sudo test -f "$SSL_DIR/privkey.pem"; then
    echo "    cert déjà présent dans $SSL_DIR, skip"
    return
  fi
  # Fallback self-signed (preview/démo sans CF — non utilisable derrière CF Full strict).
  sudo openssl req -x509 -newkey rsa:2048 -nodes \
    -days "$SSL_DAYS" \
    -keyout "$SSL_DIR/privkey.pem" \
    -out "$SSL_DIR/fullchain.pem" \
    -subj "/CN=$SSL_CN" \
    -addext "subjectAltName=DNS:$SSL_CN" 2>&1 | tail -2
  sudo chmod 644 "$SSL_DIR/fullchain.pem"
  sudo chmod 600 "$SSL_DIR/privkey.pem"
  echo "    cert self-signed généré (durée ${SSL_DAYS}j, CN/SAN=$SSL_CN)"
}

step_sync() {
  echo "==> [3/$TOTAL_STEPS] Sync config vers $PROD_DIR"
  sudo mkdir -p "$PROD_DIR/config"
  sudo cp "$SCRIPT_DIR/docker-compose.yml" "$PROD_DIR/"
  sudo cp "$SCRIPT_DIR/config/nginx.conf" "$PROD_DIR/config/"
  # Source de vérité de l'env prod : back/.env.prod (gitignored, édité localement).
  # On le pousse vers $PROD_DIR/.env.prod à chaque deploy.
  if ! test -f "$ROOT_DIR/back/.env.prod"; then
    echo "    ERREUR : back/.env.prod absent. Crée-le depuis back/.env.example (cf. README) puis relance."
    exit 1
  fi
  # Refus de pousser un env qui ouvrirait l'accès : secret de session devinable
  # ou tenant Entra ouvert à tout compte Microsoft (cf. check-env-security.sh).
  bash "$SCRIPT_DIR/check-env-security.sh" "$ROOT_DIR/back/.env.prod"
  sudo cp "$ROOT_DIR/back/.env.prod" "$PROD_DIR/.env.prod"
  sudo chmod 600 "$PROD_DIR/.env.prod"
}

compose_exec() {
  sudo docker compose --env-file "$PROD_DIR/.env.prod" -f "$PROD_DIR/docker-compose.yml" "$@"
}

step_up_and_migrate() {
  local label="docker compose up -d"
  [[ "$RESET_DATA" -eq 0 ]] && label="$label + prisma migrate deploy"
  echo "==> [4/$TOTAL_STEPS] $label"
  compose_exec up -d
  echo "    attente back healthy..."
  for i in {1..30}; do
    if compose_exec ps back --format json 2>/dev/null | grep -q '"Health":"healthy"'; then
      break
    fi
    sleep 2
  done
  # Avec --reset-data, step_reset_data fait `migrate reset --force` (drop +
  # replay sur DB vide) juste après — un `migrate deploy` préalable sur la DB
  # existante est inutile et peut bloquer si une nouvelle migration ajoute une
  # contrainte NOT NULL incompatible avec les données existantes.
  if [[ "$RESET_DATA" -eq 0 ]]; then
    compose_exec exec -T back npx prisma migrate deploy
  fi
}

step_reset_data() {
  echo "==> [5/$TOTAL_STEPS] ⚠ db:reset + data:import dans le container back"
  compose_exec exec -T back npm run db:reset
  compose_exec exec -T back npm run data:import
}

require_root_access
step_build
step_cert
step_sync
step_up_and_migrate
[[ "$RESET_DATA" -eq 1 ]] && step_reset_data
echo ""
echo "==> Déploiement terminé."
echo "    Prod    : https://vas.comexposium.com/"
echo "    Staging : https://vas-staging.comexposium.com/"
echo "    Logs    : sudo docker compose --env-file $PROD_DIR/.env.prod -f $PROD_DIR/docker-compose.yml logs -f"

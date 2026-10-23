#!/usr/bin/env bash
# Déploiement in-place de la stack VAS (prod), depuis le dossier extrait.
#
# Sans flag : build des images → cert TLS → docker compose up -d → migrations
#             Prisma (non destructif, conserve les données existantes).
#
# --reset-data : en plus, db:reset (drop + remigrate + seed) puis data:import
#             (catalogue + exposants + scores reco) dans le container back.
#             ⚠ DESTRUCTIF — efface toutes les données applicatives.
#
# Pré-requis : voir deploy/README.md (Docker + compose plugin, deploy/.env.prod
#              rempli, CSV d'entrée présents pour --reset-data).

set -euo pipefail

RESET_DATA=0
for arg in "$@"; do
  case "$arg" in
    --reset-data) RESET_DATA=1 ;;
    -h|--help)
      echo "Usage: $0 [--reset-data]"
      echo ""
      echo "  --reset-data   ⚠ DESTRUCTIF : db:reset + data:import dans le container."
      echo "                 À réserver à une remise à zéro voulue (premier déploiement,"
      echo "                 refresh d'un environnement de test, nouveaux CSV d'import)."
      exit 0
      ;;
    *) echo "Option inconnue : $arg" >&2; exit 2 ;;
  esac
done

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"  # = dossier deploy/
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"

ENV_FILE="$SCRIPT_DIR/.env.prod"
COMPOSE_FILE="$SCRIPT_DIR/docker-compose.yml"
# SSL_DIR contient fullchain.pem + privkey.pem (cf. deploy/README.md § TLS).
# Fallback self-signed si vide (preview/debug uniquement).
SSL_DIR="${SSL_DIR:-/etc/ssl/comexposium_vas}"
SSL_CN="${SSL_CN:-vas.comexposium.com}"
SSL_DAYS="${SSL_DAYS:-365}"

TOTAL_STEPS=4
[[ "$RESET_DATA" -eq 1 ]] && TOTAL_STEPS=5

compose() {
  docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" "$@"
}

step_check() {
  echo "==> [0/$TOTAL_STEPS] Pré-vol"
  command -v docker >/dev/null || { echo "ERREUR : docker introuvable." >&2; exit 1; }
  docker compose version >/dev/null 2>&1 || { echo "ERREUR : plugin docker compose absent." >&2; exit 1; }
  if [[ ! -f "$ENV_FILE" ]]; then
    echo "ERREUR : $ENV_FILE absent. Crée-le depuis back/.env.example (cf. deploy/README.md)." >&2
    exit 1
  fi
}

step_build() {
  echo "==> [1/$TOTAL_STEPS] Build des images Docker"
  bash "$SCRIPT_DIR/build-for-deploy.sh"
}

step_cert() {
  echo "==> [2/$TOTAL_STEPS] Cert TLS ($SSL_DIR)"
  mkdir -p "$SSL_DIR" 2>/dev/null || sudo mkdir -p "$SSL_DIR"
  if [[ -f "$SSL_DIR/fullchain.pem" && -f "$SSL_DIR/privkey.pem" ]]; then
    echo "    cert déjà présent, skip"
    return
  fi
  echo "    aucun cert trouvé → génération d'un self-signed (preview/debug uniquement)"
  openssl req -x509 -newkey rsa:2048 -nodes \
    -days "$SSL_DAYS" \
    -keyout "$SSL_DIR/privkey.pem" \
    -out "$SSL_DIR/fullchain.pem" \
    -subj "/CN=$SSL_CN" \
    -addext "subjectAltName=DNS:$SSL_CN" 2>&1 | tail -2
  chmod 644 "$SSL_DIR/fullchain.pem"; chmod 600 "$SSL_DIR/privkey.pem"
  echo "    ⚠ self-signed (durée ${SSL_DAYS}j, CN/SAN=$SSL_CN) — remplacer par un vrai cert en prod."
}

step_up_and_migrate() {
  local label="docker compose up -d"
  [[ "$RESET_DATA" -eq 0 ]] && label="$label + prisma migrate deploy"
  echo "==> [3/$TOTAL_STEPS] $label"
  compose up -d
  echo "    attente back healthy..."
  for _ in {1..30}; do
    if compose ps back --format json 2>/dev/null | grep -q '"Health":"healthy"'; then
      break
    fi
    sleep 2
  done
  # Avec --reset-data, migrate reset (drop + replay sur DB vide) suit juste après :
  # un migrate deploy préalable sur la DB existante est inutile.
  if [[ "$RESET_DATA" -eq 0 ]]; then
    compose exec -T back npx prisma migrate deploy
  fi
}

step_reset_data() {
  echo "==> [4/$TOTAL_STEPS] ⚠ db:reset + data:import dans le container back"
  compose exec -T back npm run db:reset
  compose exec -T back npm run data:import
}

step_check
step_build
step_cert
step_up_and_migrate
[[ "$RESET_DATA" -eq 1 ]] && step_reset_data
echo ""
echo "==> Déploiement terminé."
echo "    Logs : docker compose --env-file \"$ENV_FILE\" -f \"$COMPOSE_FILE\" logs -f"

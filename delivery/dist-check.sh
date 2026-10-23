#!/usr/bin/env bash
# Smoke-test du livrable : extrait la tarball dans /tmp, démarre la stack en
# isolation TOTALE de la prod qui tourne sur la même machine, vérifie que l'app
# répond et que la base contient des données, puis nettoie.
#
# Deux modes :
#   (défaut) OFFLINE  — aucun secret, intégrations externes désactivées. Démarre
#                       postgres + back + front + nginx, fait migrate + seed +
#                       data:import --catalog. Portable, rapide.
#   --full            — reprend les creds de back/.env.prod (datalake, Salesforce,
#                       Mistral) pour un TOUR COMPLET : reco fraîche + import total
#                       + auto-sync Salesforce. Garde-fous : Salesforce forcé en
#                       DRY-RUN (aucune écriture SF), datalake en lecture seule,
#                       et TOUS les chemins/ports/secrets d'isolation sont écrasés
#                       (la data prod /opt n'est JAMAIS montée, ports décalés).
#
# Isolation (les deux modes) : tags d'image dédiés (:distcheck), conteneurs
# suffixés -distcheck, projet compose `vas-distcheck` (volumes/réseau préfixés),
# ports hôte décalés (18080/18443), certs self-signed jetables, DB jetable.
#
# Usage :
#   bash delivery/dist-check.sh [--full] [--keep] [tarball]
#   DISTCHECK_HTTP_PORT=28080 bash delivery/dist-check.sh

set -euo pipefail

KEEP=0
FULL=0
TARBALL=""
for arg in "$@"; do
  case "$arg" in
    --keep) KEEP=1 ;;
    --full) FULL=1 ;;
    -h|--help) echo "Usage: $0 [--full] [--keep] [tarball]"; exit 0 ;;
    *) TARBALL="$arg" ;;
  esac
done

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"

if [[ -z "$TARBALL" ]]; then
  TARBALL="$(ls -t "$ROOT_DIR"/dist-delivery/*.tar.gz 2>/dev/null | head -1 || true)"
fi
if [[ -z "$TARBALL" || ! -f "$TARBALL" ]]; then
  echo "ERREUR : aucune tarball trouvée. Lance d'abord 'npm run deliver', ou passe le chemin." >&2
  exit 1
fi

PROJECT="vas-distcheck"
WORK="/tmp/vas-distcheck"
HTTP_PORT="${DISTCHECK_HTTP_PORT:-18080}"
HTTPS_PORT="${DISTCHECK_HTTPS_PORT:-18443}"
BACK_IMG="comexposium_vas-back:distcheck"
FRONT_IMG="comexposium_vas-front:distcheck"
RECO_IMG="comexposium_vas-reco:distcheck"
PGDB="vas_distcheck"; PGUSER="vas_dc"; PGPASS="distcheck_$(date +%s)"

ENVF="$WORK/deploy/.env.prod"
OVERRIDE="$WORK/deploy/docker-compose.distcheck.yml"
COMPOSE="$WORK/deploy/docker-compose.yml"
SSL_DIR="$WORK/ssl"
REAL_ENV="$ROOT_DIR/back/.env.prod"

dc() { docker compose -p "$PROJECT" --env-file "$ENVF" -f "$COMPOSE" -f "$OVERRIDE" "$@"; }

teardown() {
  local code=$?
  if [[ "$KEEP" -eq 1 ]]; then
    echo ""; echo "--keep : stack laissée en place. Nettoyage manuel :"
    echo "  docker compose -p $PROJECT --env-file $ENVF -f $COMPOSE -f $OVERRIDE down -v"
    echo "  rm -rf $WORK"
    return
  fi
  echo ""; echo "==> Nettoyage (teardown)"
  if [[ -f "$OVERRIDE" ]]; then dc down -v --remove-orphans >/dev/null 2>&1 || true; fi
  rm -rf "$WORK"
  exit "$code"
}
trap teardown EXIT INT TERM

fail() { echo ""; echo "✗ ÉCHEC : $*" >&2; exit 1; }

MODE_LABEL=$([[ "$FULL" -eq 1 ]] && echo "FULL (datalake + reco + SF dry-run)" || echo "OFFLINE (catalogue seul)")
echo "==> dist-check [$MODE_LABEL] : $TARBALL"

# --- Pré-vol ---
command -v docker >/dev/null || fail "docker introuvable."
docker compose version >/dev/null 2>&1 || fail "plugin docker compose absent."
for p in "$HTTP_PORT" "$HTTPS_PORT"; do
  if ss -ltn 2>/dev/null | grep -q ":$p "; then
    fail "port hôte :$p occupé. Surcharge via DISTCHECK_HTTP_PORT / DISTCHECK_HTTPS_PORT."
  fi
done
if [[ "$FULL" -eq 1 && ! -f "$REAL_ENV" ]]; then
  fail "--full requiert back/.env.prod (creds datalake/SF). Absent : $REAL_ENV"
fi

# --- 1. Extraction ---
echo "==> [1/7] Extraction dans $WORK"
rm -rf "$WORK"; mkdir -p "$WORK"
tar -xzf "$TARBALL" -C "$WORK" --strip-components=1
[[ -f "$COMPOSE" ]] || fail "docker-compose.yml absent de l'archive."
# Le container back (user app, UID 100) écrit dans /data/input (rapport d'import).
# Rendre la copie /tmp inscriptible.
find "$WORK/data/input" -type d -exec chmod 0777 {} + 2>/dev/null || true
find "$WORK/data/input" -type f -exec chmod 0666 {} + 2>/dev/null || true

# --- 2. Certs self-signed jetables ---
echo "==> [2/7] Certs self-signed jetables ($SSL_DIR)"
mkdir -p "$SSL_DIR"
openssl req -x509 -newkey rsa:2048 -nodes -days 7 \
  -keyout "$SSL_DIR/privkey.pem" -out "$SSL_DIR/fullchain.pem" \
  -subj "/CN=localhost" -addext "subjectAltName=DNS:localhost" >/dev/null 2>&1
chmod 644 "$SSL_DIR/fullchain.pem"; chmod 600 "$SSL_DIR/privkey.pem"

# --- 3. .env.prod de test ---
echo "==> [3/7] Génération du .env.prod de test"
SECRET="$(openssl rand -base64 32)"
if [[ "$FULL" -eq 1 ]]; then
  # Reprend les creds réels MAIS écrase tout ce qui touche à l'isolation / sécurité.
  # Clés écrasées (jamais héritées de la prod) :
  STRIP_RE='^[[:space:]]*(POSTGRES_DB|POSTGRES_USER|POSTGRES_PASSWORD|DATABASE_URL|BETTER_AUTH_SECRET|BETTER_AUTH_URL|FRONTEND_URL|PORT|NGINX_HTTP_PORT|NGINX_HTTPS_PORT|SSL_DIR|HOST_DATA_INPUT_DIR|HOST_ITEMS_IMAGE_DIR|BACKUP_OUTPUT_DIR|BACKUP_GROUP_GID|SF_TASK_SYNC_DRY_RUN|VAS_RECOMMENDER_URL|VAS_RECOMMENDER_CALLBACK_URL)='
  grep -vE "$STRIP_RE" "$REAL_ENV" > "$ENVF"
  cat >> "$ENVF" <<EOF

# ── Overrides dist-check --full (isolation + sécurité) ──
POSTGRES_DB=$PGDB
POSTGRES_USER=$PGUSER
POSTGRES_PASSWORD=$PGPASS
BETTER_AUTH_SECRET=$SECRET
BETTER_AUTH_URL=http://localhost:$HTTP_PORT
FRONTEND_URL=http://localhost:$HTTP_PORT
PORT=3000
NGINX_HTTP_PORT=$HTTP_PORT
NGINX_HTTPS_PORT=$HTTPS_PORT
SSL_DIR=$SSL_DIR
# HOST_DATA_INPUT_DIR / HOST_ITEMS_IMAGE_DIR volontairement NON redéfinis →
# le compose retombe sur ../data/input (la copie /tmp), JAMAIS la data prod /opt.
VAS_RECOMMENDER_URL=http://reco:8000
VAS_RECOMMENDER_CALLBACK_URL=http://back:3000/api/internal/reco-jobs/callback
# GARDE-FOU : aucune écriture Salesforce (joue auth/queries/cycle de vie à blanc).
SF_TASK_SYNC_DRY_RUN=true
EOF
else
  cat > "$ENVF" <<EOF
# .env.prod JETABLE généré par dist-check.sh — ne pas utiliser en prod.
POSTGRES_DB=$PGDB
POSTGRES_USER=$PGUSER
POSTGRES_PASSWORD=$PGPASS
BETTER_AUTH_SECRET=$SECRET
BETTER_AUTH_URL=http://localhost:$HTTP_PORT
FRONTEND_URL=http://localhost:$HTTP_PORT
PORT=3000
NGINX_HTTP_PORT=$HTTP_PORT
NGINX_HTTPS_PORT=$HTTPS_PORT
SSL_DIR=$SSL_DIR
COMEXPOSIUM_CURRENT_SESSION=SILMO PARIS 2026
COMEXPOSIUM_PREVIOUS_SESSION=SILMO PARIS 2025
# Intégrations externes laissées vides : le back démarre quand même
# (datalake / Salesforce / Mistral / Microsoft / reco désactivés).
EOF
fi
chmod 600 "$ENVF"

# --- 4. Override d'isolation (tags + noms de conteneurs dédiés) ---
cat > "$OVERRIDE" <<EOF
services:
  postgres:
    container_name: comexposium-vas-postgres-distcheck
  back:
    image: $BACK_IMG
    container_name: comexposium-vas-back-distcheck
  front:
    image: $FRONT_IMG
    container_name: comexposium-vas-front-distcheck
  reco:
    image: $RECO_IMG
    container_name: comexposium-vas-reco-distcheck
  nginx:
    container_name: comexposium-vas-proxy-distcheck
EOF

# --- 5. Build des images (tags :distcheck, n'écrase pas :latest de la prod) ---
echo "==> [4/7] Build images (tags :distcheck)"
( cd "$WORK" && docker build -q -f back/Dockerfile -t "$BACK_IMG" . >/dev/null )
( cd "$WORK" && docker build -q -f front/Dockerfile -t "$FRONT_IMG" . >/dev/null )
if [[ "$FULL" -eq 1 ]]; then
  echo "    + image reco (moteur de recommandation)"
  ( cd "$WORK" && docker build -q -f vas_recommender/Dockerfile -t "$RECO_IMG" . >/dev/null )
fi

# --- 6. Démarrage ---
SERVICES=(postgres back front nginx)
[[ "$FULL" -eq 1 ]] && SERVICES=(postgres back front reco nginx)
echo "==> [5/7] docker compose up (${SERVICES[*]})"
dc up -d "${SERVICES[@]}"

echo "    attente back healthy (max ~120s)..."
healthy=0
for _ in $(seq 1 60); do
  if dc ps back --format json 2>/dev/null | grep -q '"Health":"healthy"'; then healthy=1; break; fi
  sleep 2
done
[[ "$healthy" -eq 1 ]] || { dc logs --tail 40 back || true; fail "back n'est pas devenu healthy."; }
echo "    back healthy ✓"

if [[ "$FULL" -eq 1 ]]; then
  echo "    attente reco healthy (max ~120s)..."
  rh=0
  for _ in $(seq 1 60); do
    if dc ps reco --format json 2>/dev/null | grep -q '"Health":"healthy"'; then rh=1; break; fi
    sleep 2
  done
  [[ "$rh" -eq 1 ]] || { dc logs --tail 40 reco || true; fail "reco n'est pas devenu healthy."; }
  echo "    reco healthy ✓"
  # Le volume reco_generated peut être root-owned → permettre l'écriture des générations.
  dc exec -T -u 0 reco chown -R app:app /data/recommender/silmo-paris-2026/generated 2>/dev/null || true
fi

# --- 7. Données ---
if [[ "$FULL" -eq 1 ]]; then
  echo "==> [6/7] TOUR COMPLET (db:reset → datalake → reco → import total)"
  echo "    -- db:reset"
  dc exec -T back npm run --silent db:reset
  echo "    -- vas_recommender run (génération reco depuis le datalake) — peut durer plusieurs minutes"
  dc exec -T reco vas_recommender run --data-dir /data
  echo "    -- data:import-groups (inclus dans data:import --groups)"
  echo "    -- data:import (catalogue généré + exposants + prio + analyses + reco ; auto-sync SF en dry-run)"
  dc exec -T back npm run --silent data:import
else
  echo "==> [6/7] migrate deploy + db:seed + data:import --catalog"
  dc exec -T back npx prisma migrate deploy >/dev/null || fail "prisma migrate deploy a échoué."
  dc exec -T back npm run --silent db:seed >/dev/null || fail "db:seed a échoué."
  if dc exec -T back npm run --silent data:import -- --catalog >/tmp/distcheck-import.log 2>&1; then
    echo "    data:import --catalog ✓"
  else
    echo "    data:import --catalog : avertissement (voir /tmp/distcheck-import.log) — on continue"
  fi
fi

# --- Vérifications ---
echo "==> [7/7] Vérifications"
psql_q() { dc exec -T postgres psql -U "$PGUSER" -d "$PGDB" -tAc "$1" 2>/dev/null | tr -d '[:space:]'; }
dc exec -T postgres psql -U "$PGUSER" -d "$PGDB" -c "ANALYZE;" >/dev/null 2>&1 || true

USERS="$(psql_q 'SELECT count(*) FROM "user";')"; USERS="${USERS:-0}"
TOTAL="$(psql_q 'SELECT COALESCE(sum(n_live_tup),0)::bigint FROM pg_stat_user_tables;')"; TOTAL="${TOTAL:-0}"

echo ""
echo "    Top tables peuplées :"
dc exec -T postgres psql -U "$PGUSER" -d "$PGDB" -c \
  "SELECT relname, n_live_tup FROM pg_stat_user_tables WHERE n_live_tup>0 ORDER BY n_live_tup DESC LIMIT 12;" \
  2>/dev/null | sed 's/^/      /' || true

# App répond via nginx (https self-signed, -k).
HTTP_OK="non"
GQL="$(curl -sk -m 10 -X POST -H 'Content-Type: application/json' \
  --data '{"query":"{__typename}"}' "https://localhost:$HTTPS_PORT/graphql" 2>/dev/null || true)"
echo "$GQL" | grep -q '__typename' && HTTP_OK="oui"
ROOT_CODE="$(curl -sk -m 10 -o /dev/null -w '%{http_code}' "https://localhost:$HTTPS_PORT/" 2>/dev/null || echo 000)"

echo ""
echo "    ───────────── Résultat ─────────────"
echo "    Comptes seed (table user) : $USERS"
echo "    Lignes totales en base    : $TOTAL"
echo "    GraphQL via nginx         : $HTTP_OK"
echo "    Front (/) via nginx       : HTTP $ROOT_CODE"

if [[ "$FULL" -eq 1 ]]; then
  PRODUCTS="$(psql_q 'SELECT count(*) FROM expo_product;')"; PRODUCTS="${PRODUCTS:-0}"
  EXHIB="$(psql_q 'SELECT count(*) FROM expo_exhibitor;')"; EXHIB="${EXHIB:-0}"
  SCORES="$(psql_q 'SELECT count(*) FROM expo_exhibitor_product_score;')"; SCORES="${SCORES:-0}"
  PRIO="$(psql_q 'SELECT count(*) FROM expo_exhibitor_prio;')"; PRIO="${PRIO:-0}"
  TACHE="$(psql_q 'SELECT count(*) FROM expo_tache_sf;')"; TACHE="${TACHE:-0}"
  echo "    Produits catalogue        : $PRODUCTS"
  echo "    Exposants                 : $EXHIB"
  echo "    Scores reco               : $SCORES"
  echo "    Priorisations             : $PRIO"
  echo "    Tâches SF (DRY-RUN, 0 écriture réelle) : $TACHE"
fi
echo "    ─────────────────────────────────────"

# --- Verdict ---
[[ "$HTTP_OK" == "oui" ]] || fail "l'API GraphQL ne répond pas via nginx."
if [[ "$FULL" -eq 1 ]]; then
  [[ "$PRODUCTS" -ge 1 ]] || fail "aucun produit catalogue importé."
  [[ "$EXHIB" -ge 1 ]]    || fail "aucun exposant importé."
  [[ "$SCORES" -ge 1 ]]   || fail "aucun score de recommandation (génération reco vide ?)."
  echo ""
  echo "✓ dist-check FULL OK — tour complet : datalake lu, reco générée, import total,"
  echo "  auto-sync Salesforce joué EN DRY-RUN (aucune écriture SF), app servie via nginx."
else
  [[ "$USERS" -ge 1 ]]  || fail "aucun compte seed en base (attendu ≥ 1)."
  [[ "$TOTAL" -ge 8 ]]  || fail "trop peu de données en base (total=$TOTAL, attendu ≥ 8)."
  echo ""
  echo "✓ dist-check OK — l'archive démarre, l'app répond et la base contient des données."
fi

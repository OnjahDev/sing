#!/usr/bin/env bash
# Refuse de déployer un .env qui ouvrirait l'accès à l'application. Pendant shell
# des garde-fous du back, pour que l'erreur tombe AVANT que le fichier ne parte :
#   - BETTER_AUTH_SECRET (back/src/better-auth-secret.ts) : signe les sessions,
#     une valeur devinable permet de forger une session ADMIN ;
#   - MICROSOFT_TENANT_ID (back/src/microsoft-tenant.ts) : seul contrôle d'accès,
#     tout profil authentifié sans EmailRoleGrant obtient MANAGER.
#
# Usage : check-env-security.sh <fichier .env>
# Sort 0 si tout est correct, 1 au premier problème rencontré.
set -euo pipefail

env_file="${1:?usage: check-env-security.sh <fichier .env>}"
if [[ ! -f "$env_file" ]]; then
  echo "    ERREUR : $env_file introuvable." >&2
  exit 1
fi

# Dernière affectation non commentée de la clé, guillemets et espaces retirés.
read_env_var() {
  local line
  line=$(grep -E "^[[:space:]]*(export[[:space:]]+)?$1[[:space:]]*=" "$env_file" | tail -1) || true
  [[ -z "$line" ]] && return 0
  printf '%s' "${line#*=}" | sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//' \
    -e 's/^"\(.*\)"$/\1/' -e "s/^'\(.*\)'\$/\1/"
}

fail() {
  echo "" >&2
  echo "    ERREUR : $1" >&2
  echo "    Fichier : $env_file" >&2
  shift
  for line in "$@"; do echo "    $line" >&2; done
  echo "" >&2
  exit 1
}

# --- Secret de session -------------------------------------------------------
secret="$(read_env_var BETTER_AUTH_SECRET)"
if [[ -z "$secret" ]]; then
  fail "BETTER_AUTH_SECRET absent ou vide." \
    "Les sessions seraient signées avec une valeur connue : n'importe qui pourrait" \
    "forger une session ADMIN. → openssl rand -base64 32"
fi
case "$secret" in
  dev-secret-change-me | change-me-use-at-least-32-random-characters-ok!!)
    fail "BETTER_AUTH_SECRET vaut une valeur d'exemple publiée dans le dépôt." \
      "Elle ne protège rien. → openssl rand -base64 32"
    ;;
esac
if (( ${#secret} < 32 )); then
  fail "BETTER_AUTH_SECRET fait ${#secret} caractères, il en faut au moins 32." \
    "→ openssl rand -base64 32"
fi
echo "    Secret de session : ${#secret} caractères — OK."

# --- Tenant Entra ------------------------------------------------------------
if [[ -z "$(read_env_var MICROSOFT_CLIENT_ID)" ]]; then
  echo "    SSO Microsoft non configuré dans $(basename "$env_file") — contrôle du tenant sans objet."
  exit 0
fi

tenant="$(read_env_var MICROSOFT_TENANT_ID)"
allow_any="$(read_env_var MICROSOFT_ALLOW_ANY_TENANT | tr '[:upper:]' '[:lower:]')"

if [[ "$allow_any" == "true" ]]; then
  echo "    ⚠ MICROSOFT_ALLOW_ANY_TENANT=true dans $(basename "$env_file") : SSO ouvert à tout compte Microsoft, assumé explicitement."
  exit 0
fi

tenant_hint_1="Tout compte Microsoft pourrait se connecter et obtiendrait le rôle MANAGER"
tenant_hint_2="(cf. AuthScopeService : pas de whitelist derrière le filtrage Entra)."
tenant_hint_3="→ renseignez le GUID du tenant, ou MICROSOFT_ALLOW_ANY_TENANT=true si c'est voulu."

[[ -z "$tenant" ]] && fail "MICROSOFT_TENANT_ID absent ou vide alors que le SSO Microsoft est configuré." \
  "$tenant_hint_1" "$tenant_hint_2" "$tenant_hint_3"
case "$(printf '%s' "$tenant" | tr '[:upper:]' '[:lower:]')" in
  common | organizations | consumers)
    fail "MICROSOFT_TENANT_ID vaut « $tenant », qui accepte des comptes extérieurs à l'annuaire." \
      "$tenant_hint_1" "$tenant_hint_2" "$tenant_hint_3"
    ;;
esac

echo "    Tenant Entra restreint (${tenant:0:8}…) — OK."

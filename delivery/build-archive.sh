#!/usr/bin/env bash
# Produit l'archive de livraison Comexposium : un snapshot de code prod-only,
# autoporteur, sans dépôt git ni outillage interne.
#
# Principe :
#   1. `git archive <ref>` → uniquement les fichiers COMMITÉS (donc pas de
#      node_modules, pas de .env, pas de secret, pas de .git).
#   2. élagage des artefacts internes (CI, plans, cli-admin, scripts staging…).
#   3. superposition des docs de livraison (delivery/overlay/ → racine).
#   4. tar.gz + empreinte sha256.
#
# Usage :
#   bash delivery/build-archive.sh [ref]      # ref défaut = HEAD
#   DELIVERY_OUT_DIR=/tmp bash delivery/build-archive.sh main
#
# La sortie va dans $DELIVERY_OUT_DIR (défaut : <repo>/dist-delivery/, gitignored).

set -euo pipefail

REF="${1:-HEAD}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
OVERLAY_DIR="$SCRIPT_DIR/overlay"

cd "$ROOT_DIR"

# Vérifie que la ref existe.
if ! git rev-parse --verify --quiet "$REF^{commit}" >/dev/null; then
  echo "ERREUR : ref git introuvable : '$REF'" >&2
  exit 1
fi

SHORT="$(git rev-parse --short "$REF")"
# Date du commit (déterministe, indépendante de l'horloge locale).
DATE="$(git show -s --format=%cd --date=format:%Y%m%d "$REF")"
NAME="comexposium_vas-livraison-$DATE"
OUT_DIR="${DELIVERY_OUT_DIR:-$ROOT_DIR/dist-delivery}"
STAGE="$OUT_DIR/$NAME"
TARBALL="$OUT_DIR/$NAME.tar.gz"

# Chemins internes élagués (en plus de ce que git archive exclut déjà :
# node_modules, .env, .git, logs… via .gitignore).
PRUNE=(
  ".cursor"
  ".gitlab-ci.yml"
  "cli-admin"
  "delivery"
  "knowledge"                              # docs internes ; seule la note de vigilance est livrée (overlay → docs/)
  "deploy/README.md"                       # remplacé par le guide de livraison
  "deploy/staging-refresh.sh"
  "deploy/prod-refresh.sh"
  "deploy/vas-recommender-staging.service"
  "deploy/notes"
  "deploy/logs"
)

echo "==> Livraison depuis '$REF' ($SHORT, commit du $DATE)"
echo "    sortie : $TARBALL"

# 1. Stage propre.
rm -rf "$STAGE" "$TARBALL"
mkdir -p "$STAGE"

# 2. Export du commité.
echo "==> git archive → stage"
git archive "$REF" | tar -x -C "$STAGE"

# 3. Élagage.
echo "==> élagage des artefacts internes"
for p in "${PRUNE[@]}"; do
  if [[ -e "$STAGE/$p" ]]; then
    rm -rf "$STAGE/$p"
    echo "    - $p"
  fi
done

# 4. Overlay des docs de livraison.
echo "==> overlay des docs de livraison"
cp -a "$OVERLAY_DIR/." "$STAGE/"

# 4b. Retrait des scripts npm internes (outillage non livré) du package.json racine.
#     On NE touche PAS à `workspaces` : cli-admin y reste pour garder `npm ci` en
#     phase avec package-lock.json (le build Docker en dépend). Seuls les scripts
#     pointant vers des dossiers élagués sont retirés (cosmétique, sans impact lock).
echo "==> nettoyage des scripts internes du package.json"
node -e '
  const fs = require("fs");
  const p = process.argv[1];
  const j = JSON.parse(fs.readFileSync(p, "utf8"));
  for (const k of ["admin", "admin:build", "deliver", "dist-check"]) {
    if (j.scripts) delete j.scripts[k];
  }
  fs.writeFileSync(p, JSON.stringify(j, null, 2) + "\n");
' "$STAGE/package.json"

# 5. Garde-fou sécurité : aucun secret ne doit avoir survécu.
echo "==> contrôle anti-secret"
LEAKS="$(find "$STAGE" \
  \( -name '.env' -o -name '.env.*' ! -name '.env.example' \
     -o -name '*.key' -o -name '*.pem' -o -name 'pat' -o -name '*.pat' -o -name '*.token' \) \
  -type f 2>/dev/null || true)"
if [[ -n "$LEAKS" ]]; then
  echo "ERREUR : fichiers potentiellement sensibles dans l'archive :" >&2
  echo "$LEAKS" >&2
  rm -rf "$STAGE"
  exit 1
fi

# 6. Tarball + empreinte.
echo "==> tar.gz"
tar -czf "$TARBALL" -C "$OUT_DIR" "$NAME"
( cd "$OUT_DIR" && sha256sum "$NAME.tar.gz" > "$NAME.tar.gz.sha256" )

# 7. Nettoyage du stage non compressé (on ne garde que l'archive + l'empreinte).
rm -rf "$STAGE"

SIZE="$(du -h "$TARBALL" | cut -f1)"
FILES="$(tar -tzf "$TARBALL" | grep -vc '/$' || true)"

echo ""
echo "==> OK"
echo "    Archive    : $TARBALL ($SIZE, $FILES fichiers)"
echo "    Empreinte  : $TARBALL.sha256"
echo ""
echo "    Vérifier   : tar -tzf \"$TARBALL\" | less"
echo "    Transmettre : l'archive + le .sha256 (par un canal sûr)."

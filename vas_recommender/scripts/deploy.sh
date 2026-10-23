#!/usr/bin/env bash
# Deploie vas_recommender dans /opt/vas_recommender.
#
# Build un wheel via Poetry, cree un venv autonome a /opt/vas_recommender,
# y installe le wheel, puis pose un symlink dans /usr/local/bin pour que tous
# les utilisateurs de la machine puissent invoquer `vas_recommender`.
#
# Usage    : ./scripts/deploy.sh
# Override : TARGET_DIR=/opt/foo LINK_PATH=/usr/local/bin/foo ./scripts/deploy.sh

set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TARGET_DIR="${TARGET_DIR:-/opt/vas_recommender}"
LINK_PATH="${LINK_PATH:-/usr/local/bin/vas_recommender}"
BIN_NAME="$(basename "$LINK_PATH")"

if [[ ! -f "$PROJECT_DIR/pyproject.toml" ]]; then
    echo "Erreur : pyproject.toml introuvable dans $PROJECT_DIR" >&2
    exit 1
fi

if ! command -v poetry >/dev/null 2>&1; then
    echo "Erreur : poetry n'est pas dans le PATH." >&2
    echo "Installe Poetry 2.3.4 : curl -sSL https://install.python-poetry.org | POETRY_VERSION=2.3.4 python3 -" >&2
    exit 1
fi

poetry_version="$(poetry --version 2>/dev/null | awk '{print $2}' | tr -d '()')"
if [[ "${poetry_version%%.*}" -lt 2 ]]; then
    echo "Erreur : Poetry 2.3.4 requis (trouvé : ${poetry_version:-inconnu})." >&2
    echo "Installe : curl -sSL https://install.python-poetry.org | POETRY_VERSION=2.3.4 python3 -" >&2
    exit 1
fi

if ! command -v python3 >/dev/null 2>&1; then
    echo "Erreur : python3 n'est pas dans le PATH." >&2
    exit 1
fi

echo "[1/6] Build du wheel via Poetry"
cd "$PROJECT_DIR"
rm -rf dist/
poetry build -f wheel
WHEEL_PATH="$(ls -1 dist/*.whl | head -n 1)"
echo "       -> $WHEEL_PATH"

echo "[2/6] Demande des privileges sudo (mise en cache pour la suite)"
sudo -v

echo "[3/6] Reset de $TARGET_DIR"
sudo rm -rf "$TARGET_DIR"
sudo mkdir -p "$TARGET_DIR"
sudo chown "$USER:$USER" "$TARGET_DIR"

echo "[4/6] Creation du venv et install du wheel"
python3 -m venv "$TARGET_DIR"
"$TARGET_DIR/bin/pip" install --quiet --upgrade pip
"$TARGET_DIR/bin/pip" install --quiet "$PROJECT_DIR/$WHEEL_PATH"

echo "[5/6] Verrouillage des permissions (root:root, lecture pour tous)"
sudo chown -R root:root "$TARGET_DIR"
sudo chmod -R go-w,a+rX "$TARGET_DIR"

echo "[6/6] Symlink $LINK_PATH -> $TARGET_DIR/bin/$BIN_NAME"
sudo ln -sfn "$TARGET_DIR/bin/$BIN_NAME" "$LINK_PATH"

echo
echo "Deploiement OK. Test :"
"$LINK_PATH"

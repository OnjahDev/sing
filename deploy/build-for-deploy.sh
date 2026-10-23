#!/usr/bin/env bash
# Build des images Docker back/front/reco en place sur la VM cible.
# Utilisation : depuis n'importe où, `bash deploy/build-for-deploy.sh`.

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"

BACK_IMAGE="comexposium_vas-back:latest"
FRONT_IMAGE="comexposium_vas-front:latest"
RECO_IMAGE="comexposium_vas-reco:latest"

cd "$ROOT_DIR"

echo "==> Build back image ($BACK_IMAGE)"
docker build -f back/Dockerfile -t "$BACK_IMAGE" .

echo "==> Build front image ($FRONT_IMAGE)"
docker build -f front/Dockerfile -t "$FRONT_IMAGE" .

echo "==> Build reco image ($RECO_IMAGE)"
docker build -f vas_recommender/Dockerfile -t "$RECO_IMAGE" .

echo "==> OK"
docker images --format 'table {{.Repository}}:{{.Tag}}\t{{.Size}}' \
  | grep -E '^comexposium_vas-(back|front|reco):latest' || true

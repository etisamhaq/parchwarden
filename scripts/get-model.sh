#!/bin/sh
# Download a model while online. The running model server has no internet access.
set -eu
[ $# -eq 1 ] || { echo "Usage: scripts/get-model.sh <model name>"; exit 1; }
cd "$(dirname "$0")/.."
docker run --rm -v parchwarden_models:/root/.ollama --entrypoint sh ollama/ollama \
  -c 'ollama serve >/dev/null 2>&1 & until ollama list >/dev/null 2>&1; do sleep 1; done; ollama pull "$1"' sh "$1"

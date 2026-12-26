#!/bin/sh
# Create .env with fresh secrets. Never overwrites an existing file.
set -eu
cd "$(dirname "$0")/.."
[ ! -e .env ] || { echo ".env already exists, so nothing was changed."; exit 0; }
umask 077
random() { head -c "$1" /dev/urandom | base64 | tr -d '\n' | tr '+/' '-_'; }
cat > .env <<EOF
SECRET_KEY=$(random 48)
DB_PASSWORD=$(random 24 | tr -d '=')
# Without this key the stored contracts cannot be read. Keep a copy somewhere
# safe, away from the database backups.
DATA_ENCRYPTION_KEYS=$(random 32)
ALLOWED_HOSTS=localhost,127.0.0.1
PRIVATE_LLM_BASE_URL=http://model:11434/v1
PRIVATE_LLM_MODEL=
PRIVATE_LLM_TIMEOUT=600
# Languages of scanned contracts, joined with +: eng deu fra ita nld por spa
OCR_LANGUAGES=eng
EOF
echo "Created .env. Set PRIVATE_LLM_MODEL in it, and store DATA_ENCRYPTION_KEYS somewhere safe."

#!/bin/sh
# Replace the database with a backup. Needs the encryption key from that time.
set -eu
[ $# -eq 2 ] && [ "$2" = "--replace-everything" ] && [ -s "$1" ] || {
  echo "Usage: scripts/restore.sh <file> --replace-everything"; exit 1; }
file=$(realpath "$1")
cd "$(dirname "$0")/.."
docker compose stop backend worker
docker compose exec -T db pg_restore -U parchwarden -d parchwarden --clean --if-exists --single-transaction < "$file"
docker compose start backend worker
echo "Restored $file. Contracts deleted since that backup are back until their deletion date."

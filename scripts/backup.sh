#!/bin/sh
# Save the database. Contract text inside stays encrypted, but vendor names,
# titles and user emails do not, so protect the file. The key is not included.
set -eu
cd "$(dirname "$0")/.."
mkdir -p backups
umask 077
file="backups/parchwarden-$(date +%Y%m%d-%H%M%S).dump"
docker compose exec -T db pg_dump -U parchwarden -Fc parchwarden > "$file.part"
mv "$file.part" "$file"
echo "Saved $file"

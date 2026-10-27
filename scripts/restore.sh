#!/bin/bash
# Restore an encrypted backup into a NEW database: ./scripts/restore.sh <file.dump.age> <dbname>
# Never touches the live `forge` database: no -C, no --clean, refuses dbname `forge`.
set -euo pipefail

cd "$(dirname "$0")/.."

if [ "$#" -ne 2 ]; then
  echo "usage: $0 <file.dump.age> <dbname>" >&2
  exit 2
fi
FILE="$1"
DB="$2"

if [ "$DB" = "forge" ]; then
  echo "ERROR refusing to restore into the live database 'forge'" >&2
  exit 2
fi
if ! [[ "$DB" =~ ^[a-z_][a-z0-9_]*$ ]]; then
  echo "ERROR dbname must match [a-z_][a-z0-9_]*" >&2
  exit 2
fi
if [ ! -f "$FILE" ]; then
  echo "ERROR no such file: $FILE" >&2
  exit 2
fi

COMPOSE=(docker compose --env-file /Users/xuantai/.config/forge/forge.env -p forge)

# createdb fails if the database already exists, which stops us before any restore.
"${COMPOSE[@]}" exec -T postgres createdb -U forge "$DB"
age -d -i "$HOME/.config/forge/backup.key" "$FILE" |
  "${COMPOSE[@]}" exec -T postgres pg_restore -U forge --no-owner -d "$DB"
echo "restored $FILE into $DB"

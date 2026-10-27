#!/bin/bash
# Restore an encrypted backup into a NEW database: ./scripts/restore.sh <file.dump.age> <dbname>
# Never touches the live `forge` database: no -C, no --clean, refuses dbname `forge`.
set -euo pipefail

if [ "$#" -ne 2 ]; then
  echo "usage: $0 <file.dump.age> <dbname>" >&2
  exit 2
fi
DB="$2"
KEY="$HOME/.config/forge/backup.key"

if [ "$DB" = "forge" ]; then
  echo "ERROR refusing to restore into the live database 'forge'" >&2
  exit 2
fi
if ! [[ "$DB" =~ ^[a-z_][a-z0-9_]*$ ]]; then
  echo "ERROR dbname must match [a-z_][a-z0-9_]*" >&2
  exit 2
fi
if [ ! -f "$1" ] || [ ! -r "$1" ]; then
  echo "ERROR backup file missing or unreadable: $1" >&2
  exit 2
fi
if [ ! -f "$KEY" ] || [ ! -r "$KEY" ]; then
  echo "ERROR key file missing or unreadable: $KEY" >&2
  exit 2
fi

# Resolve to an absolute path before changing directory.
FILE="$(cd "$(dirname "$1")" && pwd)/$(basename "$1")"
cd "$(dirname "$0")/.."

COMPOSE=(docker compose --env-file "$HOME/.config/forge/forge.env" -p forge)

# Decrypt the whole file once before creating anything (dumps are small).
if ! age -d -i "$KEY" "$FILE" > /dev/null; then
  echo "ERROR cannot decrypt $FILE with $KEY; nothing was created" >&2
  exit 1
fi

# createdb fails if the database already exists, which stops us before any restore.
"${COMPOSE[@]}" exec -T postgres createdb -U forge -T template0 "$DB"

# From here on THIS run owns $DB: drop it again if the restore fails.
if ! age -d -i "$KEY" "$FILE" | "${COMPOSE[@]}" exec -T postgres pg_restore -U forge --no-owner -d "$DB"; then
  echo "ERROR pg_restore failed; dropping the database this run created: $DB" >&2
  "${COMPOSE[@]}" exec -T postgres dropdb -U forge "$DB" || echo "ERROR could not drop $DB, remove it by hand" >&2
  exit 1
fi
echo "restored $FILE into $DB"

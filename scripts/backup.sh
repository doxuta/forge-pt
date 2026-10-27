#!/bin/bash
# Nightly encrypted Postgres backup: pg_dump -Fc | age -> iCloud Drive.
# Run by launchd (deploy/launchd/com.forge.backup.plist) or by hand: ./scripts/backup.sh
set -euo pipefail

# Compose files and relative paths live at the repo root.
cd "$(dirname "$0")/.."

COMPOSE=(docker compose --env-file /Users/xuantai/.config/forge/forge.env -p forge)
RECIPIENTS="$HOME/.config/forge/backup.pub"
DEST_DIR="$HOME/Library/Mobile Documents/com~apple~CloudDocs/ForgeBackups"
KEEP_DAYS=30

log() { echo "$(date '+%Y-%m-%d %H:%M:%S') backup: $*"; }

# After a wake from sleep Docker may not be up yet: wait up to ~5 minutes.
log "waiting for postgres"
ready=0
for _ in $(seq 1 60); do
  if "${COMPOSE[@]}" exec -T postgres pg_isready -U forge -d forge -q >/dev/null 2>&1; then
    ready=1
    break
  fi
  sleep 5
done
if [ "$ready" != 1 ]; then
  log "ERROR postgres not ready after 5 minutes"
  exit 1
fi

mkdir -p "$DEST_DIR"
OUT="$DEST_DIR/forge-$(date +%F).dump.age"
TMP="$OUT.tmp"
trap 'rm -f "$TMP"' EXIT

log "dumping to $OUT"
"${COMPOSE[@]}" exec -T postgres pg_dump -U forge -Fc forge | age -R "$RECIPIENTS" > "$TMP"
test -s "$TMP"
mv "$TMP" "$OUT"
log "wrote $(wc -c < "$OUT" | tr -d ' ') bytes"

# Prune only this folder, only our own file pattern.
find "$DEST_DIR" -maxdepth 1 -type f -name 'forge-*.dump.age' -mtime +"$KEEP_DAYS" -print -delete |
  while read -r old; do log "pruned $old"; done

log "ok"

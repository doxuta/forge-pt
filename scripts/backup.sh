#!/bin/bash
# Encrypted Postgres backup: pg_dump -Fc | age -> a folder in iCloud Drive.
# Run nightly by launchd (deploy/launchd/com.forge.backup.plist).
#
# The plaintext dump only exists in pipes: container stdout -> age -> .tmp file.
#
# Default destination is .../ForgeBackups/nightly/, a folder the launchd job creates
# itself. macOS only lets the job list/prune/replace files it created (com.apple.macl),
# so manual runs must NOT write there: set FORGE_BACKUP_DEST to another folder, e.g.
#   FORGE_BACKUP_DEST="$HOME/.config/forge/backups" ./scripts/backup.sh
set -euo pipefail

# Compose files and relative paths live at the repo root.
cd "$(dirname "$0")/.."

COMPOSE=(docker compose --env-file "$HOME/.config/forge/forge.env" -p forge)
RECIPIENTS="$HOME/.config/forge/backup.pub"
DEST_DIR="${FORGE_BACKUP_DEST:-$HOME/Library/Mobile Documents/com~apple~CloudDocs/ForgeBackups/nightly}"
KEEP_DAYS=30

log() { echo "$(date '+%Y-%m-%d %H:%M:%S') backup: $*"; }

TMP=""
FAIL_LINE=""
trap 'FAIL_LINE=$LINENO' ERR
trap 'rc=$?; if [ -n "$TMP" ]; then rm -f "$TMP"; fi; if [ "$rc" -ne 0 ]; then log "ERROR exit $rc (line ${FAIL_LINE:-?})"; fi; exit "$rc"' EXIT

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
  log "postgres not ready after 5 minutes"
  exit 1
fi

mkdir -p "$DEST_DIR"
OUT="$DEST_DIR/forge-$(date +%Y-%m-%d-%H%M%S).dump.age"
TMP="$OUT.tmp"

log "dumping to $OUT"
"${COMPOSE[@]}" exec -T postgres pg_dump -U forge -Fc forge | age -R "$RECIPIENTS" > "$TMP"
test -s "$TMP"
mv "$TMP" "$OUT"
TMP=""

# Prune only inside DEST_DIR, only our own file pattern, only after a successful write.
find "$DEST_DIR" -maxdepth 1 -name 'forge-*.dump.age' -mtime +"$KEEP_DAYS" -print -delete |
  while read -r old; do log "pruned $old"; done

log "ok $OUT $(wc -c < "$OUT" | tr -d ' ')"

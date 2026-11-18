#!/bin/bash
# Encrypted Postgres backup: pg_dump -Fc | age -> a local folder, then a private git repo.
# Run nightly by launchd (deploy/launchd/com.forge.backup.plist).
#
# The plaintext dump only exists in pipes: container stdout -> age -> .tmp file.
#
# FORGE_BACKUP_DEST (absolute path, required) is the local folder: ~/.config/forge/backups.
# Not iCloud Drive: macOS (TCC) let the job write there but not list or prune it, so every run
# ended in an error, and with iCloud full nothing left the Mac anyway.
#
# FORGE_BACKUP_GIT (optional) is a clone of the private backup repo. The new dump is copied in,
# committed and pushed: the copy that survives this Mac. The dump is encrypted to backup.pub, so
# the repo holds nothing readable without backup.key, which must be kept somewhere else too.
set -euo pipefail

# Compose files and relative paths live at the repo root.
cd "$(dirname "$0")/.."

COMPOSE=(docker compose --env-file "$HOME/.config/forge/forge.env" -p forge)
RECIPIENTS="$HOME/.config/forge/backup.pub"
DEST_DIR="${FORGE_BACKUP_DEST:-}"
GIT_REPO="${FORGE_BACKUP_GIT:-}"
KEEP_DAYS=30

log() { echo "$(date '+%Y-%m-%d %H:%M:%S') backup: $*"; }

TMP=""
FAIL_LINE=""
on_exit() {
  local rc=$?
  if [ -n "$TMP" ]; then rm -f "$TMP"; fi
  if [ "$rc" -ne 0 ]; then
    log "ERROR exit $rc (line ${FAIL_LINE:-?})"
    # Best effort: nobody reads the log, so also raise a macOS notification. It may be
    # suppressed (Focus, notification settings) and must never change the exit code.
    osascript -e "display notification \"Sao lưu Forge lỗi (exit $rc). Xem ~/Library/Logs/forge-backup.log\" with title \"Forge\"" >/dev/null 2>&1 || true
  fi
  exit "$rc"
}
trap 'FAIL_LINE=$LINENO' ERR
trap on_exit EXIT

case "$DEST_DIR" in
  /?*) ;;
  *)
    log "ERROR FORGE_BACKUP_DEST must be set to an absolute path (got '${DEST_DIR}'). Usage: FORGE_BACKUP_DEST=/abs/dir $0"
    exit 2
    ;;
esac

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
find "$DEST_DIR" -mindepth 1 -maxdepth 1 -type f -name 'forge-*.dump.age' -mtime +"$KEEP_DAYS" -print -delete |
  while read -r old; do log "pruned $old"; done

log "ok $OUT $(wc -c < "$OUT" | tr -d ' ')"

# Off-site. After the local file is safe: a push that fails ends the run with an error (the log
# and the notification say so) and leaves that file where it is. The repo's tree keeps KEEP_DAYS
# of dumps like the local folder; its history keeps every one.
if [ -n "$GIT_REPO" ]; then
  cp "$OUT" "$GIT_REPO/"
  find "$GIT_REPO" -mindepth 1 -maxdepth 1 -type f -name 'forge-*.dump.age' -mtime +"$KEEP_DAYS" -delete
  git -C "$GIT_REPO" add -A
  git -C "$GIT_REPO" -c user.name="Forge backup" -c user.email="backup@forge.invalid" \
    commit -q -m "backup $(basename "$OUT")"
  git -C "$GIT_REPO" push -q origin HEAD
  log "pushed $(basename "$OUT")"
fi

# The whole run went through (dump written, and pushed when a repo is set): the watcher
# (scripts/watch.sh) reads this stamp's age. Not matched by the prune pattern above.
touch "$DEST_DIR/.last-ok"

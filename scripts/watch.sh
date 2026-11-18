#!/bin/bash
# Keeps the Forge stack up and says when it is not. launchd runs it at login and every five
# minutes (deploy/launchd/com.forge.watch.plist); docs/ops/watch.md has the how-to.
#
# Each run, in order, stopping at the first thing it had to act on:
#   1. Docker is not running: start Docker Desktop (the containers restart with it).
#   2. A container of the stack is not running: docker compose up -d --no-build.
#   3. The API does not answer /api/health inside its container twice in a row: restart it.
#   4. The public address does not answer for 15 minutes while the API does: say so.
#   5. The nightly backup has not finished for more than 26 hours: say so.
# "Say so" is one push to the owner's phone (apps/api/src/ops-notify.ts), or a macOS notification
# when the phone cannot be reached; each kind at most once a day. It never touches data.
#
# Off switch: `touch ~/.config/forge/watch.off` (for a deliberate stop of Docker); rm to resume.
# A sleeping Mac runs nothing: launchd fires again on wake.
set -uo pipefail
cd "$(dirname "$0")/.."

CONF="$HOME/.config/forge"
[ -e "$CONF/watch.off" ] && exit 0

COMPOSE=(docker compose --env-file "$CONF/forge.env" -p forge)
SERVICES="api postgres tailscale"
STATE="$CONF/watch.state"
BACKUP_OK="${FORGE_BACKUP_DEST:-$CONF/backups}/.last-ok"
HEALTH_URL="${FORGE_HEALTH_URL:-https://forge.tail165c5b.ts.net/api/health}"

log() { echo "$(date '+%Y-%m-%d %H:%M:%S') watch: $*"; }

# State between runs: one "key value" line per key.
get() { [ -f "$STATE" ] && awk -v k="$1" '$1 == k { print $2 }' "$STATE"; }
put() {
  { [ -f "$STATE" ] && grep -v "^$1 " "$STATE"; echo "$1 $2"; } > "$STATE.tmp"
  mv "$STATE.tmp" "$STATE"
}
# Counts consecutive runs a problem was seen in; prints the new count.
bump() {
  local n=$(($(get "$1" || true) + 1))
  put "$1" "$n"
  echo "$n"
}

on_mac() {
  osascript -e 'on run a' -e 'display notification (item 1 of a) with title "Forge"' -e 'end run' "$1" \
    >/dev/null 2>&1 || true
}
# notify KEY TEXT: once a day per key. The phone first; this Mac when the push did not go out.
notify() {
  local today
  today=$(date +%F)
  [ "$(get "told_$1")" = "$today" ] && return 0
  if "${COMPOSE[@]}" exec -T api node apps/api/src/ops-notify.ts "$2" >/dev/null 2>&1; then
    log "told the phone: $2"
  else
    on_mac "$2"
    log "told this Mac only: $2"
  fi
  put "told_$1" "$today"
}

# 1. Docker.
if ! docker info >/dev/null 2>&1; then
  n=$(bump docker_down)
  put was_down 1
  log "docker is not running (run $n): starting Docker Desktop"
  open -ga Docker
  # No push without the stack: this Mac only, once it has had 15 minutes.
  if [ "$n" -ge 3 ] && [ "$(get told_docker)" != "$(date +%F)" ]; then
    on_mac "Docker chưa lên sau 15 phút nên Forge đang ngừng."
    put told_docker "$(date +%F)"
  fi
  exit 0
fi
put docker_down 0

# A deploy is bringing the stack up right now: leave it alone.
pgrep -f 'compose.* -p forge up' >/dev/null && exit 0

# 2. Containers.
running=$("${COMPOSE[@]}" ps --status running --services 2>/dev/null | sort | tr '\n' ' ')
if [ "$running" != "$SERVICES " ]; then
  log "running: '${running}' of '$SERVICES': bringing the stack up"
  put was_down 1
  "${COMPOSE[@]}" up -d --no-build >/dev/null 2>&1 || log "docker compose up failed"
  # The API migrates, then listens: it gets until the next run.
  exit 0
fi

# 3. The API itself, asked inside its container (no port is published on the host).
inner() {
  "${COMPOSE[@]}" exec -T api node -e \
    "fetch('http://127.0.0.1:3000/api/health').then(async r=>process.exit((await r.json()).ok?0:1)).catch(()=>process.exit(1))" \
    >/dev/null 2>&1
}
if ! inner; then
  n=$(bump api_bad)
  put was_down 1
  log "the API does not answer (run $n)"
  if [ "$n" -eq 2 ]; then
    log "restarting the API"
    "${COMPOSE[@]}" restart api >/dev/null 2>&1 || log "restart failed"
  elif [ "$n" -ge 4 ]; then
    notify api "Forge không trả lời dù đã khởi động lại. Xem ~/Library/Logs/forge-watch.log trên máy chủ."
  fi
  exit 0
fi
put api_bad 0
if [ "$(get was_down)" = 1 ]; then
  put was_down 0
  log "back up"
  notify back "Forge vừa chạy lại lúc $(date +%H:%M) sau một lúc ngừng."
fi

# 4. The address the phone uses (Tailscale serve in front of the API).
if curl -fsS -m 10 -o /dev/null "$HEALTH_URL" 2>/dev/null; then
  put outer_bad 0
else
  n=$(bump outer_bad)
  log "$HEALTH_URL does not answer (run $n)"
  [ "$n" -ge 3 ] && notify outer "Forge đang chạy nhưng không vào được từ ngoài (Tailscale hoặc mạng của máy chủ)."
fi

# 5. The nightly backup: backup.sh stamps .last-ok only after the dump is written and pushed.
# Two runs in a row, so a backup still running after a wake from sleep is not reported.
stamp=$(stat -f %m "$BACKUP_OK" 2>/dev/null || echo 0)
if [ $(($(date +%s) - stamp)) -gt $((26 * 3600)) ]; then
  n=$(bump backup_stale)
  [ "$n" -ge 2 ] && notify backup "Sao lưu Forge hơn một ngày chưa chạy trọn. Dữ liệu trên máy vẫn còn. Xem ~/Library/Logs/forge-backup.log."
else
  put backup_stale 0
fi
exit 0

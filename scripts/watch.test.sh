#!/bin/bash
# Runs scripts/watch.sh against stub docker/open/osascript/curl in a throwaway HOME and checks
# what it did. No real container is touched. Usage: bash scripts/watch.test.sh
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/.." && pwd)
T=$(mktemp -d)
trap 'rm -rf "$T"' EXIT
mkdir -p "$T/bin" "$T/home/.config/forge/backups"

cat > "$T/bin/docker" <<'STUB'
#!/bin/bash
# Answers from files in $T: info, inner, push hold exit codes; running holds the service list.
all="$*"
case "$all" in
  info) exit "$(cat "$T/info")" ;;
  *"ps --status running --services") cat "$T/running" ;;
  *"up -d --no-build") echo up >> "$T/did" ;;
  *"restart api") echo restart >> "$T/did" ;;
  *ops-notify.ts*) [ "$(cat "$T/push")" = 0 ] && echo "push: ${*: -1}" >> "$T/did"; exit "$(cat "$T/push")" ;;
  *"node -e"*) exit "$(cat "$T/inner")" ;;
esac
STUB
printf '#!/bin/bash\necho "open $*" >> "$T/did"\n' > "$T/bin/open"
printf '#!/bin/bash\necho "mac: ${*: -1}" >> "$T/did"\n' > "$T/bin/osascript"
printf '#!/bin/bash\nexit "$(cat "$T/outer")"\n' > "$T/bin/curl"
printf '#!/bin/bash\nexit 1\n' > "$T/bin/pgrep"
chmod +x "$T/bin/"*

fails=0
# run NAME EXPECTED: one watcher run; EXPECTED is what it must have done ("" for nothing).
run() {
  : > "$T/did"
  T="$T" HOME="$T/home" PATH="$T/bin:/usr/bin:/bin" bash "$ROOT/scripts/watch.sh" > "$T/log" 2>&1
  local got
  got=$(tr '\n' '|' < "$T/did")
  if [ "$got" = "$2" ]; then echo "ok   $1"; else
    echo "FAIL $1"; echo "  want: $2"; echo "  got:  $got"; sed 's/^/  log: /' "$T/log"; fails=$((fails + 1))
  fi
}
well() {
  echo 0 > "$T/info"; echo 0 > "$T/inner"; echo 0 > "$T/push"; echo 0 > "$T/outer"
  printf 'api\npostgres\ntailscale\n' > "$T/running"
  touch "$T/home/.config/forge/backups/.last-ok"
}

well
run "all well: nothing done" ""

echo 1 > "$T/info"
run "docker down: starts Docker Desktop" "open -ga Docker|"
run "docker down, second run" "open -ga Docker|"
run "docker down 15 minutes: says so on the Mac" "open -ga Docker|mac: Docker chưa lên sau 15 phút nên Forge đang ngừng.|"
run "docker still down: said once today" "open -ga Docker|"

well; printf 'postgres\ntailscale\n' > "$T/running"
run "docker back, api container stopped: compose up" "up|"
well
run "stack back: one push says it was down" "push: Forge vừa chạy lại lúc $(date +%H:%M) sau một lúc ngừng.|"
run "next run: quiet" ""

echo 1 > "$T/inner"
run "api silent once: waits" ""
run "api silent twice: restarts it" "restart|"
run "third run: waits" ""
echo 1 > "$T/push"
run "fourth run: tells this Mac when the push cannot go" "mac: Forge không trả lời dù đã khởi động lại. Xem ~/Library/Logs/forge-watch.log trên máy chủ.|"
well
run "api back: already said 'back' today" ""

echo 1 > "$T/outer"
run "public address down once" ""
run "twice" ""
run "15 minutes: says so" "push: Forge đang chạy nhưng không vào được từ ngoài (Tailscale hoặc mạng của máy chủ).|"

well; touch -t 202001010000 "$T/home/.config/forge/backups/.last-ok"
run "backup stale, first run: waits (a backup may be running)" ""
run "backup stale twice: says so" "push: Sao lưu Forge hơn một ngày chưa chạy trọn. Dữ liệu trên máy vẫn còn. Xem ~/Library/Logs/forge-backup.log.|"
rm "$T/home/.config/forge/backups/.last-ok"
run "no stamp at all: already said today" ""

well; echo 1 > "$T/info"; touch "$T/home/.config/forge/watch.off"
run "watch.off: does nothing" ""

# --- game-watch.sh: the nudge when a match ends ---
# pgrep answers from $T/pgrep: one exit code per call, the last one repeated.
cat > "$T/bin/pgrep" <<'STUB'
#!/bin/bash
code=$(head -1 "$T/pgrep")
[ "$(wc -l < "$T/pgrep")" -gt 1 ] && sed -i '' 1d "$T/pgrep"
exit "$code"
STUB
cat > "$T/bin/docker" <<'STUB'
#!/bin/bash
case "$*" in *"ops-notify.ts --game") echo nudge >> "$T/did"; exit "$(cat "$T/push")" ;; esac
STUB
game() {
  : > "$T/did"
  T="$T" HOME="$T/home" PATH="$T/bin:/usr/bin:/bin" FORGE_GAME_STEP=0 \
    bash "$ROOT/scripts/game-watch.sh" > "$T/log" 2>&1
  local got
  got=$(tr '\n' '|' < "$T/did")
  if [ "$got" = "$2" ]; then echo "ok   $1"; else
    echo "FAIL $1"; echo "  want: $2"; echo "  got:  $got"; sed 's/^/  log: /' "$T/log"; fails=$((fails + 1))
  fi
}
echo 0 > "$T/push"
echo 1 > "$T/pgrep"
game "folder changed, no game: nothing" ""
printf '1\n0\n0\n1\n' > "$T/pgrep"
echo 1 > "$T/push"
game "match over, nothing due: asked, may ask again" "nudge|"
printf '0\n0\n1\n' > "$T/pgrep"; echo 0 > "$T/push"
game "match over, session due: nudged" "nudge|"
printf '0\n1\n' > "$T/pgrep"
game "second match the same day: silent" ""
printf '0\n1\n' > "$T/pgrep"; touch "$T/home/.config/forge/game-nudge.off"; rm "$T/home/.config/forge/game-nudge.day"
game "game-nudge.off: does nothing" ""

[ "$fails" = 0 ] && echo "all passed" || { echo "$fails failed"; exit 1; }

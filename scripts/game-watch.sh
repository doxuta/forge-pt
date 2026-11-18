#!/bin/bash
# A nudge to train when a League of Legends match ends on this Mac. launchd starts it when the
# game's log folder changes (a match makes a new folder there when it starts:
# deploy/launchd/com.forge.game.plist). It waits for the game's own process to appear and then to
# exit, and asks the API to push the invitation (apps/api/src/ops-notify.ts --game), which sends
# only when today's session is expected and not done. At most one nudge a day.
#
# It reads nothing of the game: no client API, no password, no log content, only whether the
# process `LeagueofLegends` exists. Off switch: `touch ~/.config/forge/game-nudge.off`.
set -uo pipefail
cd "$(dirname "$0")/.."

CONF="$HOME/.config/forge"
[ -e "$CONF/game-nudge.off" ] && exit 0
COMPOSE=(docker compose --env-file "$CONF/forge.env" -p forge)
SAID="$CONF/game-nudge.day"
GAME="${FORGE_GAME_PROCESS:-LeagueofLegends}"
# Seconds between looks at the process list; the test shortens them.
STEP="${FORGE_GAME_STEP:-10}"

log() { echo "$(date '+%Y-%m-%d %H:%M:%S') game: $*"; }
playing() { pgrep -x "$GAME" >/dev/null; }

# The folder changed: the game starts within seconds. Two minutes, then give up (the folder also
# changes when old logs are cleaned).
seen=0
for _ in $(seq 1 12); do
  if playing; then seen=1; break; fi
  sleep "$STEP"
done
if [ "$seen" != 1 ]; then
  log "the log folder changed but no '$GAME' process appeared"
  exit 0
fi
while playing; do sleep "$STEP"; done

# The day is read after the match: one that ends past midnight belongs to the new day.
today=$(date +%F)
if [ "$(cat "$SAID" 2>/dev/null)" = "$today" ]; then exit 0; fi
if "${COMPOSE[@]}" exec -T api node apps/api/src/ops-notify.ts --game >/dev/null 2>&1; then
  echo "$today" > "$SAID"
  log "match over: nudged"
else
  log "match over: nothing due, or the push did not go out"
fi
exit 0

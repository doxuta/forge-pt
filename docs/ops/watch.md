# The watcher: Forge stands up by itself and says when it was down

`scripts/watch.sh`, run by launchd at login and every five minutes
(`deploy/launchd/com.forge.watch.plist`, installed in `~/Library/LaunchAgents/`).

What one run does, stopping at the first thing it had to act on:

1. Docker is not running: starts Docker Desktop. The containers come back with it
   (`restart: unless-stopped`).
2. A container of the stack is not running: `docker compose up -d --no-build`.
3. The API does not answer `/api/health` inside its container on two runs in a row: restarts it.
4. The public address does not answer for 15 minutes while the API does: says so.
5. The nightly backup has not finished for more than 26 hours: says so. `backup.sh` stamps
   `~/.config/forge/backups/.last-ok` only after the dump is written and pushed.

"Says so" is one push to the owner's phone (`apps/api/src/ops-notify.ts`, run inside the api
container, so no new secret and no new HTTP route), or a macOS notification when the push cannot
go out. Each kind at most once a day. When the stack comes back after any of 1 to 3, the phone
gets one line: "Forge vừa chạy lại lúc HH:MM sau một lúc ngừng."

It does not watch the AI: the app already shows a failed AI call where it happens, and the usual
cause (the 9router login expired) needs the owner in the 9router dashboard anyway.

## Limits

- A sleeping Mac runs nothing. The Mac sleeps after one idle minute unless something holds it
  awake (`pmset -g`); that setting is the owner's. launchd runs the watcher again on wake.
- With Docker down there is no push (the keys live in the stack): this Mac only.

## Operating it

    # install or reload
    cp deploy/launchd/com.forge.watch.plist ~/Library/LaunchAgents/
    launchctl bootout gui/$(id -u)/com.forge.watch 2>/dev/null
    launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.forge.watch.plist

    touch ~/.config/forge/watch.off      # stop it acting (before stopping Docker on purpose)
    rm ~/.config/forge/watch.off         # resume
    tail ~/Library/Logs/forge-watch.log  # it logs only when something was wrong
    bash scripts/watch.test.sh           # its decisions, against stubs
    cat ~/.config/forge/watch.state      # counters and what was said today

# The nudge when a match ends

`scripts/game-watch.sh`, started by launchd when League's log folder changes
(`deploy/launchd/com.forge.game.plist`: a match makes a new folder in
`/Applications/League of Legends.app/Contents/LoL/Logs/GameLogs` when it starts). It waits for the
process `LeagueofLegends` to appear and then to exit, and runs
`ops-notify.ts --game` in the api container, which pushes the invitation only when today's session
is expected and not done (the same rule as the evening reminder; a trained, excused or rest day is
silent). At most one nudge a day (`~/.config/forge/game-nudge.day`).

It reads nothing of the game: no client API, no lockfile password, no log content.

What was checked without a match being played (2026-11-18): the folder gets one entry per match
(six on 2026-11-17, named by start time, the log's last write is the match's end) and the game
binary is `LeagueofLegends`. Not checked live: that launchd fires on the new folder and that
`pgrep -x LeagueofLegends` sees the running game. The first match after the install shows it:
`grep game: ~/Library/Logs/forge-watch.log`.

    touch ~/.config/forge/game-nudge.off   # off
    rm ~/.config/forge/game-nudge.off      # on

# The sim stack: try the app without touching production

A second copy of Forge on this Mac, for looking at changes and for automated screenshots. It never
reads or writes the production database.

| Piece | Where |
|---|---|
| Web + API | `https://localhost:3105` (self-signed certificate) |
| API process | port 3106, behind the HTTPS proxy |
| Database | Docker container `forge-pg-sim`, `127.0.0.1:54339`, user and database `forge` |
| Settings, certificate, the sim owner's session | `~/.cache/forge-e2e/` (`a.env`, `proxy.mjs`, `token`): secrets, never in the repo, never printed |
| iOS Simulator | iPhone 18 Pro Max, iOS 27 (`ED35C890-C03F-4A6F-8B16-D40BD04F7E12`); iOS 26.3 crashes WebKit on this macOS |

AI is off in the sim on purpose (`tools/sim/sim.sh` points it at a closed port): the sim once
shared the owner's AI quota and ran it out.

## Start it

```bash
pnpm --filter @forge/web build
```

```bash
tools/sim/sim.sh
```

```bash
curl -sk https://localhost:3105/api/health
```

A second sim for another checkout runs beside the first: `FORGE_SIM_PORT=3115 tools/sim/sim.sh`
(web on 3115, API on 3116, same database), and the shooters take `FORGE_BASE=https://localhost:3115`.

`sim.sh` serves this checkout's `apps/web/dist`, so rebuild after a web change. It refuses to
start if `a.env` does not point at the sim database.

## Sign in as a sim user

The sim owner ("Tài iPhone") has a session in `~/.cache/forge-e2e/token`: set it as the cookie
`forge_session`. For other users, mint sessions (7 days) into a file:

```bash
node tools/sim/mksession.mjs ~/.cache/forge-tour/scratch/tour-users.json minh=<userId> lan=<userId>
```

User ids: `docker exec forge-pg-sim psql -U forge -d forge -c "select id, name from users"`.
The owner's tape girths and InBody scan in the sim mirror the real ones (copied 2026-11-11), so
the 3D body there is his.

## Screenshots

Playwright (WebKit, headless) lives in `~/.cache/forge-3d/pw`, outside the repo.

- `node tools/sim/tour.mjs owner,minh dark,light`: every route, full height, plus a text dump and
  a report of small touch targets and page errors, into `~/.cache/forge-tour/scratch/tour/`.
- `node tools/body3d/studio/shoot-app.mjs bones dark`: the 3D body card from any side, zoom, pose
  and view (see `tools/body3d/README.txt`, "The studio").
- `python tools/body3d/studio/grid.py out.png 400 4 a.png b.png ...`: a contact sheet.

For a real Safari on the simulator: `xcrun simctl openurl booted https://localhost:3105`, and the
web inspector through `ios_webkit_debug_proxy`.

## Rules

- Production is `docker compose -p forge` (`forge-api-1`, `forge-postgres-1`, `forge-tailscale-1`).
  Read it only with `begin read only; ...; rollback;`.
- Keep big temporary files out of `/tmp` (a reboot wipes it) and watch `df`: a stray test database
  once filled the disk and took production down.
- Heavy runs (Blender, many WebKit pages) slow the Mac: do them one at a time.

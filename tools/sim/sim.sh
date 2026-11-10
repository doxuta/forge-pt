#!/usr/bin/env bash
# The sim stack: this checkout's API and built web app on https://localhost:3105, against the sim database
# (Docker container forge-pg-sim, 127.0.0.1:54339), never production. AI is off (its URL points at a closed
# port), so no test spends the owner's AI quota. Settings, certificates and the sim owner's session live in
# $FORGE_SIM (default ~/.cache/forge-e2e), outside the repo: a.env, proxy.mjs, token.
#   tools/sim/sim.sh            (runs until stopped; build the web app first: pnpm --filter @forge/web build)
#   curl -sk https://localhost:3105/api/health
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
D="${FORGE_SIM:-$HOME/.cache/forge-e2e}"
set -a
# shellcheck disable=SC1091
. "$D/a.env"
AI_BASE_URL=http://127.0.0.1:9/v1
WEB_DIST="$ROOT/apps/web/dist"
set +a
case "$DATABASE_URL" in
  *127.0.0.1:54339/*) ;;
  *) echo "refusing: a.env does not point at the sim database" >&2; exit 1 ;;
esac
cd "$ROOT"
node "$D/proxy.mjs" > "$D/proxy.log" 2>&1 &
trap 'kill %1 2>/dev/null' EXIT
node apps/api/src/index.ts > "$D/api.log" 2>&1

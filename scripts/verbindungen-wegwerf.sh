#!/bin/sh
# Throwaway instance for checking keyboard and focus on the connection screens (card 5DE65616): a native backend on a fresh,
# temporary SQLite database, filled by the E2E spec connection-requests (duplicates, brain revocation, renewal, undo,
# rejected and failed requests, protocol) plus one open request. A headed Chromium stays open and signed in; check with Tab,
# Shift+Tab, Enter and Space under Einstellungen → Verbundene Apps and Einstellungen → Brain-Vollmacht. Ctrl+C ends it and
# deletes the database. Nothing touches a real instance.
# Usage: scripts/verbindungen-wegwerf.sh       (needs: swift build --product App; cd web && npm run build)
#   E2E_NATIVE  ready App binary (default .build/debug/App)     E2E_PORT  port (default 25198)
set -eu
cd "$(dirname "$0")/.."
port="${E2E_PORT:-25198}"
if lsof -nP -iTCP:"$port" -sTCP:LISTEN >/dev/null 2>&1; then echo "port $port is in use, set E2E_PORT" >&2; exit 2; fi
native="${E2E_NATIVE:-.build/debug/App}"
[ -x "$native" ] || { echo "missing $native: swift build --product App" >&2; exit 2; }
[ -f web/build/index.html ] || { echo "missing web/build: cd web && npm run build" >&2; exit 2; }
scratch="$(mktemp -d "${TMPDIR:-/tmp}/verbindungen-wegwerf.XXXXXX")"
backend_pid=
trap '[ -z "$backend_pid" ] || kill "$backend_pid" 2>/dev/null; rm -rf "$scratch"' EXIT
trap 'exit 130' INT TERM
export DATABASE_DRIVER=sqlite RP_ID=localhost RP_NAME=Todolino RP_ORIGIN="http://localhost:$port" OAUTH_ISSUER="http://localhost:$port"
export BOOTSTRAP_TOKEN=dev-bootstrap-only WEB_ROOT="$PWD/web/build" DB_NAME="$scratch/wegwerf.sqlite"
SETTINGS_ENCRYPTION_KEY="$(head -c 32 /dev/urandom | base64)"; export SETTINGS_ENCRYPTION_KEY
"$native" migrate --yes >/dev/null
"$native" serve --hostname 127.0.0.1 --port "$port" >"$scratch/backend.log" 2>&1 & backend_pid=$!
for _ in $(seq 1 60); do curl -fs "http://127.0.0.1:$port/health/ready" >/dev/null 2>&1 && break; sleep 1; done
echo "Wegwerf-Instanz auf http://localhost:$port (Datenbank $DB_NAME, wird beim Beenden gelöscht)"
cd web && E2E_HOLD=1 E2E_BASE_URL="http://localhost:$port" npx playwright test e2e/connection-requests.spec.ts --project=chromium --headed --reporter=line

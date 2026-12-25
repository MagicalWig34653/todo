#!/usr/bin/env bash
# Browser -> consent page -> token -> MCP on MariaDB: a connection with sub-projects (card BBD9F607, ADR 0055). Invented data only.
# Database: set DB_HOST/DB_PORT/DB_NAME/DB_USER/DB_PASSWORD (empty database) or a disposable container is started.
# Needs a built App and Playwright's Chromium. Pictures: E2E_SHOT_DIR=<dir>.
set -euo pipefail
cd "$(dirname "$0")/.."
scratch="$(mktemp -d)"
port="${E2E_PORT:-25455}"
native="${E2E_NATIVE:-.build/debug/App}"
backend_pid=
owned_db=
cleanup() {
  if [ -n "$backend_pid" ]; then kill "$backend_pid" 2>/dev/null || true; wait "$backend_pid" 2>/dev/null || true; fi
  if [ -n "$owned_db" ]; then docker rm -fv "$owned_db" >/dev/null 2>&1 || true; fi
  rm -rf "$scratch"
}
trap cleanup EXIT
trap 'exit 130' INT TERM
[ -x "$native" ] || { echo "Build App first (swift build) or set E2E_NATIVE." >&2; exit 1; }
if curl -s --max-time 1 -o /dev/null "http://localhost:$port/"; then echo "Port $port is in use, set E2E_PORT." >&2; exit 1; fi
if [ -z "${DB_HOST:-}" ]; then
  owned_db="$(docker run -d -p '127.0.0.1::3306' -e MARIADB_ROOT_PASSWORD=local-e2e -e MARIADB_DATABASE=todo -e MARIADB_USER=todo \
    -e MARIADB_PASSWORD=local-e2e-password mariadb:11.4 --character-set-server=utf8mb4 --collation-server=utf8mb4_unicode_ci)"
  export DB_HOST=127.0.0.1 DB_NAME=todo DB_USER=todo DB_PASSWORD=local-e2e-password
  DB_PORT="$(docker port "$owned_db" 3306/tcp | cut -d: -f2)"; export DB_PORT
fi
export DATABASE_DRIVER=mariadb RP_ID=localhost RP_NAME=Todolino RP_ORIGIN="http://localhost:$port" OAUTH_ISSUER="http://localhost:$port"
export BOOTSTRAP_TOKEN=dev-bootstrap-only WEB_ROOT="$PWD/web/build"
SETTINGS_ENCRYPTION_KEY="$(head -c 32 /dev/urandom | base64)"; export SETTINGS_ENCRYPTION_KEY
[ -f web/build/index.html ] || (cd web && npm run build)

# The database may still be starting: the first migration that succeeds counts.
migrated=
for _ in $(seq 1 30); do "$native" migrate --yes >"$scratch/migrate.log" 2>&1 && { migrated=1; break; }; sleep 2; done
[ -n "$migrated" ] || { echo "migration failed"; tail -30 "$scratch/migrate.log"; exit 1; }
"$native" serve --hostname 127.0.0.1 --port "$port" >"$scratch/backend.log" 2>&1 &
backend_pid=$!
for _ in $(seq 1 60); do curl -fs "http://127.0.0.1:$port/health/ready" >/dev/null 2>&1 && break; sleep 1; done
curl -fs "http://127.0.0.1:$port/health/ready" >/dev/null || { cat "$scratch/backend.log"; exit 1; }
status=0
(cd web && E2E_BASE_URL="http://localhost:$port" npx playwright test e2e/connection-subprojects.spec.ts --project=chromium --reporter=list) || status=$?
[ "$status" = 0 ] || tail -40 "$scratch/backend.log"
exit "$status"

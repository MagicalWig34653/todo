#!/bin/sh
# Full check for web changes from a clean checkout: npm ci, svelte-check, vitest, build and the named Playwright specs
# (Chromium). The specs need a real backend with a FRESH database (the bootstrap account is single use), so every spec gets
# its own native backend (empty SQLite) that serves the built PWA like the production image (WEB_ROOT), the same setup as CI.
# Plain `npx playwright test` starts no backend and fails at the passkey sign-in; the Vite dev server is not used here because
# it reloads open pages shortly after its start (rewritten .svelte-kit files), which breaks a running test at random.
# Usage: scripts/web-check.sh <spec> [spec ...]        e.g. scripts/web-check.sh answer-no-jump for-you
#   E2E_NATIVE  ready App binary (default: builds .build/debug/App with swift build)     E2E_PORT  port (default 25193)
#   WEB_CHECK_UNIT=0  skip svelte-check and vitest (CI: the job "PWA" runs them)
#   E2E_DB=mariadb  an EMPTY throwaway MariaDB from DB_HOST, DB_PORT, DB_NAME, DB_USER and DB_PASSWORD; exactly one spec
# With a published backend image instead (Docker): scripts/e2e-ci.sh <image> answer-no-jump:chromium
set -eu
cd "$(dirname "$0")/.."
[ $# -gt 0 ] || { echo "usage: scripts/web-check.sh <spec> [spec ...]" >&2; exit 2; }
for spec in "$@"; do [ -f "web/e2e/$spec.spec.ts" ] || { echo "unknown spec: $spec" >&2; exit 2; }; done
case "${E2E_DB:-sqlite}" in
sqlite) ;;
mariadb) [ $# -eq 1 ] || { echo "E2E_DB=mariadb takes one spec (the database is not emptied)" >&2; exit 2; } ;;
*) echo "E2E_DB must be sqlite or mariadb" >&2; exit 2 ;;
esac
port="${E2E_PORT:-25193}"
# A server already listening would answer instead of ours (old code, used database).
if lsof -nP -iTCP:"$port" -sTCP:LISTEN >/dev/null 2>&1; then echo "port $port is in use, set E2E_PORT" >&2; exit 2; fi

(cd web && npm ci --no-audit --no-fund && { [ "${WEB_CHECK_UNIT:-1}" = 0 ] || { npm run check && npx vitest run; }; } && npm run build && npx playwright install chromium)
native="${E2E_NATIVE:-.build/debug/App}"
[ -n "${E2E_NATIVE:-}" ] || swift build --product App

scratch="$(mktemp -d "${TMPDIR:-/tmp}/web-check.XXXXXX")"
backend_pid=
mock_pid=
stop_backend() {
  [ -z "$backend_pid" ] || { kill "$backend_pid" 2>/dev/null || true; wait "$backend_pid" 2>/dev/null || true; backend_pid=; }
  [ -z "$mock_pid" ] || { kill "$mock_pid" 2>/dev/null || true; wait "$mock_pid" 2>/dev/null || true; mock_pid=; }
}
trap 'stop_backend; rm -rf "$scratch"' EXIT
trap 'exit 130' INT TERM
export DATABASE_DRIVER="${E2E_DB:-sqlite}" RP_ID=localhost RP_NAME=Todolino RP_ORIGIN="http://localhost:$port" OAUTH_ISSUER="http://localhost:$port"
export BOOTSTRAP_TOKEN=dev-bootstrap-only WEB_ROOT="$PWD/web/build"
SETTINGS_ENCRYPTION_KEY="$(head -c 32 /dev/urandom | base64)"; export SETTINGS_ENCRYPTION_KEY

# Another container may hold the default ports of the Realtime stand-in: E2E_REALTIME_PORT moves both (WebSocket, control = +1).
rt="${E2E_REALTIME_PORT:-18091}"
export E2E_REALTIME_CONTROL="http://127.0.0.1:$((rt + 1))"
failed=
for spec in "$@"; do
  if [ "$DATABASE_DRIVER" = sqlite ]; then export DB_NAME="$scratch/$spec.sqlite" E2E_SQLITE="$scratch/$spec.sqlite"; rm -f "$DB_NAME"; fi   # E2E_SQLITE: for specs that age rows the API cannot backdate
  unset OPENAI_API_KEY TODO_OPENAI_BASE_URL TODO_VOICE_LOCAL_ONLY_PROJECTS TODO_TTS_VOICE TODO_TTS_MODEL TODO_TTS_MONTHLY_LIMIT_CENTS PASSWORD_LOGIN_ENABLED
  [ "$spec" != password-change ] || export PASSWORD_LOGIN_ENABLED=true
  # phone-call, phone-entry and voice-local-only need the OpenAI Realtime stand-in (never a real call): WebSocket $rt for the backend, control $rt+1 for the spec.
  if [ "$spec" = phone-call ] || [ "$spec" = phone-entry ] || [ "$spec" = voice-local-only ]; then
    python3 -I scripts/realtime-mock.py "$rt" "$((rt + 1))" e2e-test-key 2>"$scratch/realtime-mock.log" & mock_pid=$!
    export OPENAI_API_KEY=e2e-test-key TODO_OPENAI_BASE_URL="http://127.0.0.1:$rt"
  fi
  # voice-settings: a key (OpenAI is never called) and one voice variable, so that one field of the page is locked.
  [ "$spec" != voice-settings ] || export OPENAI_API_KEY=e2e-test-key TODO_TTS_VOICE=nova
  [ "$spec" != voice-local-only-locked ] || export TODO_VOICE_LOCAL_ONLY_PROJECTS=,
  "$native" migrate --yes >/dev/null
  "$native" serve --hostname 127.0.0.1 --port "$port" >"$scratch/backend.log" 2>&1 & backend_pid=$!
  ready=
  for _ in $(seq 1 60); do curl -fs "http://127.0.0.1:$port/health/ready" >/dev/null 2>&1 && { ready=1; break; }; sleep 1; done
  [ -n "$ready" ] || { echo "FAIL backend not ready"; cat "$scratch/backend.log"; exit 1; }
  (cd web && E2E_BASE_URL="http://localhost:$port" npx playwright test "e2e/$spec.spec.ts" --project=chromium --reporter=line) ||
    { failed="$failed $spec"; tail -15 "$scratch/backend.log"; }
  stop_backend
done
[ -z "$failed" ] || { echo "web-check FAILED:$failed"; exit 1; }
echo "web-check OK ($*)"

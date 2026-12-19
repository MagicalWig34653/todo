#!/bin/sh
# End-to-end run for the extended recurrence rules (card 21CF716D): native backend, empty scratch SQLite, REST and MCP with a real OAuth token.
# Rules: weekdays (Mon+Thu), basis completion, monthDay 31, plus an old rule without the new fields that must stay byte-identical.
# The rule is a JSON column, so no migration is involved: the script checks that the migration log does not change between two runs.
# Usage: scripts/recurrence-rules-e2e.sh [scratch-dir]   (E2E_NATIVE overrides the App binary, default .build/debug/App)
set -eu
cd "$(dirname "$0")/.."
scratch="${1:-/private/tmp/claude-501/recurrence-rules-e2e}"
native="${E2E_NATIVE:-.build/debug/App}"
port="${E2E_PORT:-28971}"
export DATABASE_DRIVER=sqlite DB_NAME="$scratch/e2e.sqlite" RP_ID=localhost RP_ORIGIN="http://localhost:$port" BOOTSTRAP_TOKEN=e2e-bootstrap-only
cleanup() { [ -n "${backend_pid:-}" ] && kill "$backend_pid" 2>/dev/null || true; rm -rf "$scratch"; }
trap cleanup EXIT
rm -rf "$scratch"; mkdir -p "$scratch"

"$native" migrate --yes >/dev/null
before=$(sqlite3 "$scratch/e2e.sqlite" "SELECT count(*) FROM _fluent_migrations;")
"$native" migrate --yes >/dev/null 2>&1
after=$(sqlite3 "$scratch/e2e.sqlite" "SELECT count(*) FROM _fluent_migrations;")
if [ "$before" = "$after" ]; then echo "ok   second migrate is a no-op ($after migrations recorded)"; else echo "FAIL migrate changed the migration log ($before -> $after)"; exit 1; fi
"$native" serve --hostname 127.0.0.1 --port "$port" >"$scratch/backend.log" 2>&1 & backend_pid=$!
for i in $(seq 1 40); do curl -fs "http://127.0.0.1:$port/health/ready" >/dev/null 2>&1 && break; sleep 1; done
a=$(python3 -I scripts/e2e_lib.py "Recurrence A")
python3 scripts/recurrence-rules-e2e.py "http://localhost:$port" "$a" "$scratch/e2e.sqlite" "$native" "$scratch/backend.log"

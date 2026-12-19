#!/bin/sh
# End-to-end run for the overview block `now`, the compact answer and ending a session status (card 692891DF, ADR 0034 addendum
# 24.11.2026): native backend, empty scratch SQLite, two accounts, REST and MCP with a real OAuth token. "No sign of life" is
# checked with a time shift (sqlite3 update), the 24 hour cleanup with the real `cleanup-expired` command, no waiting.
# Usage: scripts/overview-now-e2e.sh [scratch-dir]   (E2E_NATIVE overrides the App binary, default .build/debug/App)
set -eu
cd "$(dirname "$0")/.."
scratch="${1:-/private/tmp/claude-501/overview-now-e2e}"
native="${E2E_NATIVE:-.build/debug/App}"
port="${E2E_PORT:-28961}"
export DATABASE_DRIVER=sqlite DB_NAME="$scratch/e2e.sqlite" RP_ID=localhost RP_ORIGIN="http://localhost:$port" BOOTSTRAP_TOKEN=e2e-bootstrap-only
cleanup() { [ -n "${backend_pid:-}" ] && kill "$backend_pid" 2>/dev/null || true; rm -rf "$scratch"; }
trap cleanup EXIT
rm -rf "$scratch"; mkdir -p "$scratch"

"$native" migrate --yes >/dev/null
"$native" migrate --yes 2>&1 | tail -1
"$native" serve --hostname 127.0.0.1 --port "$port" >"$scratch/backend.log" 2>&1 & backend_pid=$!
for i in $(seq 1 40); do curl -fs "http://127.0.0.1:$port/health/ready" >/dev/null 2>&1 && break; sleep 1; done
a=$(python3 -I scripts/e2e_lib.py "Now A"); b=$(python3 -I scripts/e2e_lib.py "Now B")
python3 scripts/overview-now-e2e.py "http://localhost:$port" "$a" "$b" "$scratch/e2e.sqlite" "$native" "$scratch/backend.log"

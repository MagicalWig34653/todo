#!/bin/sh
# End-to-end run for the review bulk decision (card 9791E2C3): native backend, empty scratch SQLite, two accounts, 12 reviews, partial failures.
# Usage: scripts/reviews-batch-e2e.sh [scratch-dir]   (E2E_NATIVE overrides the App binary, default .build/debug/App; E2E_PORT the port)
# Runs `migrate --yes` twice on purpose: the second run must be a no-op (this change has no migration).
set -eu
cd "$(dirname "$0")/.."
scratch="${1:-/private/tmp/claude-501/reviews-batch-e2e}"
native="${E2E_NATIVE:-.build/debug/App}"
port="${E2E_PORT:-28941}"
export DATABASE_DRIVER=sqlite DB_NAME="$scratch/e2e.sqlite" RP_ID=localhost RP_ORIGIN="http://localhost:$port" BOOTSTRAP_TOKEN=e2e-bootstrap-only
cleanup() { [ -n "${backend_pid:-}" ] && kill "$backend_pid" 2>/dev/null || true; rm -rf "$scratch"; }
trap cleanup EXIT
rm -rf "$scratch"; mkdir -p "$scratch"

"$native" migrate --yes >/dev/null
"$native" migrate --yes 2>&1 | tail -2
"$native" serve --hostname 127.0.0.1 --port "$port" >"$scratch/backend.log" 2>&1 & backend_pid=$!
for i in $(seq 1 40); do curl -fs "http://127.0.0.1:$port/health/ready" >/dev/null 2>&1 && break; sleep 1; done
a=$(python3 -I scripts/e2e_lib.py "Reviewer A")
b=$(python3 -I scripts/e2e_lib.py "Stranger B")
reader=$(python3 -I scripts/e2e_lib.py --with-user-id "Reader C")
c=${reader%% *}; c_id=${reader#* }
python3 scripts/reviews-batch-e2e.py "http://localhost:$port" "$a" "$b" "$c" "$c_id" "$scratch/e2e.sqlite"

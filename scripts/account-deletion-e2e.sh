#!/bin/sh
# End-to-end run for account deletion (cards BCA27B3D and 69439B31): native backend, empty scratch SQLite, three accounts,
# REST for the setup and the checks, the operator command `App delete-account <id> --yes` for the deletion itself.
# Case 1: sub-projects of other accounts below a deleted project survive. Case 2: the team founder is deleted; the role
# moves to the remaining admin, a team without other members disappears.
# Usage: scripts/account-deletion-e2e.sh [scratch-dir]   (E2E_NATIVE overrides the App binary, default .build/debug/App)
set -eu
cd "$(dirname "$0")/.."
scratch="${1:-/private/tmp/claude-501/account-deletion-e2e}"
native="${E2E_NATIVE:-.build/debug/App}"
port="${E2E_PORT:-28947}"
export DATABASE_DRIVER=sqlite DB_NAME="$scratch/e2e.sqlite" RP_ID=localhost RP_ORIGIN="http://localhost:$port" BOOTSTRAP_TOKEN=e2e-bootstrap-only
cleanup() { [ -n "${backend_pid:-}" ] && kill "$backend_pid" 2>/dev/null || true; rm -rf "$scratch"; }
trap cleanup EXIT
rm -rf "$scratch"; mkdir -p "$scratch"

"$native" migrate --yes >/dev/null
"$native" serve --hostname 127.0.0.1 --port "$port" >"$scratch/backend.log" 2>&1 & backend_pid=$!
for i in $(seq 1 40); do curl -fs "http://127.0.0.1:$port/health/ready" >/dev/null 2>&1 && break; sleep 1; done
a=$(python3 -I scripts/e2e_lib.py --with-user-id "Del A"); b=$(python3 -I scripts/e2e_lib.py --with-user-id "Del B"); c=$(python3 -I scripts/e2e_lib.py --with-user-id "Del C")
python3 scripts/account-deletion-e2e.py "http://localhost:$port" $a $b $c "$scratch/e2e.sqlite" "$native"

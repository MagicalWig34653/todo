#!/bin/sh
# End-to-end run for the Dot voice profile (card 29C9D538): native backend, empty scratch SQLite, two accounts, the official
# MCP client with its own OAuth flow against /mcp/dot.
# Usage: scripts/dot-e2e.sh [scratch-dir]   (E2E_NATIVE overrides the App binary, default .build/debug/App;
#        E2E_PYTHON a Python that has the package `mcp`, otherwise a venv is made in the scratch dir)
set -eu
cd "$(dirname "$0")/.."
scratch="${1:-${TMPDIR:-/tmp}/dot-e2e}"
native="${E2E_NATIVE:-.build/debug/App}"
port="${E2E_PORT:-28961}"
export DATABASE_DRIVER=sqlite DB_NAME="$scratch/e2e.sqlite" RP_ID=localhost RP_ORIGIN="http://localhost:$port" OAUTH_ISSUER="http://localhost:$port" BOOTSTRAP_TOKEN=e2e-bootstrap-only
cleanup() { [ -n "${backend_pid:-}" ] && kill "$backend_pid" 2>/dev/null || true; rm -rf "$scratch"; }
trap cleanup EXIT
rm -rf "$scratch"; mkdir -p "$scratch"

python="${E2E_PYTHON:-}"
if [ -z "$python" ]; then
  python3 -m venv "$scratch/venv"
  "$scratch/venv/bin/pip" install --quiet mcp==1.28.1
  python="$scratch/venv/bin/python"
fi

"$native" migrate --yes >/dev/null
"$native" serve --hostname 127.0.0.1 --port "$port" >"$scratch/backend.log" 2>&1 & backend_pid=$!
for i in $(seq 1 40); do curl -fs "http://127.0.0.1:$port/health/ready" >/dev/null 2>&1 && break; sleep 1; done
a=$("$python" -I scripts/e2e_lib.py "Anna"); b=$("$python" -I scripts/e2e_lib.py "Ben")
"$python" -E -s scripts/dot-e2e.py "http://localhost:$port" "$a" "$b" || { tail -40 "$scratch/backend.log"; exit 1; }

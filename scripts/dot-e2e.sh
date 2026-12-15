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

uuid_sql() { printf "'%s'" "$(printf '%s' "$1" | tr 'a-f' 'A-F')"; }
"$native" migrate --yes >/dev/null
"$native" serve --hostname 127.0.0.1 --port "$port" >"$scratch/backend.log" 2>&1 & backend_pid=$!
for i in $(seq 1 40); do curl -fs "http://127.0.0.1:$port/health/ready" >/dev/null 2>&1 && break; sleep 1; done
now=$(date +%s); exp=$((now + 86400))
mk() { # name -> prints the session token
  s=$(openssl rand -hex 24); h=$(printf '%s' "$s" | openssl dgst -sha256 -r | cut -d' ' -f1)
  u=$(uuidgen | tr 'A-Z' 'a-z'); i=$(uuidgen | tr 'A-Z' 'a-z')
  sqlite3 "$scratch/e2e.sqlite" "INSERT INTO users (id, display_name, is_admin, created_at) VALUES ($(uuid_sql "$u"),'$1',0,$now);
  INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at) VALUES ($(uuid_sql "$i"),$(uuid_sql "$u"),'$h',$exp,$now);"
  printf '%s' "$s"
}
a=$(mk "Anna"); b=$(mk "Ben")
"$python" -I scripts/dot-e2e.py "http://localhost:$port" "$a" "$b" || { tail -40 "$scratch/backend.log"; exit 1; }

#!/bin/sh
# End-to-end run of the side-bar assistant (Chat 10b, 10c) through the REAL todo-runner and the REAL claude CLI (Claude subscription,
# a few short questions, no API key): native backend with an empty scratch SQLite, paired runner with its own state folder.
# Usage: scripts/assistant-runner-e2e.sh [scratch-dir]
#   E2E_NATIVE      backend binary (default .build/debug/App)
#   TODO_RUNNER_BIN runner binary (the one built from the runner branch)
#   E2E_CLAUDE      claude CLI (default ~/.local/bin/claude)
#   E2E_PORT        backend port (default 28975)
set -eu
cd "$(dirname "$0")/.."
scratch="${1:-/private/tmp/claude-501/assistant-runner-e2e}"
native="${E2E_NATIVE:-.build/debug/App}"
runner_bin="${TODO_RUNNER_BIN:?TODO_RUNNER_BIN missing}"
claude_bin="${E2E_CLAUDE:-$HOME/.local/bin/claude}"
port="${E2E_PORT:-28975}"
[ -x "$native" ] || { echo "backend binary missing: $native"; exit 2; }
[ -x "$runner_bin" ] || { echo "runner binary missing: $runner_bin"; exit 2; }
native="$(cd "$(dirname "$native")" && pwd)/$(basename "$native")"
export DATABASE_DRIVER=sqlite DB_NAME="$scratch/e2e.sqlite" RP_ID=localhost RP_ORIGIN="http://localhost:$port" BOOTSTRAP_TOKEN=e2e-bootstrap-only
cleanup() { [ -n "${backend_pid:-}" ] && kill "$backend_pid" 2>/dev/null || true; [ "${E2E_KEEP:-}" = 1 ] || rm -rf "$scratch"; }
trap cleanup EXIT
rm -rf "$scratch"; mkdir -p "$scratch"
"$native" migrate --yes >/dev/null
"$native" serve --hostname 127.0.0.1 --port "$port" >"$scratch/backend.log" 2>&1 & backend_pid=$!
for i in $(seq 1 40); do curl -fs "http://127.0.0.1:$port/health/ready" >/dev/null 2>&1 && break; sleep 1; done
admin=$(python3 -I scripts/e2e_lib.py --admin --with-user-id "Lino E2E")
vaty=$(python3 -I scripts/e2e_lib.py --with-user-id "Vaty E2E")
sess_admin=${admin%% *}; id_admin=${admin#* }
sess_vaty=${vaty%% *}; id_vaty=${vaty#* }
sess_other=$(python3 -I scripts/e2e_lib.py "Dritte Person")
export E2E_ID_ADMIN="$id_admin" E2E_ID_VATY="$id_vaty" E2E_SESSION_VATY="$sess_vaty"
export E2E_RUNNER_BIN="$runner_bin" E2E_CLAUDE="$claude_bin"
python3 scripts/assistant-runner-e2e.py "http://127.0.0.1:$port" "$sess_admin" "$sess_other" "$scratch"

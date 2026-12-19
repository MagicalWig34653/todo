#!/bin/sh
# End-to-end run for channel #brain (ADR 0030 step 2): native backend, empty scratch SQLite, two accounts, REST and MCP with a real OAuth token.
# Usage: scripts/channel-brain-e2e.sh [scratch-dir]   (E2E_NATIVE overrides the App binary, default .build/debug/App)
# Runs `migrate --yes` twice on purpose: the second run must be a no-op.
set -eu
cd "$(dirname "$0")/.."
scratch="${1:-/private/tmp/claude-501/channel-e2e}"
native="${E2E_NATIVE:-.build/debug/App}"
port="${E2E_PORT:-28932}"
export DATABASE_DRIVER=sqlite DB_NAME="$scratch/e2e.sqlite" RP_ID=localhost RP_ORIGIN="http://localhost:$port" BOOTSTRAP_TOKEN=e2e-bootstrap-only
cleanup() { [ -n "${backend_pid:-}" ] && kill "$backend_pid" 2>/dev/null || true; rm -rf "$scratch"; }
trap cleanup EXIT
rm -rf "$scratch"; mkdir -p "$scratch/files"

say="Das ist eine kurze Sprachnachricht fuer den Kanal."
if command -v say >/dev/null && command -v afconvert >/dev/null; then
  say -o "$scratch/files/speech.aiff" "$say"
  afconvert -f m4af -d aac -c 1 "$scratch/files/speech.aiff" "$scratch/files/speech.m4a"
else
  ffmpeg -loglevel error -f lavfi -i "sine=frequency=440:duration=2" -ac 1 -c:a aac "$scratch/files/speech.m4a"
fi

"$native" migrate --yes >/dev/null
"$native" migrate --yes 2>&1 | tail -2
sqlite3 "$scratch/e2e.sqlite" "SELECT 'tables: ' || group_concat(name) FROM sqlite_master WHERE name IN ('channels','channel_messages');"
"$native" serve --hostname 127.0.0.1 --port "$port" >"$scratch/backend.log" 2>&1 & backend_pid=$!
for i in $(seq 1 40); do curl -fs "http://127.0.0.1:$port/health/ready" >/dev/null 2>&1 && break; sleep 1; done
a=$(python3 -I scripts/e2e_lib.py "Brain A"); b=$(python3 -I scripts/e2e_lib.py "Brain B")
python3 scripts/channel-brain-e2e.py "http://localhost:$port" "$a" "$b" "$scratch/files/speech.m4a"
# No message content in the server log.
if grep -q "Hallo Brain\|Transkript\|Antwort vom Brain" "$scratch/backend.log"; then echo "FAIL message content found in backend.log"; exit 1; else echo "ok   no message content in backend.log"; fi

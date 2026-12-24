#!/bin/sh
# Speed gate for a built backend image and a real MariaDB (card 0192C7E4): 1,500 cards, a card with 200 attachments,
# 40 writing agents. Fails when a limit of scripts/perf-e2e.py `check` is exceeded. Never point it at a live system.
# Usage: scripts/perf-e2e.sh <image> <work dir>   (needs Docker and python3)
set -eu
IMAGE="${1:?usage: scripts/perf-e2e.sh <image> <work dir>}"
WORK="${2:?usage: scripts/perf-e2e.sh <image> <work dir>}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
mkdir -p "$WORK"
NAME="perf-e2e-$$"
PORT="${E2E_PORT:-28980}"
BASE="http://localhost:$PORT"
PASSWORD="perf-only-$$"

cleanup() {
  docker rm -fv "$NAME-app" "$NAME-db" >/dev/null 2>&1 || true
  docker network rm "$NAME" >/dev/null 2>&1 || true
}
trap cleanup EXIT INT TERM

docker network create "$NAME" >/dev/null
docker run -d --name "$NAME-db" --network "$NAME" -e MARIADB_ROOT_PASSWORD="$PASSWORD" -e MARIADB_DATABASE=todo \
  -e MARIADB_USER=todo -e MARIADB_PASSWORD="$PASSWORD" mariadb:12.3 >/dev/null
tries=0
until docker exec "$NAME-db" healthcheck.sh --connect --innodb_initialized >/dev/null 2>&1; do
  tries=$((tries + 1)); [ "$tries" -lt 90 ] || { docker logs "$NAME-db" | tail -20; exit 1; }
  sleep 2
done
set -- -e DATABASE_DRIVER=mariadb -e DB_HOST="$NAME-db" -e DB_PORT=3306 -e DB_NAME=todo -e DB_USER=todo \
  -e DB_PASSWORD="$PASSWORD" -e RP_ID=localhost -e RP_ORIGIN="$BASE" -e BOOTSTRAP_TOKEN="$PASSWORD-bootstrap-token-0123456789"
docker run --rm --network "$NAME" "$@" "$IMAGE" migrate --yes >/dev/null
docker run -d --name "$NAME-app" --network "$NAME" -p "127.0.0.1:$PORT:8080" "$@" "$IMAGE" >/dev/null
tries=0
until python3 -c 'import sys, urllib.request; urllib.request.urlopen(sys.argv[1] + "/health/ready", timeout=3)' "$BASE" >/dev/null 2>&1; do
  tries=$((tries + 1)); [ "$tries" -lt 90 ] || { docker logs "$NAME-app" | tail -40; exit 1; }
  sleep 2
done

DATABASE_DRIVER=mariadb E2E_MARIADB_CONTAINER="$NAME-db" DB_PASSWORD="$PASSWORD" DB_NAME=todo \
  python3 "$ROOT/scripts/e2e_lib.py" "Perf" > "$WORK/session"
SESSION="$(cat "$WORK/session")"
export DB_ROOT_PASSWORD="$PASSWORD" # query counter of `measure`
python3 "$ROOT/scripts/perf-e2e.py" seed "$BASE" "$SESSION" "$WORK/state.json"
python3 "$ROOT/scripts/perf-e2e.py" measure "$BASE" "$SESSION" "$WORK/state.json" "$WORK/measure.json" \
  --compact --db-container "$NAME-db"
python3 "$ROOT/scripts/perf-e2e.py" load "$BASE" "$SESSION" "$WORK/state.json" "$WORK/load.json" --compact --seconds 120
python3 "$ROOT/scripts/perf-e2e.py" check "$WORK/measure.json" "$WORK/load.json"

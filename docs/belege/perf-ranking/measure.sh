#!/bin/sh
# Same data and requests as scripts/perf-e2e.sh, plus Server-Timing and, with PROFILE=1 and FLAMEGRAPH=<checkout of
# brendangregg/FlameGraph>, a flame graph of overview/now (Linux). Never point it at a live system.
# Usage from the repository root: docs/belege/perf-ranking/measure.sh <image> <out dir> <load seconds>
set -eu
IMAGE="$1"; WORK="$2"; SECONDS_LOAD="$3"; ROOT="$PWD"
mkdir -p "$WORK"
NAME="perf-$$"; PORT=28980; BASE="http://localhost:$PORT"; PASSWORD="perf-only-$$"
cleanup() { docker rm -fv "$NAME-app" "$NAME-db" >/dev/null 2>&1 || true; docker network rm "$NAME" >/dev/null 2>&1 || true; }
trap cleanup EXIT INT TERM
docker network create "$NAME" >/dev/null
docker run -d --name "$NAME-db" --network "$NAME" -e MARIADB_ROOT_PASSWORD="$PASSWORD" -e MARIADB_DATABASE=todo -e MARIADB_USER=todo -e MARIADB_PASSWORD="$PASSWORD" mariadb:12.3 >/dev/null
until docker exec "$NAME-db" healthcheck.sh --connect --innodb_initialized >/dev/null 2>&1; do sleep 2; done
set -- -e DATABASE_DRIVER=mariadb -e DB_HOST="$NAME-db" -e DB_PORT=3306 -e DB_NAME=todo -e DB_USER=todo -e DB_PASSWORD="$PASSWORD" -e RP_ID=localhost -e RP_ORIGIN="$BASE" -e BOOTSTRAP_TOKEN="$PASSWORD-bootstrap-token-0123456789"
docker run --rm --network "$NAME" "$@" "$IMAGE" migrate --yes >/dev/null
docker run -d --name "$NAME-app" --network "$NAME" -p "127.0.0.1:$PORT:8080" "$@" "$IMAGE" >/dev/null
until curl -fs "$BASE/health/ready" >/dev/null 2>&1; do sleep 2; done
DATABASE_DRIVER=mariadb E2E_MARIADB_CONTAINER="$NAME-db" DB_PASSWORD="$PASSWORD" DB_NAME=todo python3 "$ROOT/scripts/e2e_lib.py" Perf > "$WORK/session"
SESSION="$(cat "$WORK/session")"
export DB_ROOT_PASSWORD="$PASSWORD"
python3 scripts/perf-e2e.py seed "$BASE" "$SESSION" "$WORK/state.json"
python3 scripts/perf-e2e.py measure "$BASE" "$SESSION" "$WORK/state.json" "$WORK/measure.json" --compact --db-container "$NAME-db"
docker exec "$NAME-db" mariadb -uroot -p"$PASSWORD" -N -e "SELECT 'tasks', COUNT(*) FROM todo.tasks; SELECT 'events', COUNT(*) FROM todo.activity_events"
# One request of overview/now with its Server-Timing header.
curl -fsS -D "$WORK/now.headers" -o "$WORK/now.json" -H "Authorization: Bearer $SESSION" "$BASE/v1/overview/now"
grep -i server-timing "$WORK/now.headers"
python3 scripts/perf-e2e.py load "$BASE" "$SESSION" "$WORK/state.json" "$WORK/load.json" --compact --seconds "$SECONDS_LOAD"
if [ -n "${PROFILE:-}" ]; then
  PID="$(docker inspect -f '{{.State.Pid}}' "$NAME-app")"
  ( end=$(( $(date +%s) + 45 )); while [ "$(date +%s)" -lt "$end" ]; do curl -fsS -o /dev/null -H "Authorization: Bearer $SESSION" -H 'Accept-Encoding: gzip' "$BASE/v1/overview/now"; done ) &
  LOOP=$!
  sleep 2
  sudo perf record -F 499 -e cpu-clock --call-graph=dwarf,16384 -p "$PID" -o "$WORK/perf.data" -- sleep 40
  wait "$LOOP"
  sudo perf script -i "$WORK/perf.data" | "$FLAMEGRAPH/stackcollapse-perf.pl" > "$WORK/stacks.mangled"
  docker run --rm -i swift:6.2-noble swift demangle --simplified < "$WORK/stacks.mangled" > "$WORK/stacks.folded"
  "$FLAMEGRAPH/flamegraph.pl" --title "GET /v1/overview/now (CPU, $IMAGE)" --width 1600 "$WORK/stacks.folded" > "$WORK/overview-now.svg"
  sudo rm -f "$WORK/perf.data"; rm "$WORK/stacks.mangled"
fi
rm "$WORK/session" "$WORK/state.json"

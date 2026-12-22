#!/bin/sh
# Short start smoke for one backend image (card E1CB7997): the container must come up on SQLite, migrate, and answer /health/live.
# Used by .github/workflows/docker-publish.yml per architecture BEFORE anything is pushed, so a red smoke publishes no tag.
# Usage: scripts/image-smoke.sh <image> [platform]      e.g. scripts/image-smoke.sh todo-smoke:amd64 linux/amd64
#   SMOKE_TIMEOUT=<seconds> (default 60) how long to wait for /health/live. Exit 0 = green, 1 = red.
set -u
IMAGE="${1:?usage: image-smoke.sh <image> [platform]}"
PLATFORM="${2:-}"
TIMEOUT="${SMOKE_TIMEOUT:-60}"
NAME="image-smoke-$$"
cleanup() { docker rm -fv "$NAME" >/dev/null 2>&1 || true; }
trap cleanup EXIT INT TERM

if [ -n "$PLATFORM" ]; then
  got="$(docker image inspect --format '{{.Os}}/{{.Architecture}}' "$IMAGE" 2>/dev/null)" || { echo "smoke: image $IMAGE not found"; exit 1; }
  [ "$got" = "$PLATFORM" ] || { echo "smoke: image is $got, expected $PLATFORM"; exit 1; }
fi
docker run -d --name "$NAME" -p 127.0.0.1::8080 \
  -e DATABASE_DRIVER=sqlite -e DB_NAME=/tmp/smoke.sqlite \
  -e RP_ID=localhost -e RP_NAME=Todolino -e RP_ORIGIN=http://localhost -e OAUTH_ISSUER=http://localhost \
  -e BOOTSTRAP_TOKEN=smoke-only -e SETTINGS_ENCRYPTION_KEY="$(head -c 32 /dev/urandom | base64)" \
  --entrypoint sh "$IMAGE" -c 'todo-app migrate --yes && exec todo-app serve --env production --hostname 0.0.0.0 --port 8080' >/dev/null ||
  { echo "smoke: container did not start"; exit 1; }
port="$(docker port "$NAME" 8080/tcp 2>/dev/null | head -1 | sed 's/.*://')"
i=0
until [ -n "$port" ] && curl -fsS -o /dev/null "http://127.0.0.1:$port/health/live" 2>/dev/null; do
  i=$((i + 1))
  if [ $i -gt "$TIMEOUT" ]; then echo "smoke: $IMAGE did not answer /health/live in ${TIMEOUT}s:"; docker logs "$NAME" 2>&1 | tail -20; exit 1; fi
  [ "$(docker inspect --format '{{.State.Running}}' "$NAME" 2>/dev/null)" = true ] || { echo "smoke: container exited:"; docker logs "$NAME" 2>&1 | tail -20; exit 1; }
  sleep 1
done
echo "smoke: $IMAGE green (${PLATFORM:-native})"

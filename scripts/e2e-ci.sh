#!/bin/sh
# Browser E2E against a published backend image (production bundle, SQLite), one fresh container and database per spec and
# browser: the bootstrap account is single use and the specs share state, so a spec never meets another spec's data.
# Used by .github/workflows/e2e.yml (cards D434B3FD, 330C57F8, A7865053, DA09D11A, 6515CAFA); runs the same way on a Mac with Docker.
# Usage: scripts/e2e-ci.sh <image> [spec:browser,browser ...]      e.g. scripts/e2e-ci.sh ghcr.io/magicalwig34653/todo-backend:sha-5e609bd
#   E2E_WEB_ROOT=<dir>  serve this PWA build (e.g. web/build) instead of the image's own: PWA changes against a published backend
#                       without a Swift build.
#   E2E_SHARD=<i>/<n>   only every n-th run of that list, so n machines together run all of it (e2e.yml).
#   E2E_LIST=1          print the runs and stop (scripts/test-test-level.py checks that the shards cover the list).
# Without specs the curated list below runs. Needs Docker, curl and `npx playwright install` for the browsers in web/.
set -u
IMAGE="${1:?usage: e2e-ci.sh <image> [spec:browsers ...]}"; shift
PORT="${E2E_PORT:-25173}"
ORIGIN="http://localhost:$PORT"
# Default run: (1) specs verified stable in all three browsers (Chromium, Firefox, WebKit), (2) every other spec in Chromium (the
# only browser the rest supports, see web/playwright.config.ts). New specs join (2) automatically; each run gets its own database.
# Not run: mail and server-settings (need an SMTP sink and a specially configured backend), review-variants-demo (only produces
# example pictures for the owner's review), polish-pages (picture tour over every page, about 11 minutes; on demand), component-catalog (dev server only, its own job in ci.yml).
MULTI="timestamps repo-line-refresh comment-limits comment-compare menus-and-modes review-note-multiline review-withdraw recurrence-rules plan-approval pipeline-settings pipeline-retry pipeline-overview pipeline-execution overview-pages now-redesign app-icons mandate-relogin project-groups task-move deploy-tab seats connection-requests"
# Phone specs (iPhone emulation, isMobile: Firefox cannot) run in Chromium and WebKit, the engine of Safari on the iPhone
# (card 0127E0DD: the 375 px width measurements must hold in WebKit, not only in Chromium).
PHONE="mobile-wide-card"
SKIP=" mail server-settings review-variants-demo polish-pages repo-line-stability deploy-variant-a deploy-folders component-catalog "
# Advisory: run and reported, but a red result does not fail the run. Only passkey-flow is left: its "invited person" test hangs
# for 90 s in the guest browser in roughly 1 of 20 Linux runs (cause not proven, cards CB70D313 and 188D611F). calendar and
# card-detail were removed again once their causes were proven and fixed (scroll animation, scrollbar gutter) and they stayed
# green in bounded Linux loops and on the runner. Remove passkey-flow too once that hang is explained or has stayed green.
ADVISORY=" passkey-flow "
if [ $# -eq 0 ]; then
  list=""
  for s in $MULTI; do list="$list $s:chromium,firefox,webkit"; done
  for s in $PHONE; do list="$list $s:chromium,webkit"; done
  list="$list repo-line-stability:chromium"
  for f in "$(dirname "$0")"/../web/e2e/*.spec.ts; do
    s="$(basename "$f" .spec.ts)"
    case " $MULTI $PHONE $SKIP " in *" $s "*) continue ;; esac
    list="$list $s:chromium"
  done
  if [ -n "${E2E_SHARD:-}" ]; then
    part="${E2E_SHARD%/*}"; parts="${E2E_SHARD#*/}"
    { [ "$part" -ge 1 ] && [ "$part" -le "$parts" ]; } || { echo "bad E2E_SHARD: $E2E_SHARD" >&2; exit 2; }
    # Dealt out run by run, not spec by spec: the three browsers of one spec may land on three machines.
    list="$(for e in $list; do for b in $(echo "${e#*:}" | tr ',' ' '); do echo "${e%%:*}:$b"; done; done | awk -v i="$part" -v n="$parts" '(NR - 1) % n == i - 1')"
  fi
  # shellcheck disable=SC2086  # the list is meant to split into one entry per word
  set -- $list
fi
[ -z "${E2E_LIST:-}" ] || { for e in "$@"; do for b in $(echo "${e#*:}" | tr ',' ' '); do echo "${e%%:*}:$b"; done; done; exit 0; }
NAME="e2e-ci-$$"
failed=""; advisory=""; ran=0
SFTP="e2e-ci-sftp-$$"
MOCK="e2e-ci-anthropic-$$"
REALTIME="e2e-ci-realtime-$$"
BACKEND_ENV=""
cleanup() { docker rm -fv "$MOCK" "$REALTIME" "$NAME" >/dev/null 2>&1 || true; }
cleanup_all() { cleanup; docker rm -fv "$SFTP" >/dev/null 2>&1 || true; }
trap cleanup_all EXIT INT TERM

# deploy-private needs a real SFTP server on a private address: a second container on the same Docker network, no published port.
start_private_sftp() {
  docker rm -fv "$SFTP" >/dev/null 2>&1 || true
  docker run -d --name "$SFTP" atmoz/sftp:alpine "deploy:sftp-Geheim-41d9:1001::site" >/dev/null || return 1
  i=0
  until docker exec "$SFTP" sh -c 'test -d /home/deploy/site && pgrep sshd >/dev/null' 2>/dev/null; do
    i=$((i + 1)); [ $i -gt 30 ] && return 1
    sleep 1
  done
  docker exec "$SFTP" sh -c 'printf "hi\n" > /home/deploy/site/index.php && chown 1001 /home/deploy/site/index.php' || return 1
  E2E_PRIVATE_SFTP_HOST="$(docker inspect --format '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' "$SFTP")"
  [ -n "$E2E_PRIVATE_SFTP_HOST" ] && export E2E_PRIVATE_SFTP_HOST
}

# The webhook spec saves an address, which needs the server's settings encryption key (ADR 0035). A throwaway key per run, only
# in the container environment, never written anywhere.
ENC_KEY="$(head -c 32 /dev/urandom | base64)"
start_backend() {
  cleanup
  docker run -d --rm --name "$NAME" -p "127.0.0.1:$PORT:8080" \
    -e DATABASE_DRIVER=sqlite -e DB_NAME=/tmp/e2e.sqlite \
    -e RP_ID=localhost -e RP_NAME=Todolino -e RP_ORIGIN="$ORIGIN" -e OAUTH_ISSUER="$ORIGIN" -e BOOTSTRAP_TOKEN=dev-bootstrap-only -e SETTINGS_ENCRYPTION_KEY="$ENC_KEY" \
    $BACKEND_ENV ${E2E_WEB_ROOT:+-v "$(cd "$E2E_WEB_ROOT" && pwd):/srv/web:ro"} --entrypoint sh "$IMAGE" -c 'todo-app migrate --yes && exec todo-app serve --env production --hostname 0.0.0.0 --port 8080' >/dev/null || return 1
  i=0
  until curl -fsS -o /dev/null "$ORIGIN/health/live" 2>/dev/null; do
    i=$((i + 1)); [ $i -gt 60 ] && { echo "backend did not start:"; docker logs "$NAME" 2>&1 | tail -20; return 1; }
    sleep 1
  done
}

# assistant-chat needs the Anthropic API stand-in (scripts/anthropic-mock.py, never a real call, ADR 0049). It runs in the network
# namespace of the backend container, so the backend reaches it as 127.0.0.1:18089 (plain http only to the own machine).
start_anthropic_mock() {
  docker run -d --name "$MOCK" --network "container:$NAME" -v "$(cd "$(dirname "$0")" && pwd)/anthropic-mock.py:/mock.py:ro" \
    python:3.13-alpine python -I /mock.py 18089 e2e-test-key >/dev/null || return 1
  i=0
  until docker exec "$MOCK" python -c 'import urllib.request; urllib.request.urlopen("http://127.0.0.1:18089/health")' 2>/dev/null; do
    i=$((i + 1)); [ $i -gt 30 ] && return 1
    sleep 1
  done
}

# phone-call, phone-entry and voice-local-only need the OpenAI Realtime stand-in (scripts/realtime-mock.py, never a real call) in the backend's network namespace:
# the backend reaches its WebSocket as 127.0.0.1:18091, the spec its control port 18092 (published with the backend container).
start_realtime_mock() {
  docker run -d --name "$REALTIME" --network "container:$NAME" -v "$(cd "$(dirname "$0")" && pwd)/realtime-mock.py:/mock.py:ro" \
    python:3.13-alpine python -I /mock.py 18091 18092 e2e-test-key >/dev/null || return 1
  i=0
  until curl -fsS -o /dev/null "http://127.0.0.1:18092/health" 2>/dev/null; do
    i=$((i + 1)); [ $i -gt 30 ] && return 1
    sleep 1
  done
}

for entry in "$@"; do
  spec="${entry%%:*}"; browsers="${entry#*:}"
  for browser in $(echo "$browsers" | tr ',' ' '); do
    ran=$((ran + 1))
    echo "=== $spec [$browser] ==="
    unset E2E_ASSISTANT
    BACKEND_ENV=""
    { [ "$spec" = assistant-chat ] || [ "$spec" = assistant-route ]; } && BACKEND_ENV="-e ANTHROPIC_API_KEY=e2e-test-key -e ANTHROPIC_BASE_URL=http://127.0.0.1:18089"
    { [ "$spec" = phone-call ] || [ "$spec" = phone-entry ] || [ "$spec" = voice-local-only ]; } && BACKEND_ENV="-e OPENAI_API_KEY=e2e-test-key -e TODO_OPENAI_BASE_URL=http://127.0.0.1:18091 -p 127.0.0.1:18092:18092"
    [ "$spec" = password-change ] && BACKEND_ENV="-e PASSWORD_LOGIN_ENABLED=true"
    [ "$spec" = voice-settings ] && BACKEND_ENV="-e OPENAI_API_KEY=e2e-test-key -e TODO_TTS_VOICE=nova"
    [ "$spec" = voice-local-only-locked ] && BACKEND_ENV="-e TODO_VOICE_LOCAL_ONLY_PROJECTS=,"
    if ! start_backend; then failed="$failed $spec:$browser(start)"; continue; fi
    unset E2E_PRIVATE_SFTP_HOST E2E_OWN_SERVER_HOST
    if [ "$spec" = assistant-chat ] || [ "$spec" = assistant-route ]; then
      start_anthropic_mock || { failed="$failed $spec:$browser(mock)"; continue; }
      export E2E_ASSISTANT=1
    fi
    if { [ "$spec" = phone-call ] || [ "$spec" = phone-entry ] || [ "$spec" = voice-local-only ]; } && ! start_realtime_mock; then failed="$failed $spec:$browser(mock)"; continue; fi
    if [ "$spec" = deploy-private ] && ! start_private_sftp; then failed="$failed $spec:$browser(sftp)"; continue; fi
    # The backend container's own address: a target there is the Todolino server itself (deploy_target_own_server).
    if [ "$spec" = deploy-private ]; then
      E2E_OWN_SERVER_HOST="$(docker inspect --format '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' "$NAME")"
      [ -n "$E2E_OWN_SERVER_HOST" ] && export E2E_OWN_SERVER_HOST
    fi
    if ! (cd "$(dirname "$0")/../web" && E2E_BASE_URL="$ORIGIN" npx playwright test "e2e/$spec.spec.ts" --project="$browser" --reporter=line --output="test-results/$spec-$browser-$ran"); then
      case "$ADVISORY" in
        *" $spec "*) advisory="$advisory $spec:$browser" ;;
        *) failed="$failed $spec:$browser" ;;
      esac
      docker logs "$NAME" 2>&1 | tail -15
    fi
  done
done
echo
[ -z "$advisory" ] || echo "E2E ADVISORY (did not fail the run):$advisory"
if [ -n "$failed" ]; then echo "E2E FAILED ($ran runs):$failed"; exit 1; fi
echo "E2E OK ($ran runs)"

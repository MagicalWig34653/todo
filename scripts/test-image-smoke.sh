#!/bin/sh
# Test for scripts/image-smoke.sh (card E1CB7997): a red smoke must exit non-zero, a green one zero.
# Red case: an image that never serves /health/live (alpine, short timeout). Green case (needs a pullable backend image):
#   SMOKE_GREEN_IMAGE=ghcr.io/magicalwig34653/todo-backend:edge scripts/test-image-smoke.sh
set -u
here="$(cd "$(dirname "$0")" && pwd)"
fail=0
# Red means exactly exit 1 (not "script missing" = 127).
SMOKE_TIMEOUT=3 "$here/image-smoke.sh" alpine:3 >/dev/null 2>&1; rc=$?
if [ $rc -eq 1 ]; then echo "ok: smoke on a non-backend image is red"; else echo "FAIL: smoke on alpine must exit 1, got $rc"; fail=1; fi
SMOKE_TIMEOUT=3 "$here/image-smoke.sh" alpine:3 linux/s390x >/dev/null 2>&1; rc=$?
if [ $rc -eq 1 ]; then echo "ok: platform mismatch is red"; else echo "FAIL: platform mismatch must exit 1, got $rc"; fail=1; fi
# Order in the workflow: smoke and CI wait come before the first push, the merge job needs build and sets latest.
wf="$here/../.github/workflows/docker-publish.yml"
smoke="$(grep -n 'run: scripts/image-smoke.sh' "$wf" | head -1 | cut -d: -f1)"; ci="$(grep -n 'run: scripts/wait-for-ci.sh' "$wf" | head -1 | cut -d: -f1)"; push="$(grep -n 'push-by-digest' "$wf" | head -1 | cut -d: -f1)"
if [ -n "$smoke" ] && [ -n "$ci" ] && [ -n "$push" ] && [ "$smoke" -lt "$ci" ] && [ "$ci" -lt "$push" ]; then echo "ok: smoke, then CI wait, then push"; else echo "FAIL: gate order in docker-publish.yml"; fail=1; fi
grep -q 'value=latest' "$wf" && grep -q 'type=edge' "$wf" && grep -q 'needs: \[build, same-web-files\]' "$wf" || { echo "FAIL: tags/needs in docker-publish.yml"; fail=1; }
if [ -n "${SMOKE_GREEN_IMAGE:-}" ]; then
  if "$here/image-smoke.sh" "$SMOKE_GREEN_IMAGE" ${SMOKE_GREEN_PLATFORM:-}; then echo "ok: smoke on $SMOKE_GREEN_IMAGE is green"; else echo "FAIL: smoke on $SMOKE_GREEN_IMAGE must be green"; fail=1; fi
fi
exit $fail

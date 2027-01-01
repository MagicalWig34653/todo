#!/bin/sh
# Concept pictures (card 2A74BB01): real app shell and catalog components, mockup.svelte in place of the projects page.
# Needs Docker and web/node_modules. Local only: fresh backend container, invented or given names, nothing is committed.
# Usage: SPARSAM_LOCAL="reason" sparsam render.sh <out dir under $HOME> [names.json]
set -eu
here="$(cd "$(dirname "$0")" && pwd)"; root="$(cd "$here/../../.." && pwd)"
out="$1"; names="${2:-$here/names.example.json}"
mkdir -p "$out"
page="$root/web/src/lib/components/ProjectsView.svelte"; spec="$root/web/e2e/zz-priority-mockup.spec.ts"
web="$(mktemp -d "$HOME/.priority-mockup.XXXXXX")"; cp "$page" "$web.orig"
restore() { cp "$web.orig" "$page"; rm -rf "$spec" "$web" "$web.orig"; }
trap restore EXIT INT TERM
cp "$here/mockup.svelte" "$page"
cp "$here/mockup.spec.ts" "$spec"
(cd "$root/web" && npm run build >/dev/null)
cp -R "$root/web/build/." "$web/"
MOCK_NAMES="$names" SHOTS_DIR="$out" E2E_WEB_ROOT="$web" E2E_PORT="${E2E_PORT:-25391}" \
	"$root/scripts/e2e-ci.sh" "${IMAGE:-ghcr.io/magicalwig34653/todo-backend:edge}" zz-priority-mockup:chromium

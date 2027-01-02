#!/bin/sh
# The app files (PWA, /srv/web) must be the same in the image of every architecture (card 083F5DF1): copies on amd64 and
# arm64 serve one origin, so a differing service worker or version.json makes the browser reinstall the app again and again.
# Used by .github/workflows/docker-publish.yml: one list per architecture, compared before any tag is set.
#   same-web-files.sh list IMAGE OUT     write "sha256  path" of every file below /srv/web of the image
#   same-web-files.sh compare A B        exit 1 and name the files when the two lists differ (or are empty)
set -eu

case "${1:-}" in
  list)
    image="$2"; out="$3"
    dir="$(mktemp -d)"
    id="$(docker create "$image")"
    trap 'docker rm "$id" >/dev/null 2>&1; rm -rf "$dir"' EXIT
    docker cp "$id:/srv/web/." "$dir"
    (cd "$dir" && find . -type f -exec sha256sum {} + | LC_ALL=C sort -k 2) >"$out"
    [ -s "$out" ] || { echo "no app files in $image" >&2; exit 1; }
    echo "$(wc -l <"$out") app files in $image"
    ;;
  compare)
    [ -s "$2" ] && [ -s "$3" ] || { echo "missing or empty file list: $2 $3" >&2; exit 1; }
    if diff "$2" "$3"; then
      echo "same app files: $(wc -l <"$2")"
    else
      echo "app files differ between the architectures (< $2, > $3)" >&2
      exit 1
    fi
    ;;
  *)
    echo "usage: $0 list IMAGE OUT | compare A B" >&2
    exit 2
    ;;
esac

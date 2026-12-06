#!/usr/bin/env bash
# Writes the change list of an image build: one section per commit, newest first. The Docker workflow puts it into the
# image label org.todolino.changes (--label), deploy/swarm/update.sh shows the part between the running and the new
# revision before it asks (deploy/swarm/changes.sh). Not tied to this project: run it in any git checkout.
#
# Usage: scripts/image-changes.sh [--max N] [--label] [REV]
#   REV      newest commit (default HEAD)
#   --max N  look at the newest N commits (default 200; a shallow clone needs at least that depth)
#   --label  write the label value instead of Markdown: gzip, then base64 on one line
#
# Format (Markdown):
#   ## <full commit> · <YYYY-MM-DD>
#   - one bullet per "Neu: <Stichpunkt>" line of the commit message, else the subject (without a leading card ID)
#   - "Breaking: <Stichpunkt>" and "Migration: <Stichpunkt>" (also "Handgriff:") lines become bullets that keep their marker
#     ("- Breaking: ..."); update.sh shows them red/bold (Breaking) and yellow (Migration) on top of the list
# Breaking rule (Conventional Commits, https://www.conventionalcommits.org): a subject "type!: text" or "type(scope)!: text" and a
#   body line "BREAKING CHANGE: text" (also "BREAKING-CHANGE:") become "- Breaking: text" bullets, like the own "Breaking:" marker.
#   A CHANGELOG section is not read (the list is built from commits only).
# Commits without a user-visible change get only a marker, so update.sh still finds the running revision:
#   <!-- skip <full commit> -->
# Skipped: merges, [skip ci], subjects starting with ci:/test:/tests:, and commits that only touch tests, CI or docs
# (paths matching CHANGES_SKIP_PATHS, an extended regex).
set -euo pipefail
MAX=200; LABEL=0; REV=HEAD
while [ $# -gt 0 ]; do
  case "$1" in
    --max) MAX="${2:?missing value for --max}"; shift 2 ;;
    --label) LABEL=1; shift ;;
    -h|--help) sed -n '2,22p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    -*) echo "unknown option: $1 (see --help)" >&2; exit 64 ;;
    *) REV="$1"; shift ;;
  esac
done
[[ "$MAX" =~ ^[1-9][0-9]*$ ]] || { echo "--max needs a positive number" >&2; exit 64; }
SKIP_PATHS="${CHANGES_SKIP_PATHS:-^(Tests/|web/(tests|e2e)/|\.github/|docs/|scripts/test-)|\.(test|spec)\.[cm]?[jt]s$}"

markdown() {
  local sha parents subject body date files bullets footer
  echo "# Änderungen"
  for sha in $(git log -n "$MAX" --format=%H "$REV"); do
    parents="$(git show -s --format=%P "$sha")"
    subject="$(git show -s --format=%s "$sha")"
    files="$(git diff-tree --no-commit-id --name-only -r --root "$sha")"
    if [[ "$parents" == *" "* || "$subject" == *"[skip ci]"* || "$subject" == *"[ci skip]"* ]] \
       || grep -qiE '^(ci|tests?)(\([^)]*\))?:' <<<"$subject" \
       || [ -z "$files" ] || ! grep -qvE "$SKIP_PATHS" <<<"$files"; then
      echo; echo "<!-- skip $sha -->"; continue
    fi
    body="$(git show -s --format=%b "$sha")"
    date="$(git show -s --format=%cs "$sha")"
    bullets="$(sed -n -E -e 's/^Neu:[[:space:]]*(..*)$/- \1/p' -e 's/^(Breaking|Migration|Handgriff):[[:space:]]*(..*)$/- \1: \2/p' <<<"$body")"
    subject="$(sed -E 's/^[0-9A-F]{8}[[:space:]]+//' <<<"$subject")"
    # Conventional Commits: "type!:" in the subject, "BREAKING CHANGE:" footer in the body
    if grep -qE '^[A-Za-z]+(\([^)]*\))?!:' <<<"$subject"; then
      bullets="$(printf '%s\n- Breaking: %s' "$bullets" "$(sed -E 's/^[A-Za-z]+(\([^)]*\))?!:[[:space:]]*//' <<<"$subject")" | sed '/^$/d')"
    fi
    footer="$(sed -n -E 's/^BREAKING[ -]CHANGE:[[:space:]]*(..*)$/- Breaking: \1/p' <<<"$body")"
    if [ -n "$footer" ]; then bullets="$(printf '%s\n%s' "$bullets" "$footer" | sed '/^$/d')"; fi
    if [ -z "$bullets" ]; then bullets="- $subject"; fi
    printf '\n## %s · %s\n%s\n' "$sha" "$date" "$bullets"
  done
}

if [ "$LABEL" = 1 ]; then markdown | gzip -9n | base64 | tr -d '\n'; echo
else markdown; fi

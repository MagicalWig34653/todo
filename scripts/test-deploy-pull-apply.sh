#!/usr/bin/env bash
# Card C9EAE63B: a branch made from a pull without the GitHub App must not set back commits that were never uploaded.
# Real local git repository, no network.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
repo=$tmp/repo
export GIT_AUTHOR_NAME=t GIT_AUTHOR_EMAIL=t@example.invalid GIT_COMMITTER_NAME=t GIT_COMMITTER_EMAIL=t@example.invalid
g() { git -c commit.gpgsign=false -C "$repo" "$@"; }
fail() { echo "FAIL: $*" >&2; exit 1; }

git init -q -b main "$repo"
printf 'one\ntwo\nthree\nfour\nfive\n' > "$repo/about.php"; printf 'contact\n' > "$repo/contact.php"
g add -A; g commit -qm uploaded; uploaded=$(g rev-parse HEAD)
# A side branch whose upload says nothing about main.
g switch -qc side; g commit -qm side --allow-empty; side=$(g rev-parse HEAD); g switch -q main
printf 'ONE\ntwo\nthree\nfour\nfive\n' > "$repo/about.php"; printf 'contact new\n' > "$repo/contact.php"
g commit -qam "not uploaded"; newer=$(g rev-parse HEAD)

# The server still holds the uploaded contact.php and a designer change on top of the uploaded about.php.
answer() { python3 -I -c '
import json, sys
files = [{"path": p, "encoding": "utf-8", "content": c} for p, c in
         (("about.php", "one\ntwo\nthree\nfour\nfive by designer\n"), ("contact.php", "contact\n"))]
print(json.dumps({"ok": True, "branch": "server/test-2026-12-22", "commitMessage": "pulled", "files": files, "startCommits": sys.argv[1:]}))' "$@"; }
apply() { python3 -I "$here/deploy-pull-apply.py" "$repo" "$@"; }

check_merge() { # $1 = label, $2 = expected start
  start=$(g rev-parse HEAD~1)
  g switch -q main; g switch -qc "merge-$1"; g merge -q --no-edit server/test-2026-12-22 || fail "$1: merge conflict"
  [ "$(cat "$repo/contact.php")" = "contact new" ] || fail "$1: a commit that was never uploaded was set back (contact.php)"
  [ "$(cat "$repo/about.php")" = "$(printf 'ONE\ntwo\nthree\nfour\nfive by designer')" ] || fail "$1: about.php lost a change"
  [ "$start" = "$2" ] || fail "$1: branch does not start at the expected commit"
  g switch -q main; g branch -qD "merge-$1" server/test-2026-12-22
}

answer "$uploaded" | apply >/dev/null; check_merge head "$uploaded"
answer "$uploaded" | apply --base main >/dev/null; check_merge base "$uploaded"
# Unknown and unrelated commits are skipped, the usable one still counts.
answer "$(printf 'f%.0s' {1..40})" "$side" "$uploaded" | apply >/dev/null; check_merge mixed "$uploaded"
# Without a known upload the branch starts at the base, as before.
answer | apply >/dev/null; [ "$(g rev-parse HEAD~1)" = "$newer" ] || fail "no upload: not on the base"
g switch -q main; g branch -qD server/test-2026-12-22
# Not a commit id: refused. A shallow clone without the uploaded commit: refused, it could not be honoured.
rc=0; answer "--all" | apply >/dev/null 2>&1 || rc=$?; [ "$rc" = 2 ] || fail "bad commit id: exit $rc"
git clone -q --depth 1 "file://$repo" "$tmp/shallow"
rc=0; answer "$uploaded" | python3 -I "$here/deploy-pull-apply.py" "$tmp/shallow" >/dev/null 2>&1 || rc=$?; [ "$rc" = 2 ] || fail "shallow clone: exit $rc"
[ -z "$(git -C "$tmp/shallow" branch --list 'server/*')" ] || fail "shallow clone: a branch was left behind"
echo "deploy-pull-apply: OK"

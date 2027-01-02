#!/bin/sh
# Test for scripts/same-web-files.sh (card 083F5DF1): the PWA files of the amd64 and arm64 image must be identical.
# Offline: a stub `docker` hands out prepared folders as the content of the image.
set -u
here="$(cd "$(dirname "$0")" && pwd)"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
fail=0
check() { # name, expected exit code, command...
  name="$1"; want="$2"; shift 2
  "$@" >"$tmp/out" 2>&1; rc=$?
  if [ "$rc" -eq "$want" ]; then echo "ok: $name"; else echo "FAIL: $name: exit $want expected, got $rc"; cat "$tmp/out"; fail=1; fi
}

mkdir -p "$tmp/bin" "$tmp/one/_app" "$tmp/other/_app" "$tmp/empty"
# `docker create IMAGE` prints the image as container id, `docker cp ID:/srv/web/. DIR` copies $tmp/ID.
cat >"$tmp/bin/docker" <<STUB
#!/bin/sh
case "\$1" in
  create) echo "\$2" ;;
  cp) id="\${2%%:*}"; cp -R "$tmp/\$id/." "\$3" ;;
  rm) ;;
  *) exit 2 ;;
esac
STUB
chmod +x "$tmp/bin/docker"
for arch in one other; do
  echo '{"version":"abc"}' >"$tmp/$arch/_app/version.json"
  echo '<html></html>' >"$tmp/$arch/index.html"
done

list() { PATH="$tmp/bin:$PATH" "$here/same-web-files.sh" list "$1" "$2"; }
compare() { "$here/same-web-files.sh" compare "$tmp/a.sha256" "$tmp/b.sha256"; }

check "list of an image" 0 list one "$tmp/a.sha256"
check "list of the other image" 0 list other "$tmp/b.sha256"
check "identical files are green" 0 compare

echo '{"version":"def"}' >"$tmp/other/_app/version.json"
check "list after a changed file" 0 list other "$tmp/b.sha256"
check "a file with other content is red" 1 compare
grep -q '_app/version.json' "$tmp/out" || { echo "FAIL: the differing file is not named"; fail=1; }

echo '{"version":"abc"}' >"$tmp/other/_app/version.json"
echo x >"$tmp/other/extra.js"
check "list with an extra file" 0 list other "$tmp/b.sha256"
check "an extra file is red" 1 compare

check "an image without app files is red" 1 list empty "$tmp/b.sha256"
: >"$tmp/a.sha256"; : >"$tmp/b.sha256"
check "two empty lists are red" 1 compare
check "a missing list is red" 1 "$here/same-web-files.sh" compare "$tmp/a.sha256" "$tmp/nothing"

# The workflow: both builds get the commit, and no tag is set before the comparison passed.
wf="$here/../.github/workflows/docker-publish.yml"
[ "$(grep -c 'APP_COMMIT=${{ github.sha }}' "$wf")" -eq 2 ] || { echo "FAIL: both image builds must get APP_COMMIT"; fail=1; }
grep -q 'same-web-files.sh list' "$wf" && grep -q 'same-web-files.sh compare' "$wf" || { echo "FAIL: docker-publish.yml does not compare the app files"; fail=1; }
grep -q 'needs: \[build, same-web-files\]' "$wf" || { echo "FAIL: merge must wait for the comparison"; fail=1; }
exit $fail

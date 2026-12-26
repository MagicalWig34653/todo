#!/bin/sh
# Test for scripts/ci-test-shard.sh (card 87DEF800): the shards together run every test exactly once, they are balanced by the
# measured seconds, and a failing or short class turns its shard red. Uses a stand-in for the XCTest binary (no Swift, no network).
set -u
here="$(cd "$(dirname "$0")" && pwd)"
tmp="$(mktemp -d "${TMPDIR:-/tmp}/shard-test.XXXXXX")"
trap 'rm -rf "$tmp"' EXIT
fail=0
bad() { echo "FAIL $1"; fail=1; }

cat > "$tmp/bin" <<'STUB'
#!/bin/sh
if [ "$1" = --list-tests ]; then
  echo "Listing 9 tests in Stub.xctest:"
  for t in A/a1 A/a2 A/a3 A/a4 B/b1 B/b2 C/c1 D/d1 E/e1; do echo "M.$t"; done
  exit 0
fi
n="$("$0" --list-tests | grep -c "^$1/")"
echo "$1" >> "$RAN"
[ -z "${SWALLOW:-}" ] || n=$((n - 1))
printf 'a log line with a zero byte \0 in it\n'
[ "$n" = 1 ] && word=test || word=tests
echo "	 Executed $n $word, with 0 failures (0 unexpected) in 0.1 (0.1) seconds"
[ "${BROKEN:-}" != "$1" ] || exit 1
STUB
chmod +x "$tmp/bin"
printf '# seconds\nM.E 100\nM.A 2\nM.B 2\n' > "$tmp/times"

export RAN="$tmp/ran" TEST_TIMES="$tmp/times" TEST_WORKERS=3
: > "$RAN"
for i in 1 2; do
  "$here/ci-test-shard.sh" "$i" 2 "$tmp/bin" >"$tmp/out$i" 2>&1 || { bad "shard $i is red"; cat "$tmp/out$i"; }
done
[ "$(sort "$RAN" | tr '\n' ' ')" = "M.A M.B M.C M.D M.E " ] && echo "ok   every class runs exactly once" || bad "classes run: $(sort "$RAN" | tr '\n' ' ')"
grep -q '^shard 1/2: 1 of 9 tests, classes: M.E$' "$tmp/out1" && echo "ok   the slow class has a shard of its own" || bad "not balanced by seconds: $(grep '^shard' "$tmp/out1")"
[ "$(cat "$tmp/out1" "$tmp/out2" | grep -ac 'zero byte')" = 5 ] && echo "ok   every log is printed" || bad "logs are missing"
SWALLOW=1 "$here/ci-test-shard.sh" 2 2 "$tmp/bin" >/dev/null 2>&1 && bad "a swallowed test must be red" || echo "ok   a missing test is red"
BROKEN=M.C "$here/ci-test-shard.sh" 2 2 "$tmp/bin" >/dev/null 2>&1 && bad "a failing class must be red" || echo "ok   a failing class is red"
"$here/ci-test-shard.sh" 3 2 "$tmp/bin" >/dev/null 2>&1 && bad "index outside 1..N must be red" || echo "ok   index outside 1..N is red"
printf '#!/bin/sh\nexit 0\n' > "$tmp/empty"; chmod +x "$tmp/empty"
"$here/ci-test-shard.sh" 1 2 "$tmp/empty" >/dev/null 2>&1 && bad "an empty test list must be red" || echo "ok   an empty test list is red"
exit "$fail"

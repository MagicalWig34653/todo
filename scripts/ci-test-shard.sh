#!/bin/sh
# Runs one of N shards of the built XCTest binary (card 87DEF800, job "Backend tests" in ci.yml). Test classes are dealt to
# the shards slowest first (measured seconds, scripts/ci-test-times.txt), always to the shard with the least time, so every
# class lands in exactly one shard. Within a shard each class is its own process, TEST_WORKERS of them side by side (every
# process has its own scratch directory and SQLite files). Red when a class fails or executes another number of tests than
# the binary lists for it.
# Usage: scripts/ci-test-shard.sh <index 1..N> <N> [xctest-binary]
set -eu
index="${1:?usage: ci-test-shard.sh <index> <count> [binary]}"
count="${2:?usage: ci-test-shard.sh <index> <count> [binary]}"
bin="${3:-.build/debug/TodoPackageTests.xctest}"
times="${TEST_TIMES:-$(dirname "$0")/ci-test-times.txt}"
workers="${TEST_WORKERS:-4}"
[ "$index" -ge 1 ] && [ "$index" -le "$count" ] || { echo "shard index $index outside 1..$count" >&2; exit 2; }
work="$(mktemp -d "${TMPDIR:-/tmp}/shard.XXXXXX")"
trap 'rm -rf "$work"' EXIT

"$bin" --list-tests > "$work/list"
# "<seconds> <tests> <Module.Class>", slowest first; then "<shard> <tests> <Module.Class>".
grep -oE '[A-Za-z0-9_]+\.[A-Za-z0-9_]+/[A-Za-z0-9_]+' "$work/list" | sed 's|/.*||' | sort | uniq -c |
  awk -v times="$times" 'BEGIN { while ((getline line < times) > 0) { split(line, f, " "); if (f[1] !~ /^#/) t[f[1]] = f[2] } }
    { print (($2 in t) ? t[$2] : $1), $1, $2 }' | sort -k1,1nr -k3,3 |
  awk -v n="$count" '{ best = 1; for (i = 2; i <= n; i++) if (load[i] < load[best]) best = i; load[best] += ($1 > 0 ? $1 : 1); print best, $2, $3 }' > "$work/plan"
[ -s "$work/plan" ] || { echo "no tests listed by $bin:" >&2; head -20 "$work/list" >&2; exit 1; }

total="$(awk '{s += $2} END {print s}' "$work/plan")"
expected="$(awk -v i="$index" '$1 == i {s += $2} END {print s + 0}' "$work/plan")"
classes="$(awk -v i="$index" '$1 == i {print $3}' "$work/plan" | paste -sd, -)"
echo "shard $index/$count: $expected of $total tests, classes: $classes"
[ -n "$classes" ] || exit 0

# One line per finished class while running (a hang shows which class is missing), the full logs afterwards.
awk -v i="$index" '$1 == i {print $3, $2}' "$work/plan" |
  BIN="$bin" WORK="$work" xargs -n 2 -P "$workers" sh -c '
    start=$(date +%s); rc=0
    "$BIN" "$0" > "$WORK/$0.log" 2>&1 || rc=$?
    ran="$(grep -aoE "Executed [0-9]+ tests?" "$WORK/$0.log" | tail -1 | awk "{print \$2}")"
    if [ "$rc" = 0 ] && [ "$ran" = "$1" ]; then verdict=ok; else verdict=FAIL; echo "$0: exit $rc, executed ${ran:-no} of $1 tests" >> "$WORK/failed"; fi
    echo "$verdict $0: $1 tests, $(($(date +%s) - start)) s"'
cat "$work"/*.log
[ ! -s "$work/failed" ] || { echo "FAIL shard $index/$count:" >&2; cat "$work/failed" >&2; exit 1; }
echo "shard $index/$count executed all $expected tests"

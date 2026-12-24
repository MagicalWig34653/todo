#!/bin/sh
# Runs one of N shards of the built XCTest binary (card 87DEF800, job "Backend tests" in ci.yml). Test classes are dealt
# to the shards largest first, always to the shard with the fewest tests, so every class lands in exactly one shard.
# The run is red when the binary executes another number of tests than the shard holds.
# Usage: scripts/ci-test-shard.sh <index 1..N> <N> [xctest-binary]
set -eu
index="${1:?usage: ci-test-shard.sh <index> <count> [binary]}"
count="${2:?usage: ci-test-shard.sh <index> <count> [binary]}"
bin="${3:-.build/debug/TodoPackageTests.xctest}"
[ "$index" -ge 1 ] && [ "$index" -le "$count" ] || { echo "shard index $index outside 1..$count" >&2; exit 2; }
work="$(mktemp -d "${TMPDIR:-/tmp}/shard.XXXXXX")"
trap 'rm -rf "$work"' EXIT

"$bin" --list-tests > "$work/list"
# "<tests> <Module.Class>", largest first; then "<shard> <tests> <Module.Class>".
grep -oE '[A-Za-z0-9_]+\.[A-Za-z0-9_]+/[A-Za-z0-9_]+' "$work/list" | sed 's|/.*||' | sort | uniq -c |
  awk '{print $1, $2}' | sort -k1,1nr -k2,2 |
  awk -v n="$count" '{ best = 1; for (i = 2; i <= n; i++) if (load[i] < load[best]) best = i; load[best] += $1; print best, $1, $2 }' > "$work/plan"
[ -s "$work/plan" ] || { echo "no tests listed by $bin:" >&2; head -20 "$work/list" >&2; exit 1; }

total="$(awk '{s += $2} END {print s}' "$work/plan")"
expected="$(awk -v i="$index" '$1 == i {s += $2} END {print s + 0}' "$work/plan")"
classes="$(awk -v i="$index" '$1 == i {print $3}' "$work/plan" | paste -sd, -)"
echo "shard $index/$count: $expected of $total tests, classes: $classes"
[ -n "$classes" ] || exit 0

# tee keeps the output live; the status file keeps the binary's exit code through the pipe.
{ rc=0; "$bin" "$classes" 2>&1 || rc=$?; echo "$rc" > "$work/status"; } | tee "$work/log"
[ "$(cat "$work/status")" = 0 ] || exit 1
executed="$(grep -aoE 'Executed [0-9]+ tests?' "$work/log" | tail -1 | awk '{print $2}')"
[ "$executed" = "$expected" ] || { echo "FAIL shard $index/$count executed ${executed:-no} tests, expected $expected" >&2; exit 1; }
echo "shard $index/$count executed all $expected tests"

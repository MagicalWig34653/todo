#!/usr/bin/env bash
# Tests deploy/swarm/update.sh offline: no network, no Swarm. curl and docker are stubs (curl serves a fake ghcr.io registry
# from files), swarm-deploy.sh is replaced in a temp copy of the tree.
#  1. Readiness-check URL: the env file wins over PUBLIC_BASE_URL from the caller's shell.
#  2. Change list: scripts/image-changes.sh writes the list (the CI puts it base64-encoded into the image label
#     org.todolino.changes); update.sh shows the entries between the running and the new revision before the confirmation,
#     also with --dry-run, and goes on with a hint when the new image has no list.
set -u
root="$(cd "$(dirname "$0")/.." && pwd)"
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
fail=0
ok() { echo "ok   $1"; }
bad() { echo "FAIL $1"; fail=1; }
mkdir -p "$tmp/tree/deploy" "$tmp/tree/scripts" "$tmp/bin" "$tmp/reg"
cp -R "$root/deploy/swarm" "$tmp/tree/deploy/swarm"
printf '#!/usr/bin/env bash\nexit 0\n' > "$tmp/tree/scripts/swarm-deploy.sh"
chmod +x "$tmp/tree/scripts/swarm-deploy.sh"
# curl stub: readiness checks go to curl.log, registry requests to reg.log and are answered from $tmp/reg
# (manifest-<tag>, blob-<hex>); unknown manifests fail like curl -f on a 404.
cat > "$tmp/bin/curl" <<CEOF
#!/usr/bin/env bash
url=""; for a in "\$@"; do case "\$a" in http*) url="\$a" ;; esac; done
case "\$url" in
  */health/*) echo "curl \$*" >> "$tmp/curl.log"; echo ok ;;
  *ghcr.io/token*) echo "\$url" >> "$tmp/reg.log"; echo '{"token":"t"}' ;;
  */manifests/*) echo "\$url" >> "$tmp/reg.log"; f="$tmp/reg/manifest-\${url##*/}"; [ -f "\$f" ] || exit 22; cat "\$f" ;;
  */blobs/sha256:*) echo "\$url" >> "$tmp/reg.log"; f="$tmp/reg/blob-\${url##*sha256:}"; [ -f "\$f" ] || exit 22; cat "\$f" ;;
  *) echo "\$url" >> "$tmp/reg.log"; exit 22 ;;
esac
CEOF
# docker stub: the service is converged, so the rollout waits return at once
cat > "$tmp/bin/docker" <<'DEOF'
#!/usr/bin/env bash
case "$*" in
  *"UpdateStatus.State"*) echo completed ;;
  "service ls"*) echo "todo_backend 2/2" ;;
  *"Spec.Mode.Replicated.Replicas"*) echo 0 ;;
esac
exit 0
DEOF
chmod +x "$tmp/bin/curl" "$tmp/bin/docker"

# ---------- 1. readiness-check URL ----------
# run NAME EXPECTED_URL ("" = no readiness check) SHELL_VAR ENV_FILE_LINE...
run() {
  local name="$1" want="$2" shellvar="$3"; shift 3
  printf '%s\n' "TODO_IMAGE_TAG=sha-old" "$@" > "$tmp/stack.env"; : > "$tmp/curl.log"
  local rc=0
  if [ -n "$shellvar" ]; then
    env -i PATH="$tmp/bin:$PATH" "PUBLIC_BASE_URL=$shellvar" bash "$tmp/tree/deploy/swarm/update.sh" --env-file "$tmp/stack.env" --tag sha-new --yes >"$tmp/out" 2>&1 || rc=$?
  else
    env -i PATH="$tmp/bin:$PATH" bash "$tmp/tree/deploy/swarm/update.sh" --env-file "$tmp/stack.env" --tag sha-new --yes >"$tmp/out" 2>&1 || rc=$?
  fi
  local log; log="$(cat "$tmp/curl.log")"
  if [ "$rc" != 0 ]; then bad "$name (rc $rc): $(tail -n 3 "$tmp/out")"
  elif [ -z "$want" ]; then if [ -z "$log" ]; then ok "$name"; else bad "$name: unexpected curl: $log"; fi
  elif [[ "$log" == *"$want/health/ready"* && "$log" != *timetrack* ]]; then ok "$name"
  else bad "$name (wanted $want): $log"; fi
}
run "shell PUBLIC_BASE_URL ignored, RP_ORIGIN used" "https://todo.example" "https://timetrack.example" RP_ORIGIN=https://todo.example
run "env file PUBLIC_BASE_URL wins over shell" "https://file.example" "https://timetrack.example" RP_ORIGIN=https://todo.example PUBLIC_BASE_URL=https://file.example
run "no shell variable, RP_ORIGIN used" "https://todo.example" "" RP_ORIGIN=https://todo.example
run "shell variable only, env file without URL: no check" "" "https://timetrack.example" FOO=bar

# ---------- 2. change list ----------
# A small history: the running image is built from "old", the new one from "new" (its own commit).
repo="$tmp/repo"; mkdir -p "$repo"
g() { git -C "$repo" -c user.name=t -c user.email=t@example.invalid -c commit.gpgsign=false "$@" >/dev/null; }
n=0
commit() { # commit FILE SUBJECT [BODY]
  n=$((n + 1)); mkdir -p "$repo/$(dirname "$1")"; echo "$n" >> "$repo/$1"; g add -A
  GIT_AUTHOR_DATE="2026-12-0${n}T10:00:00Z" GIT_COMMITTER_DATE="2026-12-0${n}T10:00:00Z" g commit -q -m "$2" ${3:+-m "$3"}
}
g init -q -b main
commit Sources/a.swift "Ancient change before the running image"
commit Sources/b.swift "Running image change"
old_rev="$(git -C "$repo" rev-parse HEAD)"
commit Tests/c.swift "Cover the export with a test"
commit .github/workflows/ci.yml "Pin the runner image"
commit docs/STATUS.md "1A69D7DF Doku: Stand [skip ci]"
commit Sources/d.swift "1A69D7DF Show the export button" "Neu: Export als CSV im Projektmenü
Neu: Export merkt sich das letzte Format"
g checkout -q -b side
commit Sources/e.swift "Fix the date parser for leap years"
g checkout -q main
GIT_AUTHOR_DATE="2026-12-08T10:00:00Z" GIT_COMMITTER_DATE="2026-12-08T10:00:00Z" g merge -q --no-ff side -m "Merge branch 'side'"
new_rev="$(git -C "$repo" rev-parse HEAD)"

changes_md="$(cd "$repo" && bash "$root/scripts/image-changes.sh")" || bad "image-changes.sh failed"
(cd "$repo" && bash "$root/scripts/image-changes.sh" --label) > "$tmp/changes.label" || bad "image-changes.sh --label failed"
if [[ "$(cat "$tmp/changes.label")" =~ ^[A-Za-z0-9+/=]+$ ]]; then ok "label value: one base64 line"; else bad "label value is not one base64 line"; fi
has() { grep -qF -- "$2" <<<"$1"; }
if has "$changes_md" "- Export als CSV im Projektmenü" && has "$changes_md" "- Export merkt sich das letzte Format" \
   && has "$changes_md" "- Fix the date parser for leap years" && has "$changes_md" "- Running image change" \
   && ! has "$changes_md" "Show the export button"; then ok "list: one bullet per Neu: line, else the subject"
else bad "list: bullets missing or wrong: $changes_md"; fi
if ! has "$changes_md" "Cover the export" && ! has "$changes_md" "Pin the runner" && ! has "$changes_md" "Doku: Stand" \
   && ! has "$changes_md" "Merge branch"; then ok "list: no merge, test, CI or [skip ci] commits"
else bad "list: skipped commits shown: $changes_md"; fi
if has "$changes_md" "${new_rev}" && has "$changes_md" "${old_rev}"; then ok "list: every commit is named (also the skipped merge)"
else bad "list: commit of the merge missing: $changes_md"; fi

# Fake registry: tag -> manifest -> config blob with the labels.
publish() { # publish TAG HEX REVISION [LABEL_VALUE_FILE] (the value as image-changes.sh --label writes it, like the CI)
  local labels="\"org.opencontainers.image.revision\":\"$3\""
  if [ -n "${4:-}" ]; then labels="$labels,\"org.todolino.changes\":\"$(cat "$4")\""; fi
  printf '{"schemaVersion":2,"mediaType":"application/vnd.oci.image.manifest.v1+json","config":{"mediaType":"application/vnd.oci.image.config.v1+json","digest":"sha256:%s","size":1},"layers":[]}' "$2" > "$tmp/reg/manifest-$1"
  printf '{"architecture":"amd64","config":{"Labels":{%s}},"rootfs":{"type":"layers","diff_ids":[]}}' "$labels" > "$tmp/reg/blob-$2"
}
hexa=$(printf 'a%.0s' $(seq 64)); hexb=$(printf 'b%.0s' $(seq 64))
publish "sha-${old_rev:0:7}" "$hexa" "$old_rev"
publish "sha-${new_rev:0:7}" "$hexb" "$new_rev" "$tmp/changes.label"

# update NAME ARGS... -> rc in $urc, output in $tmp/out (stdin: "n", so a prompt is answered with no)
update() {
  printf '%s\n' "TODO_IMAGE_TAG=sha-${old_rev:0:7}" "RP_ORIGIN=https://todo.example" > "$tmp/stack.env"; : > "$tmp/curl.log"
  urc=0; echo n | env -i PATH="$tmp/bin:$PATH" bash "$tmp/tree/deploy/swarm/update.sh" --env-file "$tmp/stack.env" "$@" >"$tmp/out" 2>&1 || urc=$?
}
line_of() { grep -nF -- "$1" "$tmp/out" | head -n 1 | cut -d: -f1; }
before() { local a b; a="$(line_of "$1")"; b="$(line_of "$2")"; [ -n "$a" ] && [ -n "$b" ] && [ "$a" -lt "$b" ]; }

update --tag "sha-${new_rev:0:7}" --dry-run
out="$(cat "$tmp/out")"
if [ "$urc" = 0 ] && has "$out" "Was ist neu" && has "$out" "- Export als CSV im Projektmenü" && has "$out" "- Export merkt sich das letzte Format" \
   && has "$out" "- Fix the date parser for leap years" && ! has "$out" "Running image change" && ! has "$out" "Ancient change" \
   && before "Was ist neu" "Dry run:"; then ok "dry run: new entries since the running revision, before the dry-run summary"
else bad "dry run (rc $urc): $out"; fi

update --tag "sha-${new_rev:0:7}"
if [ "$urc" != 0 ] && before "- Export als CSV im Projektmenü" "Continue with the update?" && has "$(cat "$tmp/out")" "Aborted."; then
  ok "interactive: the list comes before the confirmation"
else bad "interactive (rc $urc): $(cat "$tmp/out")"; fi

# The running image is an old build without the revision label: the commit comes from its sha- tag.
publish "sha-${old_rev:0:7}" "$hexa" ""
update --tag "sha-${new_rev:0:7}" --dry-run
out="$(cat "$tmp/out")"
if [ "$urc" = 0 ] && has "$out" "- Fix the date parser for leap years" && ! has "$out" "Running image change"; then ok "running revision from the sha- tag when the label is missing"
else bad "revision from tag (rc $urc): $out"; fi
publish "sha-${old_rev:0:7}" "$hexa" "$old_rev"

# The running revision is older than the list: say so and show the newest entries.
publish "sha-${new_rev:0:7}" "$hexb" "$new_rev" <(cd "$repo" && bash "$root/scripts/image-changes.sh" --max 2 --label)
update --tag "sha-${new_rev:0:7}" --dry-run
out="$(cat "$tmp/out")"
if [ "$urc" = 0 ] && has "$out" "nicht in der Liste" && has "$out" "- Fix the date parser for leap years"; then ok "running revision older than the list: hint and newest entries"
else bad "older than the list (rc $urc): $out"; fi

# New image without a list: hint, the update goes on.
publish "sha-${new_rev:0:7}" "$hexb" "$new_rev"
update --tag "sha-${new_rev:0:7}" --dry-run
if [ "$urc" = 0 ] && has "$(cat "$tmp/out")" "keine Änderungsliste im Image" && has "$(cat "$tmp/out")" "Dry run:"; then ok "no list: hint, dry run goes on"
else bad "no list, dry run (rc $urc): $(cat "$tmp/out")"; fi
update --tag "sha-${new_rev:0:7}" --yes
if [ "$urc" = 0 ] && has "$(cat "$tmp/out")" "keine Änderungsliste im Image" && grep -q "health/ready" "$tmp/curl.log"; then ok "no list: hint, update runs to the end"
else bad "no list, update (rc $urc): $(cat "$tmp/out")"; fi

# Registry not reachable for the labels: hint, the update goes on.
rm -f "$tmp/reg/manifest-sha-${new_rev:0:7}"
update --tag "sha-${new_rev:0:7}" --dry-run
if [ "$urc" = 0 ] && has "$(cat "$tmp/out")" "keine Änderungsliste im Image" && has "$(cat "$tmp/out")" "Dry run:"; then ok "new image not readable: hint, dry run goes on"
else bad "new image not readable (rc $urc): $(cat "$tmp/out")"; fi
exit $fail

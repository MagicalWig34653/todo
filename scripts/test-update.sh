#!/usr/bin/env bash
# Tests deploy/swarm/update.sh offline: no network, no Swarm. curl and docker are stubs (curl serves a fake ghcr.io registry
# from files), swarm-deploy.sh is replaced in a temp copy of the tree.
#  1. Readiness-check URL: the env file wins over PUBLIC_BASE_URL from the caller's shell.
#  2. Change list: scripts/image-changes.sh writes the list (the CI puts it base64-encoded into the image label
#     org.todolino.changes); update.sh shows the entries between the running and the new revision before the confirmation,
#     also with --dry-run, and goes on with a hint when the new image has no list.
#  3. Deployment lock (card 2A623F30): the docker stub keeps Swarm configs, the live image, migrate tasks and the rollout
#     state as files in $tmp/state. update.sh checks the lock before the confirmation, takes it before it writes the tag,
#     hands it to swarm-deploy.sh, restores the env file when swarm-deploy.sh fails, checks again after the wait, and
#     offers a guided release only for an orphaned lock. The real scripts/swarm-deploy.sh is run for the hand-over.
set -u
root="$(cd "$(dirname "$0")/.." && pwd)"
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
fail=0
ok() { echo "ok   $1"; }
bad() { echo "FAIL $1"; fail=1; }
mkdir -p "$tmp/tree/deploy" "$tmp/tree/scripts" "$tmp/bin" "$tmp/reg"
cp -R "$root/deploy/swarm" "$tmp/tree/deploy/swarm"
S="$tmp/state"; mkdir -p "$S"
cp "$root/scripts/swarm-deploy.sh" "$tmp/tree/scripts/real-swarm-deploy.sh"
# swarm-deploy.sh stub: notes the hand-over (token, tag in the env file, lock), releases the lock like the real script,
# exits with $S/deploy_rc (default 0).
cat > "$tmp/tree/scripts/swarm-deploy.sh" <<SEOF
#!/usr/bin/env bash
{ echo "token=\${TODO_DEPLOY_LOCK_TOKEN:-}"; echo "envtag=\$(sed -n 's/^TODO_IMAGE_TAG=//p' "$tmp/stack.env")"
  echo "lock=\$(cat "$S/config-\${STACK}_deployment-lock" 2>/dev/null)"; } >> "$S/deploy.log"
rm -f "$S/config-\${STACK}_deployment-lock"
exit "\$(cat "$S/deploy_rc" 2>/dev/null || echo 0)"
SEOF
chmod +x "$tmp/tree/scripts/swarm-deploy.sh"
# curl stub: readiness checks go to curl.log, registry requests to reg.log and are answered from $tmp/reg
# (manifest-<tag>, blob-<hex>); unknown manifests fail like curl -f on a 404.
cat > "$tmp/bin/curl" <<CEOF
#!/usr/bin/env bash
url=""; for a in "\$@"; do case "\$a" in http*) url="\$a" ;; esac; done
case "\$url" in
  */health/*) echo "curl \$*" >> "$tmp/curl.log"; echo ok ;;
  *ghcr.io/token*) echo "\$url" >> "$tmp/reg.log"; echo '{"token":"t"}' ;;
  */manifests/*) echo "\$url" >> "$tmp/reg.log"; f="$tmp/reg/manifest-\${url##*/}"; [ -f "\$f" ] || exit 22
    case " \$* " in *" -fsSI "*) echo "docker-content-digest: sha256:\$(cksum < "\$f" | cut -d' ' -f1)" ;; *) cat "\$f" ;; esac ;;
  */blobs/sha256:*) echo "\$url" >> "$tmp/reg.log"; f="$tmp/reg/blob-\${url##*sha256:}"; [ -f "\$f" ] || exit 22; cat "\$f" ;;
  *) echo "\$url" >> "$tmp/reg.log"; exit 22 ;;
esac
CEOF
# docker stub with state in $S: configs as files config-<name> holding the line "id|created|tool|host|user|pid|tag|token"
# (the fields lock.sh reads with config inspect), live_image, update_state (default completed: the rollout waits return
# at once), migrate_ids/migrate_states for the migrate tasks, scale_fail. Every call goes to docker.log.
cat > "$tmp/bin/docker" <<DEOF
#!/usr/bin/env bash
S="$S"; mkdir -p "\$S"; echo "docker \$*" >> "\$S/docker.log"
find_cfg() { if [ -f "\$S/config-\$1" ]; then echo "\$S/config-\$1"; else grep -l "^\$1|" "\$S"/config-* 2>/dev/null | head -n 1; fi; }
case "\$1 \$2" in
  "config create")
    shift 2; tool=; host=; user=; pid=; tag=; token=
    while [ "\$1" = --label ]; do
      case "\$2" in todo.lock.tool=*) tool=\${2#*=} ;; todo.lock.host=*) host=\${2#*=} ;; todo.lock.user=*) user=\${2#*=} ;;
        todo.lock.pid=*) pid=\${2#*=} ;; todo.lock.tag=*) tag=\${2#*=} ;; todo.lock.token=*) token=\${2#*=} ;; esac; shift 2
    done
    cat >/dev/null
    if [ -f "\$S/config-\$1" ]; then echo "Error response from daemon: rpc error: code = AlreadyExists desc = config \$1 already exists" >&2; exit 1; fi
    echo "id\$RANDOM|\$(date +%s)|\$tool|\$host|\$user|\$pid|\$tag|\$token" > "\$S/config-\$1"; exit 0 ;;
  "config inspect") f=\$(find_cfg "\${!#}"); [ -n "\$f" ] || { echo "Error: no such config" >&2; exit 1; }; cat "\$f"; exit 0 ;;
  "config rm") f=\$(find_cfg "\$3"); [ -n "\$f" ] || { echo "Error: no such config: \$3" >&2; exit 1; }; rm -f "\$f"; exit 0 ;;
esac
case "\$*" in
  *"ContainerSpec.Image"*) [ -f "\$S/live_image" ] || exit 1; cat "\$S/live_image" ;;
  *"UpdateStatus.State"*) cat "\$S/update_state" 2>/dev/null || echo completed ;;
  "service ls"*) echo "todo_backend 2/2" ;;
  *"Spec.Mode.Replicated.Replicas"*) echo 0 ;;
  "service ps --no-trunc --format {{.ID}} todo_migrate") cat "\$S/migrate_ids" 2>/dev/null ;;
  "inspect --format {{.CreatedAt.Unix}} {{.Status.State}} {{.ID}}"*) cat "\$S/migrate_states" 2>/dev/null ;;
  "service scale"*) [ ! -f "\$S/scale_fail" ] || exit 1 ;;
esac
exit 0
DEOF
chmod +x "$tmp/bin/curl" "$tmp/bin/docker"

# ---------- 1. readiness-check URL ----------
# run NAME EXPECTED_URL ("" = no readiness check) SHELL_VAR ENV_FILE_LINE...
run() {
  local name="$1" want="$2" shellvar="$3"; shift 3
  printf '%s\n' "TODO_IMAGE_TAG=sha-old" "$@" > "$tmp/stack.env"; : > "$tmp/curl.log"; rm -rf "$S"; mkdir -p "$S"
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
  printf '%s\n' "TODO_IMAGE_TAG=sha-${old_rev:0:7}" "RP_ORIGIN=https://todo.example" > "$tmp/stack.env"; : > "$tmp/curl.log"; rm -rf "$S"; mkdir -p "$S"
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
# ---------- 3. deployment lock ----------
lreset() { rm -rf "$S"; mkdir -p "$S"; printf '%s\n' "TODO_IMAGE_TAG=${1:-sha-old}" "RP_ORIGIN=https://todo.example" > "$tmp/stack.env"; rm -f "$tmp/stack.env.bak"; }
# lockfix AGE_SECONDS [TOOL HOST USER PID TAG]: a lock somebody else holds (without TOOL: an old lock without labels)
lockfix() { echo "idother|$(( $(date +%s) - $1 ))|${2:-}|${3:-}|${4:-}|${5:-}|${6:-}|${2:+tok-other}" > "$S/config-todo_deployment-lock"; }
mig() { echo m1 > "$S/migrate_ids"; echo "$(date +%s) $1 m1" > "$S/migrate_states"; }
envtag() { sed -n 's/^TODO_IMAGE_TAG=//p' "$tmp/stack.env"; }
haslock() { [ -f "$S/config-todo_deployment-lock" ]; }
ucall() { env -i PATH="$tmp/bin:$PATH" UPDATE_RECHECK_AFTER="${RECHECK:-600}" bash "$tmp/tree/deploy/swarm/update.sh" --env-file "$tmp/stack.env" "$@"; }
# lu INPUT ARGS...: update.sh with INPUT (printf %b) on stdin
lu() { local input="$1"; shift; lrc=0; printf '%b' "$input" | ucall "$@" >"$tmp/out" 2>&1 || lrc=$?; lout="$(cat "$tmp/out")"; }
# lw ACTION ARGS...: like waiting at the confirmation while ACTION happens elsewhere, then "y"
lw() {
  local action="$1"; shift; lrc=0; : > "$tmp/out"
  { for _ in $(seq 100); do grep -q "Continue with the update?" "$tmp/out" && break; sleep 0.1; done; eval "$action"; echo y; } \
    | ucall "$@" >>"$tmp/out" 2>&1 || lrc=$?
  lout="$(cat "$tmp/out")"
}
check() { if eval "$2"; then ok "$1"; else bad "$1 (rc $lrc): $lout"; fi; }
untouched='[ "$(envtag)" = sha-old ] && [ ! -f "$S/deploy.log" ]'

# 2. Check before the confirmation, German message: who, since when, what to do.
lreset; lockfix 300 update.sh build-2 lino 4242 sha-x; mig complete
lu 'y\n' --tag sha-new
check "lock held elsewhere: stops before the confirmation, names holder and time" \
  '[ $lrc != 0 ] && has "$lout" "Deploy-Sperre todo_deployment-lock besteht bereits" && has "$lout" "Gesetzt von: update.sh auf build-2 durch lino (PID 4242, Tag sha-x)" \
   && has "$lout" "Seit:" && has "$lout" "(vor 5 min)" && has "$lout" "Was tun: warten" && ! has "$lout" "Continue with the update?" && ! has "$lout" "freigeben" && haslock && eval "$untouched"'

# 5. Orphaned lock (old, no labels, no migration, no rollout): guided release, then the update runs.
lreset; lockfix 7200; mig complete
lu 'freigeben\ny\n' --tag sha-new
check "orphaned old lock: release offered, typed freigeben, removed by id, update runs" \
  '[ $lrc = 0 ] && has "$lout" "unbekannt (Sperre ohne Angaben" && has "$lout" "verwaist" && grep -qx "docker config rm idother" "$S/docker.log" \
   && [ "$(envtag)" = sha-new ] && ! haslock'
lreset; lockfix 7200; mig complete
lu 'n\n' --tag sha-new
check "orphaned lock: any other answer keeps the lock and changes nothing" \
  '[ $lrc != 0 ] && has "$lout" "freigeben" && haslock && ! grep -q "config rm" "$S/docker.log" && eval "$untouched"'
lreset; lockfix 7200; mig complete
lu '' --tag sha-new --yes
check "orphaned lock with --yes: no release, prints the command" \
  '[ $lrc != 0 ] && has "$lout" "docker config rm idother" && haslock && ! grep -q "config rm" "$S/docker.log" && eval "$untouched"'
lreset; lockfix 7200; mig running
lu 'freigeben\ny\n' --tag sha-new
check "old lock but the migration runs: busy, no release offered" \
  '[ $lrc != 0 ] && has "$lout" "Die Migration läuft (Task m1, Zustand running)" && ! has "$lout" "freigeben?" && haslock && eval "$untouched"'
lreset; lockfix 7200; mig failed
lu 'freigeben\ny\n' --tag sha-new
check "old lock after a failed migration: check the schema first, no release offered" \
  '[ $lrc != 0 ] && has "$lout" "Migration prüfen" && has "$lout" "docker config rm idother" && ! has "$lout" "freigeben?" && haslock && eval "$untouched"'
lreset; lockfix 7200; mig complete; echo updating > "$S/update_state"
lu 'freigeben\ny\n' --tag sha-new
check "old lock while the backend rolls: busy" \
  '[ $lrc != 0 ] && has "$lout" "Rolling Update von todo_backend läuft" && haslock && eval "$untouched"'
sleep 30 & alive=$!
lreset; lockfix 7200 update.sh "$(hostname)" lino "$alive" sha-x; mig complete
lu 'freigeben\ny\n' --tag sha-new
check "lock of a running process on this host: busy even when old" \
  '[ $lrc != 0 ] && has "$lout" "Der Prozess $alive (update.sh) läuft auf diesem Rechner noch" && haslock && eval "$untouched"'
kill "$alive" 2>/dev/null; wait "$alive" 2>/dev/null
lreset; lockfix 60 update.sh "$(hostname)" lino "$alive" sha-x; mig complete
lu 'n\n' --tag sha-new
check "lock of an ended process on this host: orphaned at once" \
  '[ $lrc != 0 ] && has "$lout" "Der Prozess $alive (update.sh) auf diesem Rechner ist beendet" && has "$lout" "freigeben" && haslock'

# 3. Tag only with the lock held; the lock goes to swarm-deploy.sh; on failure the env file is restored.
lreset
lu 'y\n' --tag sha-new
token="$(sed -n 's/^token=//p' "$S/deploy.log" 2>/dev/null)"
check "update takes the lock with holder labels and hands it to swarm-deploy.sh" \
  '[ $lrc = 0 ] && [ -n "$token" ] && grep -q "^lock=id[0-9]*|[0-9]*|update.sh|$(hostname)|.*|sha-new|${token}\$" "$S/deploy.log" \
   && grep -qx "envtag=sha-new" "$S/deploy.log" && [ "$(envtag)" = sha-new ] && ! haslock'
lreset; echo 1 > "$S/deploy_rc"
lu 'y\n' --tag sha-new
check "swarm-deploy.sh fails: env file restored from the backup" \
  '[ $lrc != 0 ] && grep -qx "envtag=sha-new" "$S/deploy.log" && [ "$(envtag)" = sha-old ] && has "$lout" "zurückgespielt" && cmp -s "$tmp/stack.env" "$tmp/stack.env.bak"'

# 4. Checked again after the wait at the confirmation.
lreset
lw 'lockfix 1 update.sh build-2 lino 4242 sha-x' --tag sha-new
check "lock taken by another deploy during the wait: stop, tag not written" \
  '[ $lrc != 0 ] && has "$lout" "Gesetzt von: update.sh auf build-2" && haslock && eval "$untouched"'
lreset
lw 'echo ghcr.io/magicalwig34653/todo-backend:sha-new@sha256:abc > "$S/live_image"' --tag sha-new
check "target tag went live during the wait: report, nothing changed" \
  '[ $lrc = 0 ] && has "$lout" "läuft inzwischen bereits mit sha-new" && ! haslock && eval "$untouched"'
lreset
lw 'sed -i.x s/sha-old/sha-mid/ "$tmp/stack.env"' --tag sha-new
check "env file changed during the wait: stop" \
  '[ $lrc != 0 ] && has "$lout" "während der Bestätigung geändert" && [ "$(envtag)" = sha-mid ] && ! haslock && [ ! -f "$S/deploy.log" ]'
rev1=$(printf '1%.0s' $(seq 40)); rev2=$(printf '2%.0s' $(seq 40))
hexc=$(printf 'c%.0s' $(seq 64)); hexd=$(printf 'd%.0s' $(seq 64))
publish sha-1111111 "$hexc" "$rev1"; publish sha-2222222 "$hexd" "$rev2"; cp "$tmp/reg/manifest-sha-1111111" "$tmp/reg/manifest-edge"
lreset
RECHECK=0 lw 'cp "$tmp/reg/manifest-sha-2222222" "$tmp/reg/manifest-edge"'
check "newer tag appeared during a long wait: stop and name it" \
  '[ $lrc != 0 ] && has "$lout" "sha-1111111" && has "$lout" "neuerer Tag: sha-2222222" && ! haslock && eval "$untouched"'
lreset; cp "$tmp/reg/manifest-sha-1111111" "$tmp/reg/manifest-edge"
RECHECK=0 lw ':'
check "long wait, still the newest tag: update runs" '[ $lrc = 0 ] && [ "$(envtag)" = sha-1111111 ]'

# Live state before the confirmation.
lreset; echo "ghcr.io/magicalwig34653/todo-backend:sha-new" > "$S/live_image"
lu 'y\n' --tag sha-new
check "target tag already live: report before the confirmation" \
  '[ $lrc = 0 ] && has "$lout" "läuft bereits mit sha-new" && ! has "$lout" "Continue with the update?" && eval "$untouched"'
lreset sha-new; echo "ghcr.io/magicalwig34653/todo-backend:sha-old@sha256:abc" > "$S/live_image"
lu 'y\n' --tag sha-new
check "env file already names the tag but the backend runs another one (aborted update): deploy anyway" \
  '[ $lrc = 0 ] && ! has "$lout" "Already on the newest tag" && has "$lout" "läuft aber mit sha-old" && [ -f "$S/deploy.log" ]'

# The real swarm-deploy.sh: takes over the lock of update.sh, or takes its own; stops with the message when it is held.
sd() { lrc=0; env -i PATH="$tmp/bin:$PATH" STACK=todo TODO_IMAGE_TAG=sha-new "$@" bash "$tmp/tree/scripts/real-swarm-deploy.sh" >"$tmp/out" 2>&1 || lrc=$?; lout="$(cat "$tmp/out")"; }
lreset; touch "$S/scale_fail"; echo "idmine|$(date +%s)|update.sh|h|u|1|sha-new|tok-mine" > "$S/config-todo_deployment-lock"
sd TODO_DEPLOY_LOCK_TOKEN=tok-mine
check "swarm-deploy.sh takes over the lock of update.sh and releases it" \
  '[ $lrc != 0 ] && ! grep -q "config create" "$S/docker.log" && grep -q "service scale" "$S/docker.log" && ! haslock'
lreset; touch "$S/scale_fail"; echo "idmine|$(date +%s)|update.sh|h|u|1|sha-new|tok-other" > "$S/config-todo_deployment-lock"
sd TODO_DEPLOY_LOCK_TOKEN=tok-mine
check "swarm-deploy.sh with a foreign token: stop, lock kept" \
  '[ $lrc != 0 ] && has "$lout" "gehört nicht diesem Lauf" && ! grep -q "service scale" "$S/docker.log" && haslock'
lreset; touch "$S/scale_fail"
sd
check "swarm-deploy.sh alone: takes its own lock with labels and releases it" \
  '[ $lrc != 0 ] && grep -q "config create --label todo.lock.tool=swarm-deploy.sh" "$S/docker.log" && ! haslock'
lreset; lockfix 300 update.sh build-2 lino 4242 sha-x; mig complete
sd
check "swarm-deploy.sh when the lock is held: German message, lock kept, nothing deployed" \
  '[ $lrc != 0 ] && has "$lout" "Deploy-Sperre todo_deployment-lock besteht bereits" && has "$lout" "update.sh auf build-2" && haslock && ! grep -q "service scale" "$S/docker.log"'

# ---------- 4. colours, one confirmation, terminal UI (card A7695A4A) ----------
# History on top of the earlier one: a new feature, a Breaking change and a migration step (commit-message lines
# "Neu:", "Breaking:", "Migration:"). The running image is built from old_rev, the new one from the last commit.
ncommit() { # ncommit DAY FILE SUBJECT BODY
  mkdir -p "$repo/$(dirname "$2")"; echo "$1" >> "$repo/$2"; g add -A
  GIT_AUTHOR_DATE="2026-12-${1}T10:00:00Z" GIT_COMMITTER_DATE="2026-12-${1}T10:00:00Z" g commit -q -m "$3" -m "$4"
}
ncommit 20 Sources/f.swift "Add import" "Neu: Import aus CSV"
ncommit 21 Sources/g.swift "Drop old export route" "Breaking: Die Route /v1/export entfällt, bitte /v2/export nutzen"
ncommit 22 Sources/h.swift "Schema change" "Migration: Nach dem Update einmal App cleanup-expired ausführen"
rev_ui="$(git -C "$repo" rev-parse HEAD)"; tag_ui="sha-${rev_ui:0:7}"
publish "sha-${old_rev:0:7}" "$hexa" "$old_rev"
hexu=$(printf 'e%.0s' $(seq 64))
publish "$tag_ui" "$hexu" "$rev_ui" <(cd "$repo" && bash "$root/scripts/image-changes.sh" --label)
changes_ui="$(cd "$repo" && bash "$root/scripts/image-changes.sh")"
if has "$changes_ui" "- Breaking: Die Route /v1/export entfällt" && has "$changes_ui" "- Migration: Nach dem Update" && has "$changes_ui" "- Import aus CSV"; then
  ok "list: Breaking:/Migration:/Neu: lines become bullets with their marker"
else bad "list: markers lost: $changes_ui"; fi

ESC=$'\033'
RED_BOLD="${ESC}[1;31m"; YELLOW="${ESC}[33m"; GREEN="${ESC}[32m"; RED="${ESC}[31m"
# uenv ENV... -- ARGS...: update.sh with a clean environment plus ENV, stdin from $uin (default: nothing)
uenv() {
  local -a e=(); while [ $# -gt 0 ] && [ "$1" != -- ]; do e+=("$1"); shift; done; shift
  printf '%s\n' "TODO_IMAGE_TAG=sha-${old_rev:0:7}" "RP_ORIGIN=https://todo.example" > "$tmp/stack.env"; : > "$tmp/curl.log"; rm -rf "$S"; mkdir -p "$S"
  urc=0; printf '%b' "${uin:-}" | env -i PATH="$tmp/bin:$PATH" "${e[@]}" bash "$tmp/tree/deploy/swarm/update.sh" --env-file "$tmp/stack.env" "$@" >"$tmp/out" 2>&1 || urc=$?
  uout="$(cat "$tmp/out")"
}
plain_out() { sed "s/${ESC}\[[0-9;]*m//g" "$tmp/out"; }
pline() { plain_out | grep -nF -- "$1" | head -n 1 | cut -d: -f1; }
porder() { local a b c; a="$(pline "$1")"; b="$(pline "$2")"; c="$(pline "$3")"; [ -n "$a" ] && [ -n "$b" ] && [ -n "$c" ] && [ "$a" -lt "$b" ] && [ "$b" -lt "$c" ]; }

# Colours: Breaking red and bold on top, migrations yellow, new things green.
uin=''; uenv UI_COLOR=always -- --tag "$tag_ui" --dry-run
if [ "$urc" = 0 ] && grep -qF "${RED_BOLD}  - Breaking: Die Route" "$tmp/out" && grep -qF "${YELLOW}  - Migration: Nach dem Update" "$tmp/out" \
   && grep -qF "${GREEN}  - Import aus CSV" "$tmp/out" && porder "- Breaking: Die Route" "- Migration: Nach dem Update" "- Import aus CSV"; then
  ok "colours: Breaking red/bold first, migration yellow, new green"
else bad "colours (rc $urc): $(cat -v "$tmp/out" | tr -d "\n" | cut -c1-900)"; fi
# Plain text: NO_COLOR wins over a forced colour; without a terminal nothing is coloured either; the order stays.
uenv UI_COLOR=always NO_COLOR=1 -- --tag "$tag_ui" --dry-run
if [ "$urc" = 0 ] && ! grep -q "$ESC" "$tmp/out" && porder "- Breaking: Die Route" "- Migration: Nach dem Update" "- Import aus CSV"; then ok "NO_COLOR: plain text, no escape codes, Breaking still first"
else bad "NO_COLOR (rc $urc): $(cat -v "$tmp/out")"; fi
uenv -- --tag "$tag_ui" --dry-run
if [ "$urc" = 0 ] && ! grep -q "$ESC" "$tmp/out" && has "$uout" "- Breaking: Die Route" && has "$uout" "Dry run:"; then ok "no terminal: plain text, no escape codes"
else bad "no terminal (rc $urc): $(cat -v "$tmp/out")"; fi
# A real pseudo-terminal: colours by default, none with NO_COLOR (python3 pty; skipped without python3).
ptyrun() { # ptyrun ENV... -> output in $tmp/pty.out
  python3 -I - "$@" <<'PYEOF' > "$tmp/pty.out" 2>/dev/null
import os, pty, sys
env = {"PATH": os.environ["PATH"], "TERM": "xterm"}
env.update(a.split("=", 1) for a in sys.argv[1:] if "=" in a)
script = os.environ["UPD"]
out = b""
def read(fd):
    global out
    d = os.read(fd, 4096)
    out += d
    return d
pid, fd = pty.fork()
if pid == 0:
    os.execvpe("bash", ["bash", script, "--env-file", os.environ["ENVF"], "--tag", os.environ["TG"], "--dry-run"], env)
while True:
    try:
        if not read(fd): break
    except OSError: break
os.waitpid(pid, 0)
sys.stdout.buffer.write(out)
PYEOF
}
if command -v python3 >/dev/null 2>&1; then
  printf '%s\n' "TODO_IMAGE_TAG=sha-${old_rev:0:7}" "RP_ORIGIN=https://todo.example" > "$tmp/stack.env"
  export UPD="$tmp/tree/deploy/swarm/update.sh" ENVF="$tmp/stack.env" TG="$tag_ui"
  ptyrun "PATH=$tmp/bin:$PATH"
  if grep -q "${ESC}\[1;31m" "$tmp/pty.out"; then ok "real terminal: colours on by default"; else bad "real terminal without colours: $(cat -v "$tmp/pty.out" | head -n 20)"; fi
  ptyrun "PATH=$tmp/bin:$PATH" NO_COLOR=1
  if [ -s "$tmp/pty.out" ] && ! grep -q "$ESC" "$tmp/pty.out"; then ok "real terminal with NO_COLOR: no escape codes"; else bad "real terminal NO_COLOR: $(cat -v "$tmp/pty.out" | head -n 20)"; fi
  unset UPD ENVF TG
else echo "skip real terminal tests (no python3)"; fi
# Errors red (stderr); the step line shows a progress bar in colour mode only.
uenv UI_COLOR=always -- --tag "bad tag" --env-file "$tmp/missing.env"
if [ "$urc" != 0 ] && grep -qF "${RED}" "$tmp/out" && has "$(plain_out)" "env file not found"; then ok "errors red"; else bad "errors (rc $urc): $(cat -v "$tmp/out")"; fi
uin='n\n'; uenv UI_COLOR=always -- --tag "$tag_ui"
if has "$(plain_out)" "== Step 2/6" && has "$(plain_out)" "[##"; then ok "progress bar in the step line (colour mode)"; else bad "progress bar: $(plain_out)"; fi
uenv -- --tag "$tag_ui"
if has "$uout" "== Step 2/6" && ! has "$uout" "[##"; then ok "plain mode: step line unchanged"; else bad "plain step line: $uout"; fi

# Exactly one confirmation, with and without Breaking; --yes asks nothing.
count_prompts() { grep -c "Continue with the update?" "$tmp/out"; }
uin='y\n'; uenv -- --tag "$tag_ui"
if [ "$urc" = 0 ] && [ "$(count_prompts)" = 1 ] && has "$uout" "- Breaking: Die Route" && [ -f "$S/deploy.log" ]; then ok "with Breaking: exactly one confirmation, update runs"
else bad "one confirmation with Breaking (rc $urc, prompts $(count_prompts)): $uout"; fi
publish "sha-${new_rev:0:7}" "$hexb" "$new_rev" "$tmp/changes.label"
uin='y\n'; uenv -- --tag "sha-${new_rev:0:7}"
if [ "$urc" = 0 ] && [ "$(count_prompts)" = 1 ] && ! has "$uout" "Breaking:" && [ -f "$S/deploy.log" ]; then ok "without Breaking: exactly one confirmation"
else bad "one confirmation without Breaking (rc $urc, prompts $(count_prompts)): $uout"; fi
uin=''; uenv -- --tag "$tag_ui" --yes
if [ "$urc" = 0 ] && [ "$(count_prompts)" = 0 ] && has "$uout" "Confirmation skipped (--yes)" && [ -f "$S/deploy.log" ]; then ok "--yes with Breaking: no prompt"
else bad "--yes with Breaking (rc $urc): $uout"; fi

# Terminal UI (whiptail stub; UI_FORCE_TTY is the test hook for "stdin and stdout are a terminal"). The stub logs its
# arguments to $S/whip.log; --menu answers with $S/whip_menu (default "newest"), --yesno with the exit code in $S/whip_yesno.
cat > "$tmp/bin/whiptail" <<WEOF
#!/usr/bin/env bash
mkdir -p "$S"; printf '%s\n' "ARGS: \$*" >> "$S/whip.log"
case " \$* " in
  *" --menu "*) cat "$S/whip_menu" >&2 2>/dev/null || echo Neuester >&2; exit 0 ;;
  *" --inputbox "*) cat "$S/whip_input" >&2; exit 0 ;;
  *" --yesno "*) exit "\$(cat "$S/whip_yesno" 2>/dev/null || echo 0)" ;;
esac
exit 0
WEOF
chmod +x "$tmp/bin/whiptail"
tui() { uenv UI_FORCE_TTY=1 UI_DIALOG="$tmp/bin/whiptail" "$@"; }
uin=''; mkdir -p "$S"; tui -- --tag "$tag_ui"
yesnos="$(grep -c -- '--yesno' "$S/whip.log" 2>/dev/null || true)"
if [ "$urc" = 0 ] && [ "$yesnos" = 1 ] && grep -q -- '--scrolltext' "$S/whip.log" && grep -q 'Breaking: Die Route' "$S/whip.log" \
   && [ "$(count_prompts)" = 0 ] && [ -f "$S/deploy.log" ]; then ok "terminal UI: scrollable what's-new list is the one confirmation"
else bad "terminal UI (rc $urc, yesnos $yesnos): $(cat "$S/whip.log" 2>/dev/null) $uout"; fi
# Dialog (no colours): Breaking and Migration/Handgriff are set apart with their own banner, Neues comes last.
wl="$(cat "$S/whip.log" 2>/dev/null)"
if has "$wl" "ACHTUNG: BREAKING CHANGES" && has "$wl" "VON HAND NÖTIG" && has "$wl" "Migration: Nach dem Update" \
   && [ "$(grep -o 'ACHTUNG: BREAKING CHANGES\|VON HAND NÖTIG\|NEU:' "$S/whip.log" | tr '\n' ' ')" = "ACHTUNG: BREAKING CHANGES VON HAND NÖTIG NEU: " ]; then
  ok "terminal UI: Breaking and Migration have their own banners, in that order, before the news"
else bad "dialog banners missing or in the wrong order: $wl"; fi
# (uenv clears the state directory, so the answers for the next runs are written by a wrapper)
tuians() { # tuians MENU YESNO INPUT ARGS...
  local m="$1" y="$2" i="$3"; shift 3
  printf '%s\n' "TODO_IMAGE_TAG=sha-${old_rev:0:7}" "RP_ORIGIN=https://todo.example" > "$tmp/stack.env"; : > "$tmp/curl.log"; rm -rf "$S"; mkdir -p "$S"
  printf '%s\n' "$m" > "$S/whip_menu"; printf '%s\n' "$y" > "$S/whip_yesno"; printf '%s\n' "$i" > "$S/whip_input"
  urc=0; env -i PATH="$tmp/bin:$PATH" UI_FORCE_TTY=1 UI_DIALOG="$tmp/bin/whiptail" bash "$tmp/tree/deploy/swarm/update.sh" --env-file "$tmp/stack.env" "$@" >"$tmp/out" 2>&1 </dev/null || urc=$?
  uout="$(cat "$tmp/out")"
}
cp "$tmp/reg/manifest-$tag_ui" "$tmp/reg/manifest-edge"
hexe=$(printf '1%.0s' $(seq 64)); publish sha-1111111 "$hexe" "$rev1"; cp "$tmp/reg/manifest-sha-1111111" "$tmp/reg/manifest-edge.other"
tuians Neuester 0 ""
if [ "$urc" = 0 ] && grep -q -- '--menu' "$S/whip.log" && grep -q "$tag_ui" "$S/whip.log" && [ -f "$S/deploy.log" ]; then ok "terminal UI: version menu offers the newest tag"
else bad "version menu (rc $urc): $(cat "$S/whip.log" 2>/dev/null) $uout"; fi
cp "$tmp/reg/manifest-edge.other" "$tmp/reg/manifest-edge"
tuians Anderer 0 "$tag_ui"
cp "$tmp/reg/manifest-$tag_ui" "$tmp/reg/manifest-edge"
if [ "$urc" = 0 ] && grep -q -- '--inputbox' "$S/whip.log" && [ "$(sed -n 's/^TODO_IMAGE_TAG=//p' "$tmp/stack.env")" = "$tag_ui" ]; then ok "terminal UI: another tag can be typed"
else bad "version menu, other tag (rc $urc): log=[$(cut -c1-60 "$S/whip.log")] env=[$(sed -n "s/^TODO_IMAGE_TAG=//p" "$tmp/stack.env")] want=$tag_ui"; fi
tuians Neuester 1 ""
if [ "$urc" != 0 ] && has "$uout" "Aborted." && [ ! -f "$S/deploy.log" ] && [ "$(sed -n 's/^TODO_IMAGE_TAG=//p' "$tmp/stack.env")" = "sha-${old_rev:0:7}" ]; then ok "terminal UI: No aborts, nothing changed"
else bad "terminal UI No (rc $urc): $uout"; fi
# Without whiptail/dialog (or with --plain) the plain prompt comes back, still exactly one.
uin='y\n'; uenv UI_FORCE_TTY=1 UI_DIALOG=none -- --tag "$tag_ui"
if [ "$urc" = 0 ] && [ "$(count_prompts)" = 1 ] && [ -f "$S/deploy.log" ]; then ok "fallback without whiptail: plain prompt, one confirmation"
else bad "fallback (rc $urc): $uout"; fi
rm -rf "$S"; mkdir -p "$S"
uin='y\n'; uenv UI_FORCE_TTY=1 UI_DIALOG="$tmp/bin/whiptail" -- --tag "$tag_ui" --plain
if [ "$urc" = 0 ] && [ "$(count_prompts)" = 1 ] && [ ! -f "$S/whip.log" ]; then ok "--plain: no dialog even with whiptail"
else bad "--plain (rc $urc): $uout"; fi

# Breaking detection follows Conventional Commits: "type!:" / "type(scope)!:" in the subject and a "BREAKING CHANGE:" (or
# "BREAKING-CHANGE:") footer become "- Breaking: ..." bullets, next to the own "Breaking:" marker.
cc="$tmp/ccrepo"; mkdir -p "$cc"; git -C "$cc" init -q; git -C "$cc" config user.email t@t; git -C "$cc" config user.name t
cc_commit() { mkdir -p "$cc/Sources"; echo "$1" >> "$cc/Sources/x.swift"; git -C "$cc" add -A; git -C "$cc" commit -q -m "$2" ${3:+-m "$3"}; }
cc_commit 1 "feat: normal feature"
cc_commit 2 "feat(api)!: drop the v1 login"
cc_commit 3 "fix: session store" "BREAKING CHANGE: old sessions become invalid after the update"
cc_commit 4 "refactor: rename" "Some text.

BREAKING-CHANGE: the cookie is now called sid"
cc_commit 5 "docs: mention breaking change in text only"
ccl="$(cd "$cc" && bash "$root/scripts/image-changes.sh")"
if has "$ccl" "- Breaking: drop the v1 login" && has "$ccl" "- Breaking: old sessions become invalid after the update" \
   && has "$ccl" "- Breaking: the cookie is now called sid" && has "$ccl" "normal feature" && ! has "$ccl" "- Breaking: normal feature"; then
  ok "list: Conventional Commits ! and BREAKING CHANGE footers become Breaking bullets"
else bad "list: Conventional Commits not recognised: $ccl"; fi
if grep -q 'BREAKING CHANGE' "$root/scripts/image-changes.sh" && sed -n '2,25p' "$root/scripts/image-changes.sh" | grep -qi 'conventional'; then ok "image-changes.sh documents the Breaking rule"
else bad "image-changes.sh does not document the Breaking rule"; fi

# lib-ui.sh is project-neutral and carries a 3-5 line adoption guide.
ui="$root/deploy/swarm/lib-ui.sh"
if [ -f "$ui" ] && ! grep -qiE 'todo|swarm|ghcr' "$ui"; then ok "lib-ui.sh: no project-specific names"; else bad "lib-ui.sh missing or project-specific"; fi
guide="$(sed -n '/^# Übernahme/,/^# Ende Übernahme/p' "$ui" 2>/dev/null | grep -c '^#   [0-9]\.')"
if [ "$guide" -ge 3 ] && [ "$guide" -le 5 ]; then ok "lib-ui.sh: adoption guide of $guide lines"; else bad "lib-ui.sh adoption guide has $guide numbered lines (want 3-5)"; fi
exit $fail

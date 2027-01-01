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
cp -R "$root/deploy/common" "$tmp/tree/deploy/common"
S="$tmp/state"; mkdir -p "$S"
cp "$root/scripts/swarm-deploy.sh" "$tmp/tree/scripts/real-swarm-deploy.sh"
# swarm-deploy.sh stub: notes the hand-over (token, tag in the env file, lock), releases the lock like the real script,
# exits with $S/deploy_rc (default 0).
cat > "$tmp/tree/scripts/swarm-deploy.sh" <<SEOF
#!/usr/bin/env bash
{ echo "token=\${TODO_DEPLOY_LOCK_TOKEN:-}"; echo "envtag=\$(sed -n 's/^TODO_IMAGE_TAG=//p' "$tmp/stack.env")"
  echo "lock=\$(cat "$S/config-\${STACK}_deployment-lock" 2>/dev/null)"; echo "skipmig=\${TODO_SKIP_MIGRATION:-}"; } >> "$S/deploy.log"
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
  *"ContainerSpec.Secrets"*) cat "\$S/migrate_secrets" 2>/dev/null ;;
  "service scale"*) [ ! -f "\$S/scale_fail" ] || exit 1 ;;
  "service update"*) [ ! -f "\$S/mig_new" ] || echo m2 >> "\$S/migrate_ids" ;;
  "inspect --format {{.Status.State}} m2") cat "\$S/mig_new" ;;
  "service logs"*) echo "ERROR 1045 (28000): Access denied for user 'todo'@'10.0.1.5' (using password: YES)" ;;
esac
exit 0
DEOF
chmod +x "$tmp/bin/curl" "$tmp/bin/docker"

# ---------- 1. readiness-check URL ----------
# run NAME EXPECTED_URL ("" = no readiness check) SHELL_VAR ENV_FILE_LINE...
run() {
  local name="$1" want="$2" shellvar="$3"; shift 3
  printf '%s\n' "DB_HOST=db" "DB_NAME=todo" "DB_USER=todo" "RP_ID=todo.example" "TODO_IMAGE_TAG=sha-old" "$@" > "$tmp/stack.env"; : > "$tmp/curl.log"; rm -rf "$S"; mkdir -p "$S"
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
  printf '%s\n' "DB_HOST=db" "DB_NAME=todo" "DB_USER=todo" "RP_ID=todo.example" "TODO_IMAGE_TAG=sha-${old_rev:0:7}" "RP_ORIGIN=https://todo.example" > "$tmp/stack.env"; : > "$tmp/curl.log"; rm -rf "$S"; mkdir -p "$S"
  urc=0; echo n | env -i PATH="$tmp/bin:$PATH" bash "$tmp/tree/deploy/swarm/update.sh" --env-file "$tmp/stack.env" "$@" >"$tmp/out" 2>&1 || urc=$?
}
line_of() { grep -nF -- "$1" "$tmp/out" | head -n 1 | cut -d: -f1; }
before() { local a b; a="$(line_of "$1")"; b="$(line_of "$2")"; [ -n "$a" ] && [ -n "$b" ] && [ "$a" -lt "$b" ]; }

update --tag "sha-${new_rev:0:7}" --dry-run
out="$(cat "$tmp/out")"
if [ "$urc" = 0 ] && has "$out" "Was ist neu" && has "$out" "- Export als CSV im Projektmenü" && has "$out" "- Export merkt sich das letzte Format" \
   && has "$out" "- Fix the date parser for leap years" && ! has "$out" "Running image change" && ! has "$out" "Ancient change" \
   && before "Was ist neu" "Trockenlauf:"; then ok "dry run: new entries since the running revision, before the dry-run summary"
else bad "dry run (rc $urc): $out"; fi

update --tag "sha-${new_rev:0:7}"
if [ "$urc" != 0 ] && before "- Export als CSV im Projektmenü" "Mit dem Update fortfahren?" && has "$(cat "$tmp/out")" "Abgebrochen."; then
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
if [ "$urc" = 0 ] && has "$(cat "$tmp/out")" "keine Änderungsliste im Image" && has "$(cat "$tmp/out")" "Trockenlauf:"; then ok "no list: hint, dry run goes on"
else bad "no list, dry run (rc $urc): $(cat "$tmp/out")"; fi
update --tag "sha-${new_rev:0:7}" --yes
if [ "$urc" = 0 ] && has "$(cat "$tmp/out")" "keine Änderungsliste im Image" && grep -q "health/ready" "$tmp/curl.log"; then ok "no list: hint, update runs to the end"
else bad "no list, update (rc $urc): $(cat "$tmp/out")"; fi

# Registry not reachable for the labels: hint, the update goes on.
rm -f "$tmp/reg/manifest-sha-${new_rev:0:7}"
update --tag "sha-${new_rev:0:7}" --dry-run
if [ "$urc" = 0 ] && has "$(cat "$tmp/out")" "keine Änderungsliste im Image" && has "$(cat "$tmp/out")" "Trockenlauf:"; then ok "new image not readable: hint, dry run goes on"
else bad "new image not readable (rc $urc): $(cat "$tmp/out")"; fi
# ---------- 3. deployment lock ----------
lreset() { rm -rf "$S"; mkdir -p "$S"; printf '%s\n' "DB_HOST=db" "DB_NAME=todo" "DB_USER=todo" "RP_ID=todo.example" "TODO_IMAGE_TAG=${1:-sha-old}" "RP_ORIGIN=https://todo.example" > "$tmp/stack.env"; rm -f "$tmp/stack.env.bak"; }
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
  { for _ in $(seq 100); do grep -q "Mit dem Update fortfahren?" "$tmp/out" && break; sleep 0.1; done; eval "$action"; echo y; } \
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
   && has "$lout" "Seit:" && has "$lout" "(vor 5 min)" && has "$lout" "Was tun: warten" && ! has "$lout" "Mit dem Update fortfahren?" && ! has "$lout" "freigeben" && haslock && eval "$untouched"'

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
  '[ $lrc = 0 ] && has "$lout" "läuft bereits mit sha-new" && ! has "$lout" "Mit dem Update fortfahren?" && eval "$untouched"'
lreset sha-new; echo "ghcr.io/magicalwig34653/todo-backend:sha-old@sha256:abc" > "$S/live_image"
lu 'y\n' --tag sha-new
check "env file already names the tag but the backend runs another one (aborted update): deploy anyway" \
  '[ $lrc = 0 ] && ! has "$lout" "Schon auf dem neuesten Tag" && has "$lout" "läuft aber mit sha-old" && [ -f "$S/deploy.log" ]'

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
# Rotated secret (settings.sh --secret): the migration service must get the new secret before the migration runs, otherwise the
# migration still logs in with the old password (found in the throwaway swarm: "Migration failed" after a password change).
lreset; mig complete
echo "ghcr.io/magicalwig34653/todo-backend:sha-old" > "$S/live_image"; echo "todo_db_password todo_bootstrap_token " > "$S/migrate_secrets"; touch "$S/scale_fail"
sd DB_PASSWORD_SECRET=todo_db_password_v2
check "rotated secret: stack deploy (new secret for migrate) comes before the migration" \
  'a="$(grep -n "^docker stack deploy" "$S/docker.log" | head -n 1 | cut -d: -f1)"; b="$(grep -n "^docker service scale" "$S/docker.log" | head -n 1 | cut -d: -f1)"; [ -n "$a" ] && [ -n "$b" ] && [ "$a" -lt "$b" ]'
lreset; mig complete
echo "ghcr.io/magicalwig34653/todo-backend:sha-old" > "$S/live_image"; echo "todo_db_password_v2 todo_bootstrap_token " > "$S/migrate_secrets"; touch "$S/scale_fail"
sd DB_PASSWORD_SECRET=todo_db_password_v2
check "unchanged secrets: no extra stack deploy before the migration" \
  '! grep -q "^docker stack deploy" "$S/docker.log" || { a="$(grep -n "^docker stack deploy" "$S/docker.log" | head -n 1 | cut -d: -f1)"; b="$(grep -n "^docker service scale" "$S/docker.log" | head -n 1 | cut -d: -f1)"; [ "$a" -gt "$b" ]; }'
# A failed migration says what happened, why it is probably so and what to do next (German), instead of "Migration failed: <id>".
lreset; mig complete; echo failed > "$S/mig_new"
echo "ghcr.io/magicalwig34653/todo-backend:sha-old" > "$S/live_image"
sd
check "failed migration: German cause and next step (password, settings.sh, update.sh again), nothing rolled out" \
  '[ $lrc != 0 ] && has "$lout" "Datenbank-Migration ist fehlgeschlagen" && has "$lout" "nichts ausgerollt" && has "$lout" "Passwort" && has "$lout" "settings.sh --secret DB_PASSWORD" && has "$lout" "update.sh" && ! has "$lout" "Migration failed"'
# ---- 4. --rollback, --redeploy, --skip-backup, automatic backup (card 9C84AFA3)
old_tag="sha-${old_rev:0:7}"; new_tag="sha-${new_rev:0:7}"
cat > "$tmp/tree/scripts/backup-db.sh" <<BEOF
#!/usr/bin/env bash
echo "backup container=\${DB_CONTAINER:-} name=\${DB_NAME:-} dir=\$1 envtag=\$(sed -n 's/^TODO_IMAGE_TAG=//p' "$tmp/stack.env")" >> "$S/backup.log"
exit "\$(cat "$S/backup_rc" 2>/dev/null || echo 0)"
BEOF
chmod +x "$tmp/tree/scripts/backup-db.sh"
prevtag() { sed -n 's/^TODO_IMAGE_TAG_PREVIOUS=//p' "$tmp/stack.env"; }
nreg() { [ -s "$tmp/reg.log" ] && echo some || echo none; }
# fresh STATE [extra env lines]: state as after setup.sh
fresh() {
  rm -rf "$S"; mkdir -p "$S"; rm -f "$tmp/reg.log" "$tmp/stack.env.bak"
  printf '%s\n' "DB_HOST=db" "DB_NAME=todo" "DB_USER=todo" "RP_ID=todo.example" "TODO_IMAGE_TAG=$old_tag" "RP_ORIGIN=https://todo.example" "$@" > "$tmp/stack.env"
}
expect() { # NAME CONDITION...
  local name="$1"; shift
  if "$@"; then ok "$name"; else bad "$name"; sed 's/^/     | /' "$tmp/out"; fi
}
eq() { [ "$1" = "$2" ]; }
logged() { grep -qF -- "$2" "$S/$1" 2>/dev/null; }

fresh; lu "" --tag "$new_tag" --yes
expect "update: remembers the previous tag" eq "$(envtag)/$(prevtag)" "$new_tag/$old_tag"
expect "update: runs the migration" logged deploy.log "skipmig=0"
rm -f "$S/deploy.log" "$tmp/reg.log"; lu "" --rollback --yes
expect "rollback: previous tag is live again, the other one is now previous" eq "$(envtag)/$(prevtag)/$lrc" "$old_tag/$new_tag/0"
expect "rollback: no migration" logged deploy.log "skipmig=1"
expect "rollback: works without the registry" eq "$(nreg)" none
expect "rollback: the step names fit going back" eq "$(grep -c 'Schritt 1/6: Vorigen Stand nachsehen\|Schritt 5/6: Rolling Update ohne Migration starten' "$tmp/out")" 2
fresh; lu "" --rollback --yes
expect "rollback without a previous tag: stops and changes nothing" eq "$lrc/$(envtag)/$([ -e "$S/deploy.log" ] && echo deployed)" "1/$old_tag/"
expect "rollback without a previous tag: says why" grep -qF "Kein voriger Stand" "$tmp/out"
fresh "TODO_IMAGE_TAG_PREVIOUS=$new_tag"; lu "" --redeploy --yes
expect "redeploy: same tag, previous untouched, deployed" eq "$lrc/$(envtag)/$(prevtag)/$(grep -c '^envtag=' "$S/deploy.log")" "0/$old_tag/$new_tag/1"
expect "redeploy: runs without the registry" eq "$(nreg)" none
expect "redeploy: the first step does not claim a search" grep -qF "Schritt 1/6: Aktuellen Stand nachsehen" "$tmp/out"
fresh; sed -i.x '/^TODO_IMAGE_TAG=/d' "$tmp/stack.env"; lu "" --redeploy --yes
expect "redeploy without a tag in the env file: the stack default edge" eq "$lrc/$(envtag)" "0/edge"
fresh; lu "" --rollback --redeploy --yes
expect "rollback and redeploy exclude each other" eq "$([ "$lrc" != 0 ] && echo stopped)/$([ -e "$S/deploy.log" ] && echo deployed)" "stopped/"
fresh "DB_CONTAINER=mydb"; lu "" --tag "$new_tag" --yes
expect "backup: runs before the tag is written" logged backup.log "backup container=mydb name=todo dir=$tmp/tree/backups/"
expect "backup: before the env file changes" logged backup.log "envtag=$old_tag"
fresh "DB_CONTAINER=mydb"; echo 1 > "$S/backup_rc"; lu "" --tag "$new_tag" --yes
expect "backup fails: nothing is deployed, lock released" eq "$([ "$lrc" != 0 ] && echo stopped)/$(envtag)/$([ -e "$S/deploy.log" ] && echo deployed)/$(haslock && echo locked)" "stopped/$old_tag//"
rm -rf "$tmp/tree/backups"; cp "$tmp/tree/scripts/backup-db.sh" "$tmp/backup-stub"; sed -i.x 's|^exit|mkdir -p "$1"; exit|' "$tmp/tree/scripts/backup-db.sh"
fresh "DB_CONTAINER=mydb"; echo 1 > "$S/backup_rc"; lu "" --tag "$new_tag" --yes
expect "backup fails: the half written backup folder is removed" eq "$(ls "$tmp/tree/backups" | wc -l | tr -d ' ')" 0
cp "$tmp/backup-stub" "$tmp/tree/scripts/backup-db.sh"
fresh "DB_CONTAINER=mydb"; lu "" --tag "$new_tag" --yes --skip-backup
expect "--skip-backup: no backup, update runs" eq "$lrc/$(envtag)/$([ -e "$S/backup.log" ] && echo backup)" "0/$new_tag/"
fresh "DB_CONTAINER=mydb" "TODO_IMAGE_TAG_PREVIOUS=$new_tag"; lu "" --rollback --yes; lu "" --redeploy --yes
expect "rollback and redeploy make no backup" eq "$([ -e "$S/backup.log" ] && echo backup)" ""
fresh; lu "j\n" --tag "$new_tag" --skip-backup
expect "--skip-backup: the confirmation no longer asks about a backup" eq "$lrc/$(grep -c 'gesichert' "$tmp/out")" "0/0"

# The real swarm-deploy.sh leaves the migration alone on a rollback.
fresh; lockfix 0 update.sh here lino $$ "$old_tag"
( cd "$tmp/tree" && env -i PATH="$tmp/bin:$PATH" STACK=todo TODO_DEPLOY_LOCK_TOKEN=tok-other TODO_SKIP_MIGRATION=1 TODO_IMAGE_TAG="$old_tag" bash scripts/real-swarm-deploy.sh ) >"$tmp/out" 2>&1
rc=$?
expect "swarm-deploy.sh: the closing line is German" grep -qF "Migration übersprungen; Rolling Update" "$tmp/out"
expect "swarm-deploy.sh with TODO_SKIP_MIGRATION: rolls out without a migration" eq "$rc/$(grep -c '_migrate=0\|--replicas 1 todo_migrate' "$S/docker.log")/$(grep -c 'docker stack deploy' "$S/docker.log")" "0/0/1"

# ---- 5. the operating files fetch themselves (branch deploy)
g="$tmp/git"; mkdir -p "$g"
G() { git -c user.name=t -c user.email=t@example -c init.defaultBranch=deploy "$@"; }
mkdir -p "$g/src"; cp -R "$tmp/tree/deploy" "$tmp/tree/scripts" "$g/src/"; cp "$root/deploy/branch/gitignore" "$g/src/.gitignore"
( cd "$g/src" && G init -q && git add -A && G commit -qm one ) 
git clone -q --depth 1 -b deploy "file://$g/src" "$g/server"
sed -i.bak 's/^step "Neuestes Image-Tag suchen"/echo MARKER-NEW-VERSION\n&/' "$g/src/deploy/swarm/update.sh"; rm "$g/src/deploy/swarm/update.sh.bak"
( cd "$g/src" && G commit -qam two )
gu() { lrc=0; env -i PATH="$tmp/bin:$PATH" bash "$g/server/deploy/swarm/update.sh" --env-file "$tmp/stack.env" "$@" </dev/null >"$tmp/out" 2>&1 || lrc=$?; }
fresh; mv "$g/src" "$g/offline"; gu --redeploy --yes
expect "redeploy works while the remote is unreachable" eq "$lrc" 0
fresh; gu --tag "$new_tag" --yes
expect "update stops without changes when the remote is unreachable" eq "$([ "$lrc" != 0 ] && echo stopped)/$(envtag)" "stopped/$old_tag"
mv "$g/offline" "$g/src"
fresh; gu --tag "$new_tag" --yes
expect "update fetches the new scripts and runs them at once" eq "$lrc/$(grep -c MARKER-NEW-VERSION "$tmp/out")/$(envtag)" "0/1/$new_tag"

exit $fail

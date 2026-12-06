#!/usr/bin/env bash
# Offline test of deploy/swarm/auto-update.sh (card A7695A4A): update.sh, the backup script and curl are stubs that log
# their calls to $tmp/calls; no network, no Swarm, no cron. Covers: off by default (nothing is called), nothing new,
# Breaking changes are only reported (no backup, no update), backup before the update, health check after it,
# rollback to the previous tag when the update or the health check fails, channel passed on, and that nothing in the
# repository switches auto-update on.
set -u
root="$(cd "$(dirname "$0")/.." && pwd)"
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
fail=0
ok() { echo "ok   $1"; }
bad() { echo "FAIL $1"; fail=1; }
has() { grep -qF -- "$2" <<<"$1"; }
mkdir -p "$tmp/tree/deploy/swarm" "$tmp/tree/scripts" "$tmp/bin"
cp "$root/deploy/swarm/auto-update.sh" "$root/deploy/swarm/lib-ui.sh" "$tmp/tree/deploy/swarm/" 2>/dev/null
CALLS="$tmp/calls"
# update.sh stub: --dry-run prints $tmp/preview (default: "Was ist neu" with one bullet); a real run exits with $tmp/update_rc
# (default 0), but only for the target tag (a rollback to the previous tag succeeds unless $tmp/rollback_rc says otherwise).
cat > "$tmp/tree/deploy/swarm/update.sh" <<EOF
#!/usr/bin/env bash
echo "update.sh \$*" >> "$CALLS"
case " \$* " in
  *" --dry-run "*) cat "$tmp/preview"; exit 0 ;;
  *" --force "*) exit "\$(cat "$tmp/rollback_rc" 2>/dev/null || echo 0)" ;;
  *) exit "\$(cat "$tmp/update_rc" 2>/dev/null || echo 0)" ;;
esac
EOF
cat > "$tmp/tree/scripts/backup-db.sh" <<EOF
#!/usr/bin/env bash
echo "backup-db.sh \$*" >> "$CALLS"
exit "\$(cat "$tmp/backup_rc" 2>/dev/null || echo 0)"
EOF
cat > "$tmp/bin/curl" <<EOF
#!/usr/bin/env bash
echo "curl \$*" >> "$CALLS"
[ "\$(cat "$tmp/health_rc" 2>/dev/null || echo 0)" = 0 ] && { echo ok; exit 0; }
exit 22
EOF
chmod +x "$tmp/tree/deploy/swarm/"*.sh "$tmp/tree/scripts/"*.sh "$tmp/bin/curl"

reset() { # reset [ENV LINES...]
  rm -f "$CALLS" "$tmp"/preview "$tmp"/*_rc; : > "$CALLS"
  printf '%s\n' "TODO_STACK=todo" "TODO_IMAGE_TAG=sha-old" "RP_ORIGIN=https://todo.example" "$@" > "$tmp/stack.env"
  printf '%s\n' "Was ist neu (sha-old -> sha-new):" "  - Import aus CSV (abc1234)" > "$tmp/preview"
}
run() { # run ARGS... -> rc in $rc, output in $out
  rc=0; out="$(env -i PATH="$tmp/bin:$PATH" AUTO_UPDATE_HEALTH_TRIES=2 AUTO_UPDATE_HEALTH_WAIT=0 bash "$tmp/tree/deploy/swarm/auto-update.sh" --env-file "$tmp/stack.env" "$@" 2>&1)" || rc=$?
}
called() { grep -qF -- "$1" "$CALLS"; }
nocall() { ! grep -qF -- "$1" "$CALLS"; }
pos() { grep -nF -- "$1" "$CALLS" | head -n 1 | cut -d: -f1; }

reset
run
if [ "$rc" = 0 ] && [ ! -s "$CALLS" ] && has "$out" "aus"; then ok "off by default: nothing is called"; else bad "off by default (rc $rc): $out $(cat "$CALLS")"; fi
reset AUTO_UPDATE=off
run
if [ "$rc" = 0 ] && [ ! -s "$CALLS" ]; then ok "AUTO_UPDATE=off: nothing is called"; else bad "AUTO_UPDATE=off (rc $rc): $out"; fi

reset AUTO_UPDATE=on
printf '%s\n' "Stack:     todo" "Already on the newest tag. Nothing to do (use --force to redeploy anyway)." > "$tmp/preview"
run
if [ "$rc" = 0 ] && called "--dry-run" && nocall "--yes" && nocall "backup-db.sh" && has "$out" "aktuell"; then ok "nothing new: only the preview runs"
else bad "nothing new (rc $rc): $out $(cat "$CALLS")"; fi

reset AUTO_UPDATE=on
printf '%s\n' "Was ist neu (sha-old -> sha-new):" "  - Breaking: Die Route /v1/export entfällt (abc1234)" "  - Import aus CSV (def5678)" > "$tmp/preview"
run
if [ "$rc" = 3 ] && nocall "--yes" && nocall "backup-db.sh" && has "$out" "Breaking: Die Route /v1/export entfällt" && has "$out" "nicht automatisch"; then
  ok "Breaking changes: only reported, no backup, no update"
else bad "Breaking (rc $rc): $out $(cat "$CALLS")"; fi

reset AUTO_UPDATE=on
run
b="$(pos 'backup-db.sh')"; u="$(pos 'update.sh --env-file')"; h="$(pos 'curl')"
upd="$(grep -F -- '--yes' "$CALLS" | head -n 1)"
if [ "$rc" = 0 ] && [ -n "$b" ] && [ -n "$h" ] && [ "$(grep -nF -- '--yes' "$CALLS" | head -n 1 | cut -d: -f1)" -gt "$b" ] \
   && has "$upd" "--plain" && has "$upd" "--channel edge" && [ "$h" -gt "$b" ] && called "health/ready" && nocall "--force"; then
  ok "update: backup first, then update.sh --yes, then the health check; no rollback"
else bad "update (rc $rc): $out $(cat "$CALLS")"; fi

reset AUTO_UPDATE=on AUTO_UPDATE_CHANNEL=latest
run
if [ "$rc" = 0 ] && grep -F -- '--dry-run' "$CALLS" | grep -qF -- '--channel latest' && grep -F -- '--yes' "$CALLS" | grep -qF -- '--channel latest'; then ok "channel is passed to preview and update"
else bad "channel (rc $rc): $(cat "$CALLS")"; fi

reset AUTO_UPDATE=on; echo 1 > "$tmp/backup_rc"
run
if [ "$rc" != 0 ] && nocall "--yes" && has "$out" "Sicherung fehlgeschlagen"; then ok "backup fails: no update"; else bad "backup fails (rc $rc): $out $(cat "$CALLS")"; fi

reset AUTO_UPDATE=on; echo 1 > "$tmp/update_rc"
run
if [ "$rc" != 0 ] && grep -F -- '--force' "$CALLS" | grep -qF -- '--tag sha-old' && has "$out" "Rollback"; then ok "update fails: rollback to the previous tag"
else bad "update fails (rc $rc): $out $(cat "$CALLS")"; fi

reset AUTO_UPDATE=on; echo 1 > "$tmp/health_rc"
run
if [ "$rc" != 0 ] && grep -F -- '--force' "$CALLS" | grep -qF -- '--tag sha-old' && has "$out" "Health-Check fehlgeschlagen"; then ok "health check fails: rollback to the previous tag"
else bad "health check fails (rc $rc): $out $(cat "$CALLS")"; fi

reset AUTO_UPDATE=on; echo 1 > "$tmp/health_rc"; echo 1 > "$tmp/rollback_rc"
run
if [ "$rc" != 0 ] && has "$out" "Rollback fehlgeschlagen"; then ok "rollback fails too: loud error"; else bad "rollback fails (rc $rc): $out"; fi

reset AUTO_UPDATE=on
run --dry-run
if [ "$rc" = 0 ] && nocall "backup-db.sh" && nocall "--yes"; then ok "--dry-run: preview only"; else bad "--dry-run (rc $rc): $out $(cat "$CALLS")"; fi

# Breaking held back: not a success. Exit code 3, a pending note for settings.sh, no "fertig" line.
reset AUTO_UPDATE=on
printf '%s\n' "Was ist neu (sha-old -> sha-new):" "  - Breaking: Die Route /v1/export entfällt (abc1234)" > "$tmp/preview"
run
if [ "$rc" = 3 ] && ! has "$out" "Automatisches Update fertig" && [ -s "$tmp/stack.env.pending" ] && grep -q 'Breaking: Die Route' "$tmp/stack.env.pending"; then
  ok "Breaking held back: exit code 3, no success message, pending note written"
else bad "Breaking held back (rc $rc): $out $(cat "$tmp/stack.env.pending" 2>/dev/null)"; fi
# A later run without Breaking (or an up-to-date stack) clears the note.
printf '%s\n' "Already on the newest tag. Nothing to do (use --force to redeploy anyway)." > "$tmp/preview"
run
if [ "$rc" = 0 ] && [ ! -e "$tmp/stack.env.pending" ]; then ok "pending note is cleared when nothing is held back"; else bad "pending note stays (rc $rc)"; fi

# No change list in the image: nothing can be checked for Breaking, so nothing is rolled out automatically.
reset AUTO_UPDATE=on
printf '%s\n' "Was ist neu: keine Änderungsliste im Image ghcr.io/x/y:sha-new (das Update geht trotzdem weiter)." > "$tmp/preview"
run
if [ "$rc" = 3 ] && nocall "--yes" && nocall "backup-db.sh" && has "$out" "Änderungsliste" && has "$out" "nicht automatisch" && [ -s "$tmp/stack.env.pending" ]; then
  ok "no change list in the image: held back, no backup, no update"
else bad "no change list (rc $rc): $out $(cat "$CALLS")"; fi

# Neutral names: the tag variable, the URL variable, the health path and the backup command come from the env file.
reset AUTO_UPDATE=on AUTO_UPDATE_TAG_VAR=MYAPP_TAG MYAPP_TAG=v1 AUTO_UPDATE_URL_VAR=MYAPP_URL MYAPP_URL=https://app.example/ AUTO_UPDATE_HEALTH_PATH=/up
sed -i.bak '/^TODO_IMAGE_TAG=/d;/^RP_ORIGIN=/d' "$tmp/stack.env"; rm -f "$tmp/stack.env.bak"
run
if [ "$rc" = 0 ] && grep -qF 'https://app.example/up' "$CALLS" && nocall "health/ready"; then ok "neutral: health URL from AUTO_UPDATE_URL_VAR and AUTO_UPDATE_HEALTH_PATH"
else bad "neutral health (rc $rc): $out $(cat "$CALLS")"; fi
reset AUTO_UPDATE=on AUTO_UPDATE_TAG_VAR=MYAPP_TAG MYAPP_TAG=v1 AUTO_UPDATE_URL_VAR=MYAPP_URL MYAPP_URL=https://app.example; echo 1 > "$tmp/update_rc"
sed -i.bak '/^TODO_IMAGE_TAG=/d' "$tmp/stack.env"; rm -f "$tmp/stack.env.bak"
run
if [ "$rc" != 0 ] && grep -F -- '--force' "$CALLS" | grep -qF -- '--tag v1'; then ok "neutral: rollback uses the tag from AUTO_UPDATE_TAG_VAR"; else bad "neutral rollback (rc $rc): $(cat "$CALLS")"; fi

# Adoption guide (3-5 numbered lines) and no project name in the script itself.
ag="$(sed -n '/^# Übernahme/,/^# Ende Übernahme/p' "$root/deploy/swarm/auto-update.sh" | grep -c '^#   [0-9]\.')"
if [ "$ag" -ge 3 ] && [ "$ag" -le 5 ] && ! sed -e '/^# Übernahme/,/^# Ende Übernahme/d' -e '/^# Projektwerte/,/^# Ende Projektwerte/d' "$root/deploy/swarm/auto-update.sh" | grep -v '^#' | grep -qiE 'todo|ghcr'; then
  ok "auto-update.sh: adoption guide of $ag lines, no project name in the code"
else bad "auto-update.sh: guide has $ag numbered lines or the code names the project"; fi

# Nothing in the repository switches auto-update on: no active AUTO_UPDATE=on line in the template or scripts.
if ! grep -rnE '^[[:space:]]*AUTO_UPDATE=on' "$root/deploy" "$root/scripts/swarm-deploy.sh" 2>/dev/null | grep -q . \
   && awk -F'\t' '$1 == "AUTO_UPDATE" { exit ($4 == "off" ? 0 : 1) }' "$root/deploy/swarm/config-extra.tsv" \
   && grep -q '^AUTO_UPDATE' "$root/deploy/swarm/config-extra.tsv"; then ok "default is off and nothing enables it"
else bad "auto-update must default to off and stay off"; fi
exit $fail

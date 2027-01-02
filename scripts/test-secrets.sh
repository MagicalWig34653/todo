#!/usr/bin/env bash
# Offline test of the secret handling in deploy/swarm (karte 7F49288E): secrets are typed in (stdin / hidden prompt), random keys
# are made by setup.sh, a change rotates the secret under a new versioned name, an incomplete setup is reported in German.
# docker is a stub (secrets are files in $STUB_SECRETS_DIR, values arrive on stdin and are never in the argument list).
# Usage: scripts/test-secrets.sh   (bash 4.4+; macOS: /opt/homebrew/bin/bash scripts/test-secrets.sh)
# shellcheck disable=SC2016
set -uo pipefail
if [ "${BASH_VERSINFO[0]}" -lt 4 ] || { [ "${BASH_VERSINFO[0]}" -eq 4 ] && [ "${BASH_VERSINFO[1]}" -lt 4 ]; }; then
  echo "FAIL test-secrets.sh needs bash 4.4+ (found $BASH_VERSION)" >&2; exit 1
fi
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SRC="$ROOT/deploy/swarm"
REAL_DOCKER="$(command -v docker || true)"
WORK="$(mktemp -d)"; trap 'rm -rf "$WORK"' EXIT
DIR="$WORK/repo/deploy/swarm"; mkdir -p "$DIR" "$WORK/repo/scripts" "$WORK/bin" "$WORK/secrets" "$WORK/envdir"
cp "$SRC"/*.sh "$SRC"/*.tsv "$SRC"/stack*.yaml "$DIR/"
cp -R "$SRC/../common" "$WORK/repo/deploy/common"
rm -f "$DIR/placement.sh.bak"; cp "$ROOT/.env.example" "$WORK/repo/.env.example"
cat > "$WORK/repo/scripts/swarm-deploy.sh" <<'EOF'
#!/usr/bin/env bash
echo "swarm-deploy.sh $*" >> "$STUB_LOG.rollout"
EOF
chmod +x "$WORK/repo/scripts/swarm-deploy.sh"
cat > "$WORK/bin/docker" <<'EOF'
#!/usr/bin/env bash
echo "docker $*" >> "$STUB_LOG.docker"
case "$1 $2" in
  "info --format")
    case "$3" in
      *LocalNodeState*) echo active ;;
      *) echo true ;;
    esac; exit 0 ;;
  "secret inspect") [ -f "$STUB_SECRETS_DIR/$3" ] && { echo '[{}]'; exit 0; }; echo "no such secret: $3" >&2; exit 1 ;;
  "secret create") [ ! -f "$STUB_SECRETS_DIR/$3" ] || { echo "exists" >&2; exit 1; }; cat > "$STUB_SECRETS_DIR/$3"; echo "id-$3"; exit 0 ;;
  "secret rm") [ -f "$STUB_SECRETS_DIR/$3" ] || exit 1; [ "${STUB_RM_FAIL:-0}" = 0 ] || { echo "in use" >&2; exit 1; }; rm -f "$STUB_SECRETS_DIR/$3"; echo "$3"; exit 0 ;;
  "service inspect") exit 1 ;;
  "service ls") echo todo_backend; exit 0 ;;
  "service ps") echo task1; exit 0 ;;
  "inspect --format") if [ -f "$STUB_INUSE" ]; then cat "$STUB_INUSE"; fi; exit 0 ;;
  "info "*) exit 0 ;;
esac
exit 1
EOF
chmod +x "$WORK/bin/docker"
export PATH="$WORK/bin:$PATH"
export STUB_LOG="$WORK/log" STUB_SECRETS_DIR="$WORK/secrets" STUB_INUSE="$WORK/inuse"
TMO=""; command -v timeout >/dev/null 2>&1 && TMO="timeout 60"

fail=0; total=0
check() { local name="$1"; shift; total=$((total + 1)); if "$@" >/dev/null 2>&1; then echo "ok   $name"; else echo "FAIL $name"; fail=$((fail + 1)); fi; }
has() { grep -qF -- "$2" <<< "$1"; }
hasnt() { ! grep -qF -- "$2" <<< "$1"; }
ENVF="$WORK/envdir/stack.env"
fresh() {
  rm -rf "$WORK/envdir" "$WORK/secrets" "$WORK"/log "$WORK"/log.*; mkdir -p "$WORK/envdir" "$WORK/secrets"
  cat > "$ENVF" <<'EOF'
TODO_STACK=todo
TODO_IMAGE_TAG=sha-abc1234
PUBLIC_DOMAIN=todo.example.org
RP_ID=todo.example.org
RP_ORIGIN=https://todo.example.org
DB_HOST=db.prod.internal
DB_PORT=3306
DB_NAME=todo
DB_USER=todo
DB_PASSWORD_SECRET=todo_db_password
BOOTSTRAP_TOKEN_SECRET=todo_bootstrap_token
BACKEND_PORT=38080
BACKEND_REPLICAS=3
EOF
  chmod 600 "$ENVF"
}
S() { ( cd "$DIR" && $TMO ./settings.sh --env "$ENVF" "$@" ); }
sec() { cat "$WORK/secrets/$1" 2>/dev/null; }
allfiles() { cat "$WORK/log"* "$WORK/envdir"/* 2>/dev/null; }

# ------------------------------------------------------------- 1. enter a secret directly (stdin), first time
PW1='Erstes-Passwort-4711'
fresh
out="$(printf '%s\n' "$PW1" | S --secret DB_PASSWORD 2>&1)"; rc=$?
check "secret: stdin value creates the Swarm secret (exit 0)" test "$rc" = 0
check "secret: value lands in the secret without the line break" test "$(sec todo_db_password)" = "$PW1"
check "secret: value never in output, env file or docker arguments" bash -c "! grep -qF '$PW1' <<< \"\$1\" && ! grep -rqF '$PW1' '$WORK/envdir' && ! grep -qF '$PW1' '$WORK/log.docker'" _ "$out"
check "secret: first creation keeps the name (no version suffix)" grep -qx 'DB_PASSWORD_SECRET=todo_db_password' "$ENVF"

# ------------------------------------------------------------- 2. change = rotation under a new versioned name
PW2='Zweites-Passwort-0815'
out="$(printf '%s' "$PW2" | S --secret DB_PASSWORD 2>&1)"; rc=$?
check "rotate: exit 0" test "$rc" = 0
check "rotate: new versioned secret todo_db_password_v2 holds the new value" test "$(sec todo_db_password_v2)" = "$PW2"
check "rotate: env file points to the new name" grep -qx 'DB_PASSWORD_SECRET=todo_db_password_v2' "$ENVF"
check "rotate: the old secret stays until the update succeeded" test "$(sec todo_db_password)" = "$PW1"
check "rotate: the old name is noted for removal after the update" grep -qx 'todo_db_password' "$ENVF.retire"
check "rotate: nothing rolled out by settings.sh, no value shown" bash -c "[ ! -s '$WORK/log.rollout' ] && ! grep -qF -e '$PW1' -e '$PW2' <<< \"\$1\" && ! grep -rqF -e '$PW1' -e '$PW2' '$WORK/envdir'" _ "$out"
check "rotate: the message says it takes effect at the next rollout" has "$out" "Rollout"
printf '%s' 'Drittes-Passwort-1234' | S --secret DB_PASSWORD >/dev/null 2>&1
check "rotate again: v3 created from v2" bash -c "[ -f '$WORK/secrets/todo_db_password_v3' ] && grep -qx 'DB_PASSWORD_SECRET=todo_db_password_v3' '$ENVF'"

# ------------------------------------------------------------- 3. refused input
fresh
out="$(printf '' | S --secret DB_PASSWORD 2>&1)"; rc=$?
check "secret: empty input is refused in German, nothing created" bash -c "[ $rc -ne 0 ] && [ -z \"\$(ls '$WORK/secrets')\" ] && grep -q 'leer' <<< \"\$1\"" _ "$out"
out="$(printf 'x' | S --secret NOT_A_SECRET 2>&1)"; rc=$?
check "secret: an unknown name is refused and the allowed ones are listed" bash -c "[ $rc -ne 0 ] && grep -q 'DB_PASSWORD' <<< \"\$1\"" _ "$out"
out="$(printf 'x' | STUB_SWARM=worker S --secret DB_PASSWORD 2>&1)"; rc=$?
check "secret: no value is stored in the env file when docker create fails" bash -c "! grep -q 'DB_PASSWORD_SECRET=.*_v' '$ENVF'"

# ------------------------------------------------------------- 4. retire the old secrets after a successful update
fresh
printf 'a' | docker secret create todo_db_password - >/dev/null
printf 'b' | docker secret create todo_db_password_v2 - >/dev/null
sed -i.x 's/^DB_PASSWORD_SECRET=.*/DB_PASSWORD_SECRET=todo_db_password_v2/' "$ENVF"; rm -f "$ENVF.x"
printf 'todo_db_password\ntodo_db_password_v2\n' > "$ENVF.retire"
out="$(cd "$DIR" && bash -c '. ./secrets.sh; sec_retire_run "$1"' _ "$ENVF" 2>&1)"; rc=$?
check "retire: the unused old secret is removed" bash -c "[ $rc -eq 0 ] && [ ! -f '$WORK/secrets/todo_db_password' ]"
check "retire: a secret the env file still uses is kept" test -f "$WORK/secrets/todo_db_password_v2"
check "retire: the list is empty afterwards" bash -c "[ ! -s '$ENVF.retire' ]"
printf 'todo_db_password_v2\n' > "$ENVF.retire"
( cd "$DIR" && STUB_RM_FAIL=1 bash -c '. ./secrets.sh; sec_retire_run "$1"' _ "$ENVF" ) >/dev/null 2>&1
check "retire: a failed removal is not an error and the secret stays listed" bash -c "[ -f '$WORK/secrets/todo_db_password_v2' ]"

# a running task (old replica during a rolling update, or a rollback target) still carries the old secret: it must not be removed
fresh
printf 'a' | docker secret create todo_db_password - >/dev/null
printf 'b' | docker secret create todo_db_password_v2 - >/dev/null
sed -i.x 's/^DB_PASSWORD_SECRET=.*/DB_PASSWORD_SECRET=todo_db_password_v2/' "$ENVF"; rm -f "$ENVF.x"
printf 'todo_db_password\n' > "$ENVF.retire"; echo "todo_db_password " > "$STUB_INUSE"
out="$(cd "$DIR" && SEC_RETIRE_WAIT=1 bash -c '. ./secrets.sh; sec_retire_run "$1" todo' _ "$ENVF" 2>&1)"
check "retire: a secret a running task still carries is kept and stays listed" bash -c "[ -f '$WORK/secrets/todo_db_password' ] && grep -qx todo_db_password '$ENVF.retire' && grep -q 'noch in Benutzung' <<< \"\$1\"" _ "$out"
rm -f "$STUB_INUSE"
( cd "$DIR" && SEC_RETIRE_WAIT=1 bash -c '. ./secrets.sh; sec_retire_run "$1" todo' _ "$ENVF" ) >/dev/null 2>&1
check "retire: once no task carries it any more it is removed" bash -c "[ ! -f '$WORK/secrets/todo_db_password' ] && [ ! -s '$ENVF.retire' ]"

# ------------------------------------------------------------- 5. incomplete setup: German text with an instruction
HALF="$WORK/envdir/half.env"
printf 'TODO_STACK=todo\nDB_USER=todo\n' > "$HALF"
out="$(cd "$DIR" && bash -c '. ./secrets.sh; env_incomplete_report "$1"' _ "$HALF" 2>&1)"; rc=$?
check "incomplete: report fails and starts with 'Einrichtung unvollständig'" bash -c "[ $rc -ne 0 ] && grep -q '^Einrichtung unvollständig' <<< \"\$1\"" _ "$out"
check "incomplete: names the missing values and says what to do" bash -c "grep -q 'DB_HOST' <<< \"\$1\" && grep -q 'RP_ID' <<< \"\$1\" && grep -q 'deploy/swarm/setup.sh' <<< \"\$1\"" _ "$out"
check "incomplete: no raw bash message" hasnt "$out" "parameter null"
fresh
out="$(cd "$DIR" && bash -c '. ./secrets.sh; env_incomplete_report "$1"' _ "$ENVF" 2>&1)"; rc=$?
check "complete: a full env file passes silently" bash -c "[ $rc -eq 0 ] && [ -z \"\$1\" ]" _ "$out"
cat >> "$ENVF" <<'EOF'
MAIL_ENABLED=true
SMTP_HOST=smtp.example.org
EOF
out="$(cd "$DIR" && bash -c '. ./secrets.sh; env_incomplete_report "$1"' _ "$ENVF" 2>&1)"; rc=$?
check "incomplete: values of an enabled feature count (mail without user and sender)" bash -c "[ $rc -ne 0 ] && grep -q 'SMTP_USER' <<< \"\$1\" && grep -q 'MAIL_FROM' <<< \"\$1\"" _ "$out"

printf 'TODO_STACK=todo\nDB_USER=todo\n' > "$HALF"
out="$(cd "$DIR" && $TMO ./update.sh --env-file "$HALF" --dry-run 2>&1)"; rc=$?
check "update.sh: half env file stops before any lookup with the German text" bash -c "[ $rc -ne 0 ] && grep -q 'Einrichtung unvollständig' <<< \"\$1\" && ! grep -q 'Registry' <<< \"\$1\"" _ "$out"
out="$( ( cd "$DIR" && printf 'x' | $TMO ./settings.sh --env "$HALF" --secret DB_PASSWORD ) 2>&1)"; rc=$?
check "settings.sh --secret: half env file is reported, nothing created" bash -c "[ $rc -ne 0 ] && grep -q 'Einrichtung unvollständig' <<< \"\$1\" && [ -z \"\$(ls '$WORK/secrets')\" ]" _ "$out"

# option without a value: German text, no 'parameter null'
for cmd in "update.sh --tag" "update.sh --env-file" "setup.sh --answers-file" "setup.sh --stack" "settings.sh --set" "settings.sh --env"; do
  set -- $cmd
  out="$(cd "$DIR" && $TMO ./$1 $2 2>&1 < /dev/null)"; rc=$?
  check "$cmd without value: German text" bash -c "[ $rc -ne 0 ] && grep -q 'braucht einen Wert' <<< \"\$1\" && ! grep -q 'parameter' <<< \"\$1\"" _ "$out"
done

# the German texts of the stack files must stay valid YAML (a ": " inside a plain scalar broke the first real swarm run)
for f in "$SRC"/stack*.yaml; do
  check "yaml: ${f##*/} parses and its :? texts are German" python3 -I -c "
import sys,re
try:
    import yaml
    yaml.safe_load(open(sys.argv[1]))
except ImportError:
    pass
t=open(sys.argv[1]).read()
for m in re.finditer(r'\\$\\{[A-Z0-9_]+:\\?([^}]*)\\}', t):
    assert ': ' not in m.group(1) and ' - ' not in m.group(1), m.group(1)
    assert 'fehlt' in m.group(1) or 'nicht gesetzt' in m.group(1), m.group(1)
" "$f"
done

# docker itself must show the German text (client-side compose interpolation, no daemon needed); a " - " or ": " in the text broke the real run
if [ -n "$REAL_DOCKER" ] && "$REAL_DOCKER" stack config --help >/dev/null 2>&1; then
  out="$(cd "$DIR" && env -u DB_HOST "$REAL_DOCKER" stack config -c stack.yaml 2>&1)"; rc=$?
  check "stack config: missing DB_HOST shows the German text from stack.yaml" bash -c "[ $rc -ne 0 ] && grep -q 'Einrichtung unvollständig, DB_HOST fehlt. Zuerst deploy/swarm/setup.sh ausführen' <<< \"\$1\"" _ "$out"
  out="$(cd "$DIR" && DB_HOST=db.example "$REAL_DOCKER" stack config -c stack.yaml 2>&1)"; rc=$?
  check "stack config: with DB_HOST the host is the value, not the message" bash -c "[ $rc -eq 0 ] && grep -q 'DB_HOST: db.example' <<< \"\$1\"" _ "$out"
  out="$(cd "$DIR" && DB_HOST=db.example MAIL_ENABLED=true env -u SMTP_HOST "$REAL_DOCKER" stack config -c stack.yaml -c stack.mail.yaml 2>&1)"; rc=$?
  check "stack config: a missing SMTP value shows the German text from stack.mail.yaml" bash -c "[ $rc -ne 0 ] && grep -q -E 'Einrichtung unvollständig, (SMTP_[A-Z]+|MAIL_FROM) fehlt. Zuerst deploy/swarm/setup.sh' <<< \"\$1\"" _ "$out"
fi

# ------------------------------------------------------------- 6. setup.sh: random keys without asking, secrets typed in
fresh
rm -f "$ENVF"
ANS="$WORK/answers"
cat > "$ANS" <<EOF
PUBLIC_DOMAIN=todo.example.org
DB_HOST=db.prod.internal
DB_PASSWORD=$PW1
EOF
out="$(cd "$DIR" && $TMO ./setup.sh --env-file "$ENVF" --answers-file "$ANS" --non-interactive --tag sha-abc1234 --skip-checks --no-deploy --yes 2>&1)"; rc=$?
check "setup: fresh non-interactive run succeeds" test "$rc" = 0
check "setup: DB password from the answers lands in the secret" test "$(sec todo_db_password)" = "$PW1"
check "setup: bootstrap token is random (64 hex)" bash -c "[[ \"\$(cat '$WORK/secrets/todo_bootstrap_token')\" =~ ^[0-9a-f]{64}\$ ]]"
check "setup: settings key is created without being asked (44 base64)" bash -c "[[ \"\$(cat '$WORK/secrets/todo_settings_key')\" =~ ^[A-Za-z0-9+/]{43}=\$ ]]"
check "setup: env file enables the settings key and names the secret" bash -c "grep -qx 'SETTINGS_KEY_ENABLED=true' '$ENVF' && grep -qx 'SETTINGS_KEY_SECRET=todo_settings_key' '$ENVF'"
check "setup: no secret value in the env file" bash -c "! grep -qF -e '$PW1' -e \"\$(cat '$WORK/secrets/todo_bootstrap_token')\" '$ENVF'"
check "setup: the new env file counts as complete" bash -c "cd '$DIR' && . ./secrets.sh && env_incomplete_report '$ENVF'"
before="$(cat "$WORK/secrets/todo_settings_key")"
out2="$(cd "$DIR" && $TMO ./setup.sh --env-file "$ENVF" --non-interactive --tag sha-abc1234 --skip-checks --no-deploy --yes 2>&1)"; rc=$?
check "setup: a re-run keeps every secret unchanged" bash -c "[ $rc -eq 0 ] && [ \"\$(cat '$WORK/secrets/todo_settings_key')\" = '$before' ] && [ \"\$(cat '$WORK/secrets/todo_db_password')\" = '$PW1' ]"

# Karte C880CA18: lines setup.sh does not ask for survive a re-run, also one the operator added by hand.
printf '%s\n' OPENAI_TTS_ENABLED=true ANTHROPIC_KEY_SECRET=todo_anthropic_key VOICE_MONTHLY_LIMIT_EUR=25 \
  OPENAI_TTS_VOICE=marin MEINE_EIGENE_ZEILE=hallo OPENAI_KEY_SECRET=todo_openai_key ANTHROPIC_KEY_ENABLED=true \
  '# Hinweis des Betreibers' 'export LEGACY_X=1' 'lower_key=1' 'export MAIL_ENABLED=true' >> "$ENVF"
out2="$(cd "$DIR" && $TMO ./setup.sh --env-file "$ENVF" --non-interactive --tag sha-abc1234 --skip-checks --no-deploy --yes 2>&1)"; rc=$?
check "setup: a second run keeps OPENAI_TTS_ENABLED, ANTHROPIC_KEY_SECRET, VOICE_MONTHLY_LIMIT_EUR and a hand-added line" bash -c "[ $rc -eq 0 ] && grep -qx 'OPENAI_TTS_ENABLED=true' '$ENVF' && grep -qx 'ANTHROPIC_KEY_SECRET=todo_anthropic_key' '$ENVF' && grep -qx 'VOICE_MONTHLY_LIMIT_EUR=25' '$ENVF' && grep -qx 'OPENAI_TTS_VOICE=marin' '$ENVF' && grep -qx 'MEINE_EIGENE_ZEILE=hallo' '$ENVF'"
check "setup: OPENAI_KEY_SECRET and ANTHROPIC_KEY_ENABLED survive too" bash -c "grep -qx 'OPENAI_KEY_SECRET=todo_openai_key' '$ENVF' && grep -qx 'ANTHROPIC_KEY_ENABLED=true' '$ENVF'"
check "setup: comment, export line and lower-case key survive" bash -c "grep -qx '# Hinweis des Betreibers' '$ENVF' && grep -qx 'export LEGACY_X=1' '$ENVF' && grep -qx 'lower_key=1' '$ENVF'"
check "setup: a line it drops on purpose is named" bash -c "grep -q 'Nicht übernommen.*MAIL_ENABLED' <<< \"\$1\"" _ "$out2"
out2="$(cd "$DIR" && $TMO ./setup.sh --env-file "$ENVF" --non-interactive --tag sha-abc1234 --skip-checks --no-deploy --yes 2>&1)"; rc=$?
check "setup: a third run does not duplicate kept lines" bash -c "[ $rc -eq 0 ] && [ \"\$(grep -c '^OPENAI_TTS_ENABLED=' '$ENVF')\" = 1 ] && [ \"\$(grep -c '^TODO_STACK=' '$ENVF')\" = 1 ] && [ \"\$(grep -c '^# Hinweis' '$ENVF')\" = 1 ] && [ \"\$(grep -c '^# Generated by' '$ENVF')\" = 1 ]"

# half env file: setup adopts what is there and tells in German what is missing
printf 'TODO_STACK=todo\nDB_USER=todo\n' > "$HALF"
out="$(cd "$DIR" && $TMO ./setup.sh --env-file "$HALF" --non-interactive --tag sha-abc1234 --skip-checks --no-deploy --yes 2>&1)"; rc=$?
check "setup: half env file in non-interactive mode names the missing value in German" bash -c "[ $rc -ne 0 ] && grep -q 'DB_HOST' <<< \"\$1\" && ! grep -q 'parameter' <<< \"\$1\"" _ "$out"
cat > "$ANS" <<EOF
DB_HOST=db.prod.internal
DB_PASSWORD=$PW1
EOF
rm -rf "$WORK/secrets"; mkdir -p "$WORK/secrets"
out="$(cd "$DIR" && $TMO ./setup.sh --env-file "$HALF" --answers-file "$ANS" --non-interactive --tag sha-abc1234 --skip-checks --no-deploy --yes 2>&1)"; rc=$?
check "setup: half env file plus answers is completed, existing values are kept" bash -c "[ $rc -eq 0 ] && grep -qx 'DB_USER=todo' '$HALF' && grep -qx 'DB_HOST=db.prod.internal' '$HALF'"

# push key (.p8): pasted or given as text, never as a path question
P8="$WORK/AuthKey.p8"; printf -- '-----BEGIN PRIVATE KEY-----\nMIGTAgEAMBMGByqGSM49\nAgEGCCqGSM49AwEHBHkw\n-----END PRIVATE KEY-----\n' > "$P8"
check ".env.example: no file path is asked for (only the text of a key)" bash -c "! grep -qiE 'file path|Dateipfad|Pfad der' '$ROOT/.env.example'"
check "setup: no question for a .p8 path and no APNS_KEY_SOURCE any more" bash -c "! grep -q -e 'Pfad der .p8' -e 'APNS_KEY_SOURCE' '$DIR/setup.sh'"
fresh; rm -f "$ENVF"
cat > "$ANS" <<EOF
PUBLIC_DOMAIN=todo.example.org
DB_HOST=db.prod.internal
DB_PASSWORD=$PW1
APNS_ENABLED=true
APNS_KEY_ID=ABCDE12345
APNS_TEAM_ID=TEAM123456
APNS_TOPIC=de.example.todo
APNS_ENVIRONMENT=production
APNS_KEY_FILE=$P8
EOF
out="$(cd "$DIR" && $TMO ./setup.sh --env-file "$ENVF" --answers-file "$ANS" --non-interactive --tag sha-abc1234 --skip-checks --no-deploy --yes 2>&1)"; rc=$?
check "setup: the .p8 text becomes the Swarm secret todo_apns_key (exit 0)" bash -c "[ $rc -eq 0 ] && grep -q 'BEGIN PRIVATE KEY' '$WORK/secrets/todo_apns_key' && grep -q 'MIGTAgEAMBMGByqGSM49' '$WORK/secrets/todo_apns_key'"
check "setup: the .p8 text is neither in the output nor in the env file nor in a docker argument" bash -c "! grep -qF 'MIGTAgEAMBMGByqGSM49' <<< \"\$1\" && ! grep -rqF 'MIGTAgEAMBMGByqGSM49' '$WORK/envdir' && ! grep -qF 'MIGTAgEAMBMGByqGSM49' '$WORK/log.docker'" _ "$out"
printf 'not a key\n' > "$WORK/bad.p8"; fresh; rm -f "$ENVF"; rm -rf "$WORK/secrets"; mkdir -p "$WORK/secrets"
sed -i.x "s#^APNS_KEY_FILE=.*#APNS_KEY_FILE=$WORK/bad.p8#" "$ANS"; rm -f "$ANS.x"
out="$(cd "$DIR" && $TMO ./setup.sh --env-file "$ENVF" --answers-file "$ANS" --non-interactive --tag sha-abc1234 --skip-checks --no-deploy --yes 2>&1)"; rc=$?
check "setup: a text that is no .p8 key is refused, no push secret created" bash -c "[ $rc -ne 0 ] && [ ! -f '$WORK/secrets/todo_apns_key' ]"
# interactive paste: extract paste_pem and feed it a pasted key (ends at EOF)
out="$(bash -c "$(sed -n '/^read_pem_input() {/,/^}/p' "$DIR/secrets.sh"); $(sed -n '/^paste_pem() {/,/^}/p' "$DIR/setup.sh"); paste_pem 'Der .p8-Schlüssel' </dev/stdin; printf '%s' \"\$SECRET_VALUE\"" < "$P8" 2>/dev/null)"
check "setup: pasting the .p8 text (Strg-D) yields the whole key" bash -c "grep -q 'BEGIN PRIVATE KEY' <<< \"\$1\" && grep -q 'END PRIVATE KEY' <<< \"\$1\" && grep -q 'MIGTAgEAMBMGByqGSM49' <<< \"\$1\"" _ "$out"

echo
echo "$((total - fail))/$total passed"
[ "$fail" = 0 ]

#!/usr/bin/env bash
# Test im ECHTEN Terminal (tmux + echtes whiptail): ein Schluessel in GitHub-Groesse (RSA 2048, 27 Zeilen) wird im Menue
# deploy/swarm/settings.sh (Geheimnis > GITHUB_APP_PRIVATE_KEY) eingefuegt. Keine Zeile des Schluessels darf auf dem Bildschirm oder im
# Scrollback stehen (waehrend und nach der Eingabe), und das Secret muss Byte fuer Byte stimmen. Docker ist eine Attrappe (Secrets = Dateien).
# Faelle: schnell (ein Block), langsam (Zeile fuer Zeile), stockend (Bloecke mit Pausen), mit zusaetzlichem Strg-D, ohne Schlussumbruch
# (geht ohne Tastendruck weiter), eine unvollstaendige Eingabe (genau ein Strg-D), und die Ablehnung eines falschen Textes (zurueck in die Geheimnis-Liste, Auswahl bleibt).
# Aufruf: scripts/test-secrets-tty.sh [Versuche je Fall, Standard 6]   (braucht tmux, whiptail, openssl, bash 4.4+)
set -uo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; SRC="$ROOT/deploy/swarm"; N="${1:-6}"
for t in tmux whiptail openssl; do command -v "$t" >/dev/null 2>&1 || { echo "SKIP $t fehlt"; exit 0; }; done
LOC="$(locale -a 2>/dev/null | grep -iE '^(de_DE|en_US|C)\.utf-?8$' | head -1)"; LOC="${LOC:-C.UTF-8}"
BASH_BIN="$(command -v bash)"; [ -x /opt/homebrew/bin/bash ] && BASH_BIN=/opt/homebrew/bin/bash
WORK="$(mktemp -d)"; SESS="tty$$"; trap 'tmux kill-session -t "$SESS" 2>/dev/null; rm -rf "$WORK"' EXIT
DIR="$WORK/repo/deploy/swarm"; mkdir -p "$DIR" "$WORK/repo/scripts" "$WORK/bin" "$WORK/secrets" "$WORK/envdir"
cp "$SRC"/settings.sh "$SRC"/secrets.sh "$SRC"/config-registry.tsv "$SRC"/config-extra.tsv "$SRC"/placement.sh "$SRC"/stack*.yaml "$DIR/"
cp "$ROOT/.env.example" "$WORK/repo/.env.example"
[ -f "$SRC/config-help.tsv" ] && cp "$SRC/config-help.tsv" "$DIR/"
printf '#!/usr/bin/env bash\nexit 0\n' > "$DIR/update.sh"; cp "$DIR/update.sh" "$WORK/repo/scripts/swarm-deploy.sh"; chmod +x "$DIR"/*.sh "$WORK/repo/scripts/swarm-deploy.sh"
cat > "$WORK/bin/docker" <<'DEOF'
#!/usr/bin/env bash
case "$1 $2" in
  "info --format") echo true; exit 0 ;;
  "secret inspect") [ -f "$STUB_SECRETS_DIR/$3" ] && { echo '[{"ID":"x"}]'; exit 0; }; echo "no such secret" >&2; exit 1 ;;
  "secret create") [ ! -f "$STUB_SECRETS_DIR/$3" ] || exit 1; cat > "$STUB_SECRETS_DIR/$3"; echo "id-$3"; exit 0 ;;
esac
exit 1
DEOF
chmod +x "$WORK/bin/docker"
fail=0; total=0
check() { local name="$1"; shift; total=$((total + 1)); if "$@" >/dev/null 2>&1; then echo "ok   $name"; else echo "FAIL $name"; fail=$((fail + 1)); fi; }

# Der Schluessel: echtes RSA 2048 wie von GitHub (PKCS#1, 27 Zeilen), nur fuer diesen Test erzeugt.
PEM="$WORK/key.pem"
openssl genrsa -traditional 2048 > "$PEM" 2>/dev/null || openssl genrsa 2048 > "$PEM" 2>/dev/null
head -1 "$PEM" | grep -q 'BEGIN RSA PRIVATE KEY' || { echo "FAIL Testschluessel nicht erzeugt"; exit 1; }
[ "$(wc -l < "$PEM" | tr -d ' ')" -ge 26 ] || { echo "FAIL Testschluessel hat nur $(wc -l < "$PEM") Zeilen"; exit 1; }
echo "Schluessel: $(wc -l < "$PEM" | tr -d ' ') Zeilen, $(wc -c < "$PEM" | tr -d ' ') Byte"

fresh() {
  rm -rf "$WORK/secrets" "$WORK/envdir"; mkdir -p "$WORK/secrets" "$WORK/envdir"
  cat > "$WORK/envdir/stack.env" <<'EOF'
TODO_STACK=todo
TODO_IMAGE_TAG=sha-abc1234
RP_ID=todo.example.org
RP_ORIGIN=https://todo.example.org
DB_HOST=db.prod.internal
DB_NAME=todo
DB_USER=todo
DB_PORT=3306
BACKEND_PORT=38080
BACKEND_REPLICAS=3
EOF
  chmod 600 "$WORK/envdir/stack.env"
}
# MITSCHRIFT=<Verzeichnis>: Bildschirm (sichtbar) und Scrollback-Zaehlung je Schritt als Textdatei ablegen (fuer docs/belege)
snap() { [ -n "${MITSCHRIFT:-}" ] || return 0; mkdir -p "$MITSCHRIFT"; tmux capture-pane -p -t "$SESS" > "$MITSCHRIFT/$1.txt"; tmux capture-pane -p -J -S -50000 -t "$SESS" > "$MITSCHRIFT/$1.scroll.txt"; }
screen() { tmux capture-pane -p -J -t "$SESS" -S -50000; }
wait_for() { local i; for i in $(seq 1 100); do screen | grep -qF -- "$1" && return 0; sleep 0.1; done; return 1; }
start() {
  tmux kill-session -t "$SESS" 2>/dev/null
  tmux new-session -d -s "$SESS" -x 100 -y 40 -c "$DIR" \
    "env PATH='$WORK/bin:$PATH' STUB_SECRETS_DIR='$WORK/secrets' LC_ALL=$LOC TERM=xterm-256color '$BASH_BIN' ./settings.sh --env '$WORK/envdir/stack.env'; echo ENDE-RC=\$?; sleep 30"
  tmux set-option -t "$SESS" history-limit 50000 >/dev/null
  wait_for "Geheimnis" || return 1
  tmux send-keys -t "$SESS" Enter; wait_for "GITHUB_APP_PRIVATE_KEY" || return 1
  tmux send-keys -t "$SESS" Down Down Down Down Down; sleep 0.3; tmux send-keys -t "$SESS" Enter
  wait_for "Den Schlüssel jetzt einfügen"
}
paste_text() { # Modus Datei. Es wird genau der Dateiinhalt geschickt: endet die Datei ohne Zeilenumbruch, folgt auch kein Enter.
  local mode="$1" f="$2" line n=0
  if [ "$mode" = schnell ]; then tmux load-buffer -b k "$f"; tmux paste-buffer -b k -t "$SESS"; return; fi
  while IFS= read -r line; do
    tmux send-keys -t "$SESS" -l -- "$line"; tmux send-keys -t "$SESS" Enter; n=$((n + 1))
    if [ "$mode" = langsam ]; then sleep 0.05; elif [ $((n % 7)) -eq 0 ]; then sleep 0.6; fi
  done < "$f"
  [ -z "$line" ] || tmux send-keys -t "$SESS" -l -- "$line"
}
# Zeilen des Schluessels (mind. 20 Zeichen) auf dem Bildschirm samt Scrollback? Ausgabe: Anzahl
leaks() {
  local scr c=0 l; scr="$(screen)"
  while IFS= read -r l; do [ "${#l}" -ge 20 ] || continue; if grep -qF -- "$l" <<< "$scr"; then c=$((c + 1)); [ -z "${LEAKDEBUG:-}" ] || echo "     sichtbar: ${l:0:12}... in: $(grep -F -- "$l" <<< "$scr" | head -1 | cut -c1-60)" >&2; fi; done < "$PEM"
  echo "$c"
}
run_case() { # Name Modus Datei [Abschluss: ctrl-d|none]. none = nach dem Einfuegen wird KEINE Taste geschickt.
  local name="$1" mode="$2" f="$3" end="${4:-none}" i ok=0 bad=0 seen=0 vis same
  for i in $(seq 1 "$N"); do
    fresh
    if ! start; then echo "FAIL $name #$i: Eingabeaufforderung nicht erreicht"; screen | tail -15; bad=$((bad + 1)); continue; fi
    [ "$i" != 1 ] || snap "$mode-$end-1-aufforderung"
    paste_text "$mode" "$f"; sleep 0.8
    [ "$i" != 1 ] || snap "$mode-$end-2-nach-einfuegen"
    vis="$(leaks)"
    [ "$end" != ctrl-d ] || tmux send-keys -t "$SESS" C-d
    wait_for "angelegt" || true
    [ "$i" != 1 ] || snap "$mode-$end-3-ergebnis"
    sleep 0.5; vis=$((vis + $(leaks)))
    same=nein; cmp -s "$WORK/secrets/todo_github_app_key" "$PEM" && same=ja
    tmux send-keys -t "$SESS" Enter; sleep 0.5; vis=$((vis + $(leaks)))
    [ "$i" != 1 ] || snap "$mode-$end-4-danach"
    if [ "$vis" -eq 0 ] && [ "$same" = ja ]; then ok=$((ok + 1)); else bad=$((bad + 1)); seen=$((seen + vis))
      echo "     Versuch $i: sichtbare Schluesselzeilen=$vis, Secret gleich=$same"; fi
  done
  total=$((total + 1))
  if [ "$bad" -eq 0 ]; then echo "ok   $name: $ok von $N Versuchen ohne sichtbare Zeile, Secret Byte fuer Byte gleich"
  else echo "FAIL $name: $bad von $N Versuchen verletzt (sichtbare Zeilen gesamt: $seen)"; fail=$((fail + 1)); fi
}

run_case "schnell eingefuegt (ein Block)"                       schnell  "$PEM" none
run_case "langsam eingefuegt (Zeile fuer Zeile)"                langsam  "$PEM" none
run_case "stockend eingefuegt (Bloecke mit Pausen)"             stockend "$PEM" none
run_case "schnell, danach zusaetzlich Strg-D"                   schnell  "$PEM" ctrl-d
printf '%s' "$(cat "$PEM")" > "$WORK/ohne-umbruch.pem"
run_case "ohne Schlussumbruch (ein Block), keine Taste noetig"    schnell  "$WORK/ohne-umbruch.pem" none
run_case "ohne Schlussumbruch (Zeile fuer Zeile), keine Taste"   langsam  "$WORK/ohne-umbruch.pem" none

# Unvollstaendige Eingabe (END-Zeile fehlt, letzte Zeile ohne Umbruch): GENAU EIN Strg-D beendet sie, sonst wird keine Taste geschickt
printf '%s' "$(sed '$d' "$PEM")" > "$WORK/ohne-end.pem"; ok=0
for i in $(seq 1 "$N"); do
  fresh; start; paste_text schnell "$WORK/ohne-end.pem"; sleep 0.8; vis="$(leaks)"
  tmux send-keys -t "$SESS" C-d
  if wait_for "kein privater Schlüssel" && [ $((vis + $(leaks))) -eq 0 ] && [ -z "$(ls "$WORK/secrets")" ]; then ok=$((ok + 1)); fi
  [ "$i" != 1 ] || snap ein-strg-d
done
check "ohne END-Zeile: genau ein Strg-D beendet die Eingabe ($ok von $N), nichts angelegt, nichts sichtbar"  [ "$ok" -eq "$N" ]

# Ablehnung: falscher Text -> Meldung, danach wieder die Geheimnis-Liste (nicht das Hauptmenue), Auswahl auf dem bearbeiteten Eintrag
fresh; printf 'das ist kein Schluessel\nnur Text\n' > "$WORK/falsch.txt"
start; paste_text schnell "$WORK/falsch.txt"; tmux send-keys -t "$SESS" C-d
wait_for "kein privater Schlüssel"; sleep 0.3; snap abgelehnt-meldung; tmux send-keys -t "$SESS" Enter; sleep 1
snap abgelehnt-danach
scr="$(tmux capture-pane -p -t "$SESS")"
check "falscher Text: nichts angelegt"                          bash -c "[ -z \"\$(ls '$WORK/secrets')\" ]"
check "falscher Text: danach wieder die Geheimnis-Liste"        grep -q 'Welches Geheimnis' <<< "$scr"
tmux send-keys -t "$SESS" Enter; sleep 1
check "Auswahl bleibt auf GITHUB_APP_PRIVATE_KEY"               bash -c "tmux capture-pane -p -t '$SESS' | grep -q 'Den Schlüssel jetzt einfügen'"

# Hinweis nach dem DB-Passwort beim ERSTEN Anlegen (100x40): der letzte Satz "Danach sofort anwenden." muss im Fenster stehen
fresh; tmux kill-session -t "$SESS" 2>/dev/null
tmux new-session -d -s "$SESS" -x 100 -y 40 -c "$DIR" \
  "env PATH='$WORK/bin:$PATH' STUB_SECRETS_DIR='$WORK/secrets' LC_ALL=$LOC TERM=xterm-256color '$BASH_BIN' ./settings.sh --env '$WORK/envdir/stack.env'; sleep 30"
wait_for "Geheimnis"; tmux send-keys -t "$SESS" Enter; wait_for "DB_PASSWORD"; tmux send-keys -t "$SESS" Enter
wait_for "eingeben (wird nicht angezeigt)"; tmux send-keys -t "$SESS" -l 'Neues-Passwort-4711'; tmux send-keys -t "$SESS" Enter
sleep 0.6; tmux send-keys -t "$SESS" -l 'Neues-Passwort-4711'; tmux send-keys -t "$SESS" Enter
wait_for "ALTER USER"; sleep 0.5; snap db-hinweis-erstes-anlegen; scr="$(tmux capture-pane -p -t "$SESS")"
check "DB-Passwort (erstes Anlegen, 100x40): Hinweis endet mit 'sofort anwenden.' im Fenster"  grep -q 'sofort anwenden\.' <<< "$scr"
check "DB-Passwort: der Wert erscheint nicht auf dem Bildschirm"                              bash -c "! tmux capture-pane -p -S -50000 -t '$SESS' | grep -q 'Neues-Passwort-4711'"

# Abbruch und Terminal: stty -g VOR der Eingabe und danach gleich, egal wie die Eingabe endet; nach Strg-C ist Getipptes wieder sichtbar.
# "menue" = echtes settings.sh, "setup" = paste_pem aus setup.sh (liest die Standardeingabe). Die Huelle faengt INT, damit sie weiterlebt.
TB="${TTY_BASH:-$BASH_BIN}"
{ printf '#!/usr/bin/env bash\n. "%s/secrets.sh"\n' "$DIR"; sed -n '/^paste_pem() {/,/^}/p' "$SRC/setup.sh"; printf 'trap "echo ALTER-EXIT-LIEF" EXIT\npaste_pem APNS_KEY\n'; } > "$WORK/setup-paste.sh"
restore_case() { # Ziel(menue|setup) Ende(strg-c|strg-d|erfolg|term)
  local ziel="$1" ende="$2" cmd prompt name
  name="Terminal danach wie vorher: $ziel, $ende"
  fresh; rm -f "$WORK/vor" "$WORK/nach" "$WORK/pid"; tmux kill-session -t "$SESS" 2>/dev/null
  if [ "$ziel" = menue ]; then cmd="'$BASH_BIN' ./settings.sh --env '$WORK/envdir/stack.env'"; prompt="Den Schlüssel jetzt einfügen"
  else cmd="'$TB' '$WORK/setup-paste.sh'"; prompt="APNS_KEY einfügen"; fi
  printf 'trap : INT\nstty -g > "%s/vor"\n%s\necho ENDE-RC=$?\nstty -g > "%s/nach"\necho FERTIG\ncat >/dev/null\n' "$WORK" "$cmd" "$WORK" > "$WORK/huelle.sh"
  tmux new-session -d -s "$SESS" -x 100 -y 40 -c "$DIR" "env PATH='$WORK/bin:$PATH' STUB_SECRETS_DIR='$WORK/secrets' LC_ALL=$LOC TERM=xterm-256color '$BASH_BIN' '$WORK/huelle.sh'"
  if [ "$ziel" = menue ]; then wait_for "Geheimnis"; tmux send-keys -t "$SESS" Enter; wait_for "GITHUB_APP_PRIVATE_KEY"
    tmux send-keys -t "$SESS" Down Down Down Down Down; sleep 0.3; tmux send-keys -t "$SESS" Enter; fi
  wait_for "$prompt"; sleep 0.3; tmux send-keys -t "$SESS" -l 'halbe Zeile'; sleep 0.3
  case "$ende" in
    strg-c) tmux send-keys -t "$SESS" C-c ;;
    strg-d) tmux send-keys -t "$SESS" C-d ;;
    erfolg) tmux send-keys -t "$SESS" Enter; tmux send-keys -t "$SESS" -l 'END'; tmux send-keys -t "$SESS" Enter ;;
    term) pkill -TERM -P "$(tmux display-message -p -t "$SESS" '#{pane_pid}')" ;;
  esac
  if [ "$ziel" = menue ] && [ "$ende" != strg-c ] && [ "$ende" != term ]; then
    wait_for "kein privater Schlüssel"; tmux send-keys -t "$SESS" Enter; wait_for "Welches Geheimnis"
    local k; for k in 1 2 3 4; do screen | grep -q '^FERTIG' && break; tmux send-keys -t "$SESS" Tab Tab; sleep 0.2; tmux send-keys -t "$SESS" Enter; sleep 0.8; done
  fi
  wait_for FERTIG; sleep 0.3
  tmux send-keys -t "$SESS" -l 'sichtbar-4711'; sleep 0.5; snap "terminal-$ziel-$ende"
  check "$name (stty -g gleich)"            bash -c "[ -s '$WORK/vor' ] && cmp -s '$WORK/vor' '$WORK/nach'"
  check "$name (getippte Zeile sichtbar)"   grep -q 'sichtbar-4711' <<< "$(screen)"
  [ "$ziel" != setup ] || check "$name (vorhandener EXIT-Trap laeuft weiter)" grep -q 'ALTER-EXIT-LIEF' <<< "$(screen)"
}
for z in menue setup; do for e in strg-c term strg-d erfolg; do restore_case "$z" "$e"; done; done

echo "---- $((total - fail)) von $total Pruefungen ok"
[ "$fail" -eq 0 ]

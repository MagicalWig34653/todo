#!/bin/sh
# Waechter (Karte 55363CAD, erweitert um scripts/test-*.sh mit Karte 6F5DEB65): Jedes scripts/*-e2e.sh und jedes scripts/test-*.sh
# muss in einem Workflow (.github/workflows/*.yml) aufgerufen werden oder in scripts/e2e-ausnahmen.txt stehen.
# Die Ausnahmeliste ist eine Zeile je Skript: "<skriptname>: <Begruendung>"; die Begruendung darf nicht leer sein, und ein Eintrag
# fuer ein Skript, das es nicht mehr gibt oder das doch in einem Workflow steht, ist ein Fehler (die Liste soll nicht verrotten).
# Ohne diese Pruefung laufen neue E2E- und Test-Skripte unbemerkt nie.
# Aufruf: scripts/test-e2e-registered.sh   (kein Netz, kein Docker)
set -u
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT" || exit 2
LIST="scripts/e2e-ausnahmen.txt"
fail=0
bad() { echo "FAIL $1"; fail=1; }

for path in scripts/*-e2e.sh scripts/test-*.sh; do
  name="${path#scripts/}"
  in_wf=0
  if grep -qF "scripts/$name" .github/workflows/*.yml; then in_wf=1; fi
  reason=""
  [ -f "$LIST" ] && reason="$(grep -E "^$name:" "$LIST" | head -n 1 | sed -E "s/^$name:[[:space:]]*//")"
  if [ "$in_wf" = 1 ] && [ -n "$reason" ]; then
    bad "$name steht im Workflow UND auf der Ausnahmeliste: Eintrag in $LIST streichen"
  elif [ "$in_wf" = 1 ]; then
    echo "ok   $name (Workflow)"
  elif [ -n "$reason" ]; then
    echo "ok   $name (Ausnahme: $reason)"
  else
    bad "$name laeuft in keinem Workflow und steht nicht mit Begruendung in $LIST"
  fi
done

# Tote Eintraege der Ausnahmeliste
if [ -f "$LIST" ]; then
  for name in $(grep -vE '^[[:space:]]*(#|$)' "$LIST" | sed -E 's/:.*//'); do
    [ -f "scripts/$name" ] || bad "Ausnahme $name hat kein Skript mehr: Eintrag streichen"
  done
fi
exit "$fail"

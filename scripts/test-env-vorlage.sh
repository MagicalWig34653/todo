#!/usr/bin/env bash
# Offline-Test der Env-Vorlage (Karte 7F49288E, Lino 3.12./9.12.): eine Vorlage `.env.example` im Wurzelordner, darin nur, was vor
# dem Start feststehen muss, keine festen Schlüssel; die Skripte lesen und schreiben standardmäßig `.env` im Wurzelordner, eine alte
# `deploy/swarm/stack.env` wird weiter gelesen und mit Warnung gemeldet. Kein Docker, kein Netz.
# Usage: scripts/test-env-vorlage.sh   (bash 4.4+)
set -uo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WORK="$(mktemp -d)"; trap 'rm -rf "$WORK"' EXIT
total=0; fail=0
check() { local name="$1"; shift; total=$((total + 1)); if "$@" >/dev/null 2>&1; then echo "ok   $name"; else echo "FAIL $name"; fail=$((fail + 1)); fi; }

EX="$ROOT/.env.example"
# Gleiche Regel wie tools/regelwerk_pruefen.py (ENV-ZAHL): aktive Schlüssel nur für das, was vor dem Start feststehen muss.
START='(^|_)(PUBLIC_(URL|DOMAIN|ORIGIN)|DB_(HOST|PORT|NAME|USER)|(PROXY_)?NETWORK|STACK(_NAME)?|IMAGE_TAG|BACKUP_COMMAND)$|(^|[^P])_PORT$|^PORT$'
active_keys() { sed -n 's/^[[:space:]]*\([A-Z][A-Z0-9_]*\)=.*/\1/p' "$EX"; }

check "vorlage: .env.example liegt im Wurzelordner" test -f "$EX"
check "vorlage: deploy/swarm/stack.env.example gibt es nicht mehr" test ! -e "$ROOT/deploy/swarm/stack.env.example"
export -f active_keys; export EX START
check "vorlage: aktive Zeilen nur für Werte vor dem Start" bash -c '! active_keys | grep -vE "$START"' 
check "vorlage: keine festen Passwörter oder Schlüssel" bash -c "! grep -E '^[[:space:]]*(export )?[A-Z0-9_]*(PASSWORD|SECRET|TOKEN|_KEY|PRIVATE)[A-Z_]*=[^[:space:]#]' '$EX'"
check "vorlage: Skripte setzen stack.env nicht mehr als Standard" bash -c "! grep -nE '^[^#]*(ENV_FILE|DEFAULT_ENV)=.*stack\\.env' '$ROOT'/deploy/swarm/*.sh"
check "vorlage: .gitignore kennt .env" grep -qx '\.env' "$ROOT/.gitignore"
check "vorlage: Deploy-Branch liefert .env.example mit" grep -q '\.env\.example' "$ROOT/.github/workflows/deploy-branch.yml"

# Baum wie auf dem Server: <repo>/.env.example, <repo>/deploy/swarm/*, <repo>/scripts/*
tree() { local t="$1"; rm -rf "$t"; mkdir -p "$t/deploy/swarm" "$t/scripts" "$t/bin"
  cp "$ROOT"/deploy/swarm/*.sh "$ROOT"/deploy/swarm/*.tsv "$ROOT"/deploy/swarm/stack*.yaml "$t/deploy/swarm/"; cp "$EX" "$t/.env.example" 2>/dev/null
  cp -R "$ROOT/deploy/common" "$t/deploy/common"
  printf '#!/usr/bin/env bash\nexit 0\n' > "$t/scripts/swarm-deploy.sh"; chmod +x "$t/scripts/swarm-deploy.sh"; }
T="$WORK/neu"; tree "$T"
out="$(cd "$T" && bash deploy/swarm/settings.sh --check </dev/null 2>&1)"
check "settings: ohne Datei meldet die Wurzel-.env" bash -c "printf '%s' '$out' | grep -q '$T/.env'"
check "settings: Vorlage aus dem Wurzelordner gelesen (kein Vorlagenfehler)" bash -c "! printf '%s' '$out' | grep -qiE 'Vorlage.*(fehlt|nicht)'"
out="$(cd "$T" && PATH="$T/bin:$PATH" bash deploy/swarm/update.sh --dry-run --tag sha-x </dev/null 2>&1)"
check "update: ohne Datei nennt .env im Wurzelordner und setup.sh" bash -c "printf '%s' '$out' | grep -q '\.env' && printf '%s' '$out' | grep -q 'setup.sh'"

# Bestand: alte deploy/swarm/stack.env wird gelesen und gemeldet
L="$WORK/alt"; tree "$L"
printf '%s\n' "DB_HOST=db" "DB_NAME=todo" "DB_USER=todo" "TODO_IMAGE_TAG=sha-old" > "$L/deploy/swarm/stack.env"; chmod 600 "$L/deploy/swarm/stack.env"
out="$(cd "$L" && bash deploy/swarm/settings.sh --check </dev/null 2>&1)"
check "bestand: settings liest die alte stack.env" bash -c "printf '%s' '$out' | grep -q 'stack.env'"
check "bestand: Warnung mit Umzugsbefehl" bash -c "printf '%s' '$out' | grep -qi 'alte env-datei' && printf '%s' '$out' | grep -q 'mv '"
echo "---"; echo "$((total - fail))/$total"; [ "$fail" = 0 ]

#!/usr/bin/env bash
# Automatisches Update (Karte A7695A4A): läuft per Cron und tut nichts, solange AUTO_UPDATE nicht "on" ist (Standard: off).
# Der Cron-Eintrag kommt aus `settings.sh --auto-update cron-install`; Agenten schalten das nie auf einem Server ein.
#
# Ablauf:
#   1. Einstellungen aus der Env-Datei lesen (AUTO_UPDATE, AUTO_UPDATE_CHANNEL). Aus: Ende ohne Aktion.
#   2. Vorschau: update.sh --dry-run. Nichts Neues: Ende.
#   3. Breaking Changes in der Vorschau ("- Breaking: ..."), oder gar keine lesbare Änderungsliste im Image: nur melden (Cron-Mail
#      oder Log), kein Update, Ende mit Code 3 (nicht 0, es ist kein Erfolg) und eine Hinweisdatei <Env-Datei>.pending, die
#      settings.sh --auto-update status als „Zurückgehalten“ zeigt. Sie verschwindet, sobald nichts mehr zurückgehalten wird.
#   4. Datenbank-Sicherung (scripts/backup-db.sh); scheitert sie, gibt es kein Update.
#   5. update.sh --yes (mit Deploy-Sperre, Migration und Rollout wie von Hand).
#   6. Health-Check GET /health/ready (AUTO_UPDATE_HEALTH_TRIES Versuche, je AUTO_UPDATE_HEALTH_WAIT Sekunden Abstand).
#   7. Scheitert Schritt 5 oder 6: Rollback auf den vorherigen Tag (update.sh --tag <alt> --yes --force). Die Datenbank-Sicherung
#      aus Schritt 4 bleibt liegen; eine bereits gelaufene Migration wird nicht zurückgedreht (docs/BETRIEB.md).
#
# Übernahme in ein anderes Projekt (3-5 Zeilen):
#   1. auto-update.sh und lib-ui.sh neben das update.sh des Projekts kopieren (update.sh braucht --dry-run, --yes, --plain,
#      --channel, --tag, --force und gibt bei unbekannter Änderungsliste „keine Änderungsliste“ aus).
#   2. Den Block „Projektwerte“ unten anpassen (Tag-Variable, URL-Variablen, Health-Pfad, Sicherungsbefehl) oder dieselben
#      Werte als AUTO_UPDATE_TAG_VAR, AUTO_UPDATE_URL_VAR, AUTO_UPDATE_HEALTH_PATH in die Env-Datei schreiben.
#   3. Cron-Eintrag aus dem Einstellungsskript des Projekts schreiben (Vorlage: settings.sh, Block „Automatische Updates“,
#      Name über AUTO_UPDATE_NAME); die Schlüssel AUTO_UPDATE/-_CHANNEL/-_FREQUENCY/-_HOUR in die Einstellungstabelle aufnehmen.
#   4. Test kopieren und anpassen: scripts/test-auto-update.sh (Attrappen für update.sh, Sicherung und curl, kein Netz).
#   5. Standard bleibt aus; eingeschaltet wird nur von Hand (AUTO_UPDATE=on), nie von einem Agenten.
# Ende Übernahme
#
# Aufruf: deploy/swarm/auto-update.sh [--env-file DATEI] [--dry-run]
#   --env-file DATEI  Env-Datei (Standard: ./.env, sonst stack.env neben diesem Skript)
#   --dry-run         nur die Vorschau, nichts ändern
# Env-Datei (optional): AUTO_UPDATE_TAG_VAR, AUTO_UPDATE_URL_VAR, AUTO_UPDATE_HEALTH_PATH.
# Testhaken: AUTO_UPDATE_HEALTH_TRIES (Standard 10), AUTO_UPDATE_HEALTH_WAIT (Standard 6), AUTO_UPDATE_BACKUP_CMD.
set -uo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
# Projektwerte (bei Übernahme anpassen)
DEFAULT_TAG_VAR=TODO_IMAGE_TAG
DEFAULT_URL_VARS="PUBLIC_BASE_URL RP_ORIGIN"
DEFAULT_HEALTH_PATH=/health/ready
DEFAULT_BACKUP_CMD="$SCRIPT_DIR/../../scripts/backup-db.sh"
# Ende Projektwerte
# shellcheck source=lib-ui.sh
. "$SCRIPT_DIR/lib-ui.sh"
ui_init
ENV_FILE=""; DRY=0
while [ $# -gt 0 ]; do
  case "$1" in
    --env-file) ENV_FILE="${2:?--env-file braucht einen Pfad}"; shift 2 ;;
    --dry-run) DRY=1; shift ;;
    -h|--help) sed -n '2,32p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) echo "Unbekannte Option: $1 (siehe --help)" >&2; exit 64 ;;
  esac
done
if [ -z "$ENV_FILE" ]; then
  if [ -f ./.env ]; then ENV_FILE=./.env; elif [ -f "$SCRIPT_DIR/stack.env" ]; then ENV_FILE="$SCRIPT_DIR/stack.env"; fi
fi
say() { printf '[auto-update %s] %s\n' "$(date '+%F %T')" "$*"; }
fatal() { printf '%s\n' "$(ui_err "[auto-update $(date '+%F %T')] $*")" >&2; exit 1; }
[ -n "$ENV_FILE" ] && [ -f "$ENV_FILE" ] || { say "Keine Env-Datei gefunden; nichts zu tun."; exit 0; }
envval() { sed -n "s/^$1=//p" "$ENV_FILE" | tail -n 1 | tr -d "\"'"; }

if [ "$(envval AUTO_UPDATE)" != on ]; then say "Automatische Updates sind aus (AUTO_UPDATE steht nicht auf on); nichts zu tun."; exit 0; fi
CHANNEL="$(envval AUTO_UPDATE_CHANNEL)"; CHANNEL="${CHANNEL:-edge}"
TAG_VAR="$(envval AUTO_UPDATE_TAG_VAR)"; TAG_VAR="${TAG_VAR:-$DEFAULT_TAG_VAR}"
PREV_TAG="$(envval "$TAG_VAR")"; PREV_TAG="${PREV_TAG:-latest}"
URL_VARS="$(envval AUTO_UPDATE_URL_VAR)"; URL_VARS="${URL_VARS:-$DEFAULT_URL_VARS}"
BASE_URL=""; for v in $URL_VARS; do BASE_URL="$(envval "$v")"; [ -z "$BASE_URL" ] || break; done
HEALTH_PATH="$(envval AUTO_UPDATE_HEALTH_PATH)"; HEALTH_PATH="${HEALTH_PATH:-$DEFAULT_HEALTH_PATH}"
PENDING="$ENV_FILE.pending"
UPDATE="$SCRIPT_DIR/update.sh"
BACKUP_CMD="${AUTO_UPDATE_BACKUP_CMD:-$DEFAULT_BACKUP_CMD}"

preview="$("$UPDATE" --env-file "$ENV_FILE" --channel "$CHANNEL" --dry-run --plain 2>&1)" || { printf '%s\n' "$preview"; fatal "Vorschau fehlgeschlagen; es wurde nichts geändert."; }
if grep -qE 'Already on the newest tag|läuft bereits mit' <<<"$preview"; then rm -f "$PENDING"; say "Stand ist aktuell (Kanal ${CHANNEL}); nichts zu tun."; exit 0; fi
hold() { # Grund, Zeilen für die Hinweisdatei: zurückgehalten ist kein Erfolg (Code 3)
  printf '%s\n' "$preview" | ui_changes
  say "$(ui_alert "$1") Bitte von Hand aktualisieren (update.sh), nachdem die Hinweise oben gelesen sind."
  { printf '%s\n' "$2"; grep -iE '^[[:space:]]*- breaking:' <<<"$preview" || true; } > "$PENDING" 2>/dev/null || true
  exit 3
}
if grep -qE '^[[:space:]]*- [Bb][Rr][Ee][Aa][Kk][Ii][Nn][Gg]:' <<<"$preview"; then
  hold "Breaking Changes in der neuen Version: nicht automatisch aktualisiert." "Breaking Changes in der neuen Version ($(date '+%F %T'))"
fi
if grep -qE 'keine Änderungsliste' <<<"$preview" || ! grep -qE '^[[:space:]]*- ' <<<"$preview"; then
  hold "Keine lesbare Änderungsliste im Image (Breaking Changes nicht prüfbar): nicht automatisch aktualisiert." "Änderungsliste fehlte, Breaking nicht prüfbar ($(date '+%F %T'))"
fi
if [ "$DRY" = 1 ]; then printf '%s\n' "$preview" | ui_changes; say "Dry run: es würde gesichert, aktualisiert und geprüft."; exit 0; fi

say "Neues Update im Kanal ${CHANNEL} (vorher ${PREV_TAG}); sichere die Datenbank."
"$BACKUP_CMD" || fatal "Sicherung fehlgeschlagen; kein Update. Stand bleibt ${PREV_TAG}."

rollback() { # Grund
  say "$(ui_alert "$1") Rollback auf ${PREV_TAG}."
  if "$UPDATE" --env-file "$ENV_FILE" --tag "$PREV_TAG" --yes --force --plain; then
    fatal "$1 Rollback auf ${PREV_TAG} ist gelaufen; bitte prüfen (die Datenbank-Sicherung liegt bereit)."
  fi
  fatal "$1 Rollback fehlgeschlagen; der Stack kann in einem gemischten Stand sein. Von Hand prüfen: update.sh --tag ${PREV_TAG} --force."
}

if ! "$UPDATE" --env-file "$ENV_FILE" --channel "$CHANNEL" --yes --plain; then rollback "Update fehlgeschlagen."; fi

if [ -n "$BASE_URL" ]; then
  tries="${AUTO_UPDATE_HEALTH_TRIES:-10}"; wait_s="${AUTO_UPDATE_HEALTH_WAIT:-6}"; healthy=0
  while [ "$tries" -gt 0 ]; do
    if curl -fsS "${BASE_URL%/}${HEALTH_PATH}" >/dev/null 2>&1; then healthy=1; break; fi
    tries=$((tries - 1)); [ "$tries" -le 0 ] || sleep "$wait_s"
  done
  [ "$healthy" = 1 ] || rollback "Health-Check fehlgeschlagen (${BASE_URL%/}${HEALTH_PATH})."
else
  say "Keine URL gesetzt (${URL_VARS}); Health-Check übersprungen."
fi
rm -f "$PENDING"
say "$(ui_ok "Automatisches Update fertig (Kanal ${CHANNEL}).")"

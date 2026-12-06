#!/usr/bin/env bash
# Automatisches Update (Karte A7695A4A): läuft per Cron und tut nichts, solange AUTO_UPDATE nicht "on" ist (Standard: off).
# Der Cron-Eintrag kommt aus `settings.sh --auto-update cron-install`; Agenten schalten das nie auf einem Server ein.
#
# Ablauf:
#   1. Einstellungen aus der Env-Datei lesen (AUTO_UPDATE, AUTO_UPDATE_CHANNEL). Aus: Ende ohne Aktion.
#   2. Vorschau: update.sh --dry-run. Nichts Neues: Ende.
#   3. Breaking Changes in der Vorschau ("- Breaking: ..."): nur melden (Ausgabe geht per Cron-Mail oder ins Log), kein Update.
#   4. Datenbank-Sicherung (scripts/backup-db.sh); scheitert sie, gibt es kein Update.
#   5. update.sh --yes (mit Deploy-Sperre, Migration und Rollout wie von Hand).
#   6. Health-Check GET /health/ready (AUTO_UPDATE_HEALTH_TRIES Versuche, je AUTO_UPDATE_HEALTH_WAIT Sekunden Abstand).
#   7. Scheitert Schritt 5 oder 6: Rollback auf den vorherigen Tag (update.sh --tag <alt> --yes --force). Die Datenbank-Sicherung
#      aus Schritt 4 bleibt liegen; eine bereits gelaufene Migration wird nicht zurückgedreht (docs/BETRIEB.md).
#
# Aufruf: deploy/swarm/auto-update.sh [--env-file DATEI] [--dry-run]
#   --env-file DATEI  Env-Datei (Standard: ./.env, sonst stack.env neben diesem Skript)
#   --dry-run         nur die Vorschau, nichts ändern
# Testhaken: AUTO_UPDATE_HEALTH_TRIES (Standard 10), AUTO_UPDATE_HEALTH_WAIT (Standard 6), AUTO_UPDATE_BACKUP_CMD.
set -uo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
# shellcheck source=lib-ui.sh
. "$SCRIPT_DIR/lib-ui.sh"
ui_init
ENV_FILE=""; DRY=0
while [ $# -gt 0 ]; do
  case "$1" in
    --env-file) ENV_FILE="${2:?--env-file braucht einen Pfad}"; shift 2 ;;
    --dry-run) DRY=1; shift ;;
    -h|--help) sed -n '2,20p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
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
PREV_TAG="$(envval TODO_IMAGE_TAG)"; PREV_TAG="${PREV_TAG:-latest}"
BASE_URL="$(envval PUBLIC_BASE_URL)"; BASE_URL="${BASE_URL:-$(envval RP_ORIGIN)}"
UPDATE="$SCRIPT_DIR/update.sh"
BACKUP_CMD="${AUTO_UPDATE_BACKUP_CMD:-$SCRIPT_DIR/../../scripts/backup-db.sh}"

preview="$("$UPDATE" --env-file "$ENV_FILE" --channel "$CHANNEL" --dry-run --plain 2>&1)" || { printf '%s\n' "$preview"; fatal "Vorschau fehlgeschlagen; es wurde nichts geändert."; }
if grep -qE 'Already on the newest tag|läuft bereits mit' <<<"$preview"; then say "Stand ist aktuell (Kanal ${CHANNEL}); nichts zu tun."; exit 0; fi
if grep -qE '^[[:space:]]*- [Bb][Rr][Ee][Aa][Kk][Ii][Nn][Gg]:' <<<"$preview"; then
  printf '%s\n' "$preview" | ui_changes
  say "$(ui_alert "Breaking Changes in der neuen Version: nicht automatisch aktualisiert.") Bitte von Hand aktualisieren (update.sh), nachdem die Hinweise oben gelesen sind."
  exit 0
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
    if curl -fsS "${BASE_URL%/}/health/ready" >/dev/null 2>&1; then healthy=1; break; fi
    tries=$((tries - 1)); [ "$tries" -le 0 ] || sleep "$wait_s"
  done
  [ "$healthy" = 1 ] || rollback "Health-Check fehlgeschlagen (${BASE_URL%/}/health/ready)."
else
  say "Weder PUBLIC_BASE_URL noch RP_ORIGIN gesetzt; Health-Check übersprungen."
fi
say "$(ui_ok "Automatisches Update fertig (Kanal ${CHANNEL}).")"

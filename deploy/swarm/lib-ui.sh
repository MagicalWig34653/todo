#!/usr/bin/env bash
# shellcheck disable=SC2034  # UI_OUT, UI_H, UI_W und UI_PLAIN werden vom einbindenden Skript gelesen
# Terminal-Oberfläche für Deploy-Skripte: Farben, Änderungsliste, Fortschrittsbalken und Dialoge (whiptail/dialog) mit
# Rückfall auf reinen Text. Projektneutral: keine Namen, keine Pfade, nur bash, awk und optional whiptail oder dialog.
# Einbinden mit `source`, nicht ausführen.
#
# Übernahme in ein anderes Projekt (3-5 Zeilen):
#   1. Diese Datei unverändert neben die Deploy-Skripte kopieren (sie kennt keinen Projektnamen).
#   2. Im Skript einbinden und vor der ersten Ausgabe starten: . "$SCRIPT_DIR/lib-ui.sh"; ui_init
#   3. Ausgaben über ui_ok, ui_warn, ui_err, ui_bold und ui_step_bar; die Änderungsliste über ui_changes (Pipe) färben.
#   4. Eine Rückfrage mit ui_review_confirm (Dialog mit Liste, sonst Zeilenabfrage); optional ui_menu und ui_input.
#   5. Test: UI_COLOR=always bzw. NO_COLOR=1 (Farben), UI_DIALOG=none und UI_FORCE_TTY=1 (Dialog aus/an) setzen.
# Ende Übernahme
#
# Regeln: NO_COLOR (nicht leer) schaltet Farben immer aus (hat Vorrang vor UI_COLOR). Sonst: TERM=dumb oder ein Ausgang, der kein
# Terminal ist, gibt reinen Text (je Strom getrennt: stdout für Meldungen, stderr für Fehler). UI_COLOR=always erzwingt
# Farben (Tests), UI_COLOR=never schaltet sie ab.
# Ein Dialog erscheint nur, wenn stdin und stdout ein Terminal sind, whiptail oder dialog vorhanden ist und UI_PLAIN nicht 1 ist.
# UI_DIALOG=<Programm> wählt das Dialogprogramm, UI_DIALOG=none schaltet Dialoge ab; UI_FORCE_TTY=1 gilt als Terminal (Tests).
# Farben: Breaking rot und fett, Migration/Handgriff gelb, Neues grün, Fehler rot, Warnung gelb.

UI_ON=0; UI_ERR_ON=0; UI_TTY=0; UI_PLAIN="${UI_PLAIN:-0}"

# ui_init: einmal am Anfang aufrufen (in $(...) ist stdout nie ein Terminal, deshalb wird hier geprüft und gemerkt).
ui_init() {
  UI_ON=0; UI_ERR_ON=0; UI_TTY=0
  if [ -n "${UI_FORCE_TTY:-}" ] || { [ -t 0 ] && [ -t 1 ]; }; then UI_TTY=1; fi
  if [ -z "${NO_COLOR:-}" ]; then
    case "${UI_COLOR:-auto}" in
      always) UI_ON=1; UI_ERR_ON=1 ;;
      never) ;;
      *) if [ "${TERM:-}" != dumb ]; then
           if [ -t 1 ]; then UI_ON=1; fi; if [ -t 2 ]; then UI_ERR_ON=1; fi
         fi ;;
    esac
  fi
  return 0
}

# _ui_paint FLAG CODE TEXT...: Text mit Farbcode, wenn FLAG=1.
_ui_paint() {
  local on="$1" code="$2"; shift 2
  if [ "$on" = 1 ]; then printf '\033[%sm%s\033[0m' "$code" "$*"; else printf '%s' "$*"; fi
}
ui_bold() { _ui_paint "$UI_ON" 1 "$*"; }
ui_ok() { _ui_paint "$UI_ON" 32 "$*"; }
ui_warn() { _ui_paint "$UI_ON" 33 "$*"; }
ui_alert() { _ui_paint "$UI_ON" '1;31' "$*"; }
# Fehlertext für stderr (rot, wenn stderr ein Terminal ist).
ui_err() { _ui_paint "$UI_ERR_ON" 31 "$*"; }

# ui_changes: filtert eine Änderungsliste (stdin) und färbt je Zeile: "- Breaking:" rot fett, "- Migration:"/"- Handgriff:" gelb,
# jeder andere Stichpunkt "- ..." grün. Ohne Farben unverändert.
ui_changes() {
  if [ "$UI_ON" != 1 ]; then cat; return 0; fi
  local line
  while IFS= read -r line || [ -n "$line" ]; do
    case "$line" in
      *"- Breaking:"*|*"- BREAKING:"*) printf '\033[1;31m%s\033[0m\n' "$line" ;;
      *"- Migration:"*|*"- Handgriff:"*) printf '\033[33m%s\033[0m\n' "$line" ;;
      *"- "*) printf '\033[32m%s\033[0m\n' "$line" ;;
      *) printf '%s\n' "$line" ;;
    esac
  done
}

# ui_step_bar CURRENT TOTAL: " [####------] 2/6" nur im Farbmodus (sonst leer, damit reiner Text unverändert bleibt).
ui_step_bar() {
  local cur="$1" total="$2" width=10 filled i bar=""
  [ "$UI_ON" = 1 ] || return 0
  filled=$(( cur * width / total ))
  for ((i = 0; i < width; i++)); do if [ "$i" -lt "$filled" ]; then bar+="#"; else bar+="-"; fi; done
  printf ' [%s] %s/%s' "$bar" "$cur" "$total"
}

# ---------------------------------------------------------------- Dialoge (whiptail/dialog)
# ui_dialog_tool: gibt das Dialogprogramm aus; Rückgabe 1, wenn keines benutzt werden soll.
ui_dialog_tool() {
  [ "$UI_PLAIN" = 0 ] && [ "$UI_TTY" = 1 ] || return 1
  case "${UI_DIALOG:-}" in
    none) return 1 ;;
    "") command -v whiptail 2>/dev/null || command -v dialog 2>/dev/null || return 1 ;;
    *) if [ -x "$UI_DIALOG" ]; then printf '%s\n' "$UI_DIALOG"; else command -v "$UI_DIALOG" 2>/dev/null || return 1; fi ;;
  esac
}
# Fenstergröße aus dem Terminal: UI_H, UI_W (Rand abgezogen, mindestens 12x40).
ui_size() {
  local rows cols
  rows="${LINES:-$(tput lines 2>/dev/null || echo 24)}"; cols="${COLUMNS:-$(tput cols 2>/dev/null || echo 80)}"
  UI_H=$(( rows - 4 )); UI_W=$(( cols - 8 ))
  [ "$UI_H" -ge 12 ] || UI_H=12
  [ "$UI_W" -ge 40 ] || UI_W=40
}
# ui_fit ZEILEN EXTRA: Fensterhöhe für ZEILEN Einträge plus EXTRA Zeilen Rand, höchstens UI_H.
ui_fit() { local h=$(( $1 + $2 + 4 )); [ "$h" -le "$UI_H" ] || h="$UI_H"; printf '%s' "$h"; }
# ui_menu TITEL TEXT TAG BESCHREIBUNG ...: Auswahl in UI_OUT; Rückgabe 1 bei Abbruch oder ohne Dialogprogramm.
ui_menu() {
  local tool title="$1" text="$2" n; shift 2
  tool="$(ui_dialog_tool)" || return 1
  ui_size; n=$(( $# / 2 ))
  UI_OUT="$("$tool" --title "$title" --ok-button Weiter --cancel-button Abbrechen --menu "$text" "$(ui_fit "$n" 8)" "$UI_W" "$n" "$@" 3>&1 1>&2 2>&3)" || return 1
}
# ui_input TITEL TEXT STARTWERT: Eingabe in UI_OUT; Rückgabe 1 bei Abbruch oder ohne Dialogprogramm.
ui_input() {
  local tool
  tool="$(ui_dialog_tool)" || return 1
  ui_size
  UI_OUT="$("$tool" --title "$1" --ok-button Weiter --cancel-button Abbrechen --inputbox "$2" 10 "$UI_W" "$3" 3>&1 1>&2 2>&3)" || return 1
}
# ui_review_confirm TITEL TEXT FRAGE ZEILENFRAGE: die eine Bestätigung. Mit Dialogprogramm: whiptail zeigt TEXT scrollbar
# mit Ja/Nein (dialog: erst scrollbarer Textkasten, dann Ja/Nein); ohne: ZEILENFRAGE auf stdin lesen. Rückgabe 0 = ja.
ui_review_confirm() {
  local tool title="$1" text="$2" question="$3" prompt="$4" answer f
  if tool="$(ui_dialog_tool)"; then
    ui_size
    case "$(basename "$tool")" in
      whiptail) "$tool" --title "$title" --yes-button Ja --no-button Nein --scrolltext --yesno "${text}"$'\n\n'"${question}" "$(ui_fit "$(printf '%s\n\n%s\n' "$text" "$question" | wc -l | tr -d ' ')" 4)" "$UI_W" ;;
      *) f="$(mktemp)"; printf '%s\n' "$text" > "$f"
         "$tool" --title "$title" --textbox "$f" "$UI_H" "$UI_W" || true
         rm -f "$f"
         "$tool" --title "$title" --yes-button Ja --no-button Nein --yesno "$question" 8 "$UI_W" ;;
    esac
    return $?
  fi
  printf '%s' "$prompt"
  read -r answer || answer=""
  case "$answer" in y|Y|yes|j|J|ja) return 0 ;; *) return 1 ;; esac
}

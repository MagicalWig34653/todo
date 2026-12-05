# Selbstabnahme: UX-Umbau Schritt 6 (`CA6A7FE4`)

## Soll/Ist

| # | Soll (Karte, Konzept §4/§7) | Ist | Beleg |
|---|---|---|---|
| S1 | Zuordnung alt → neu in docs/, Entscheidung | erledigt (36 alte Seiten → 10) | docs/UX-EINSTELLUNGEN.md, docs/ENTSCHEIDUNGEN.md |
| S2 | 10 Einstellungsseiten | erledigt | Bilder „Übersicht“, e2e settings-pages |
| S3 | Bereich „Agenten-Zugriff“ | erledigt als Seite mit sieben Abschnitten | Bilder „Agenten-Zugriff“ |
| S4 | „Agenten-Zugriff“ verbindungszentriert (§4) | fehlt, bewusst zweiter Teilschnitt | docs/UX-EINSTELLUNGEN.md |
| S5 | Alte Adressen springen zum Abschnitt | erledigt | e2e „old addresses are rewritten“, vitest settingsPages |
| S6 | Sicherheitsbestätigungen unverändert | erledigt; Nachladen schließt veraltete Rückfragen | security-gegenlesen.md |
| S7 | Hell/dunkel, Computer/Handy | erledigt | inventar.md |

## Offene Abweichungen

- Abschnittsüberschrift und Karte darunter heißen oft gleich (z. B. „Verbundene Apps“, „Darstellung“, „Profil“).
- „Teams verwalten“ (Berechtigungen) bewirkt nichts, wenn die Adresse schon `/settings/teams` ohne Anker ist.
- Vollmacht ohne verbleibendes Projekt (nach Löschen ihrer Gruppe) zeigt „Projekte im Umfang“ ohne Eintrag; Komponente
  unverändert, Verhalten nicht neu.

## Durchgänge

Zustände (leer: Teams ohne Team; Fehler: Ladefehler Vollmacht; ohne Rechte: Verwaltung für Nicht-Admins per e2e),
390 px ohne seitliches Scrollen auf allen zehn Seiten (e2e). Tastatur: Sprung setzt den Fokus auf die Überschrift.
Eine eigene Prüfung gegen alle Referenzlisten (Heuristiken, Wording, Linos Kritiken) wurde **nicht** vollständig
durchgeführt.

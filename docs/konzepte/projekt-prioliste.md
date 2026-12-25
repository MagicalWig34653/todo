# Konzept: Prioliste der Projekte

Karte 2A74BB01, Stand 25.12.2026. **Nur Konzept, nichts gebaut.** Die Bilder zeigen Beispielnamen (das Repository ist öffentlich) und noch das Aussehen vor dem neuen Design; gebaut wird mit den heutigen Bausteinen.

## Kurz gesagt

- Unter „Projekte“ gibt es eine Liste **„Vorrang“**: alle Projekte untereinander, das wichtigste oben.
- Verschieben per Ziehen am Griff oder mit den Knöpfen ▲ ▼. Gespeichert wird sofort, mit „Rückgängig“.
- Vier Abschnitte: **Zuerst · Wichtig · Nebenbei · Pausiert**.
- Todolino wird die **einzige** Stelle für den Vorrang. Das Brain liest ihn dort, statt ihn in zwei Dateien von Hand zu pflegen.

## Was es heute schon gibt (geprüft gegen `origin/main`, 599424bd)

| Heute | Folge |
|---|---|
| Projekte lassen sich in der Seitenleiste ziehen und per Menü „Nach oben/unten“ schieben, aber nur unter Geschwistern, je Konto (ADR 0012, MCP `set_project_position`). | Keine Rangfolge über alle Projekte. Am Handy geht Ziehen nicht. |
| Favoriten haben eine eigene Reihenfolge (Schnellzugriff oben in der Seitenleiste). | Das ist eine Auswahl, kein Vorrang. |
| „Priorität“ (0 bis 3) gibt es nur an **Aufgaben**. | Projekte haben keinen Vorrang. |
| Die Seite „Projekte“ zeigt am Rechner „Zuletzt“ (ohne Verlauf: „Deine Projekte“, die ersten acht) mit Fortschrittsbalken und verweist auf die Seitenleiste. | Dort ist Platz für die Liste, ohne neue Seite. |
| Der Vorrang steht außerhalb von Todolino zweimal: Tabelle in `BRIEFING.md` und `prio` in `config/portfolio.json`. Ein Prüfskript sucht Widersprüche. | Genau das soll wegfallen. |

## So sieht es aus (Vorschlag A, empfohlen)

![Rechner, hell](projekt-prioliste/desktop-light.png)

![Rechner, dunkel](projekt-prioliste/desktop-dark.png)

![Handy, hell](projekt-prioliste/phone-light.png) ![Handy, dunkel](projekt-prioliste/phone-dark.png)

### Vorschlag B (nicht empfohlen): nur Nummern, keine Abschnitte

![Vorschlag B](projekt-prioliste/variant-b.png)

Weniger zu erklären, aber „pausiert“ und „läuft nur nebenbei“ sind nicht mehr zu erkennen. Die Agenten bräuchten dafür eine zweite Angabe.

## Bedienung

- **Ziehen:** am Griff links. Eine Linie zeigt, wo das Projekt landet, auch in einem anderen Abschnitt.
- **Knöpfe:** ▲ ▼ an jeder Zeile (Handy 44 px). Am Rand eines Abschnitts führen ▲ und ▼ in den Nachbarabschnitt. Tastatur: Tab auf den Knopf, Eingabetaste; der Fokus bleibt am Projekt.
- **Name antippen** öffnet das Projekt.
- **Wo:** Rechner: die Seite „Projekte“ ist die Liste. Handy: oben auf „Projekte“ umschalten zwischen **Vorrang** und **Ordner** (die heutige Ansicht). Keine neue Seite, kein neuer Menüpunkt. „Zuletzt“ steht am Handy weiter unter „Ordner“, am Rechner unter der Liste, jeweils mit Fortschrittsbalken wie heute. Die Ersatzliste „Deine Projekte“ entfällt, die Vorrangliste zeigt alle.
- **Abschnitte** (Satz steht in der Liste darunter):
  - Zuerst: hat Vorrang vor allem anderen.
  - Wichtig: wird laufend bearbeitet.
  - Nebenbei: nur, wenn gerade Zeit frei ist. Neue Projekte landen hier unten.
  - Pausiert: ruht.
- **Kundenprojekte** bekommen keinen eigenen Abschnitt. Sie stehen dort, wo sie wichtig sind; ihre Schutzregeln bleiben unabhängig vom Platz.
- **Unterprojekte** zählen wie ihr Oberprojekt. Wer eines anders einordnen will: im Projektmenü „Eigenen Platz in der Liste geben“.
- **Favoriten** bleiben, wie sie sind: Schnellzugriff, ohne Einfluss auf den Vorrang.
- Archivierte und gelöschte Projekte stehen nicht in der Liste.
- **Verlauf:** unten „Zuletzt geändert“, aufklappbar mit den letzten 20 Änderungen (wer, was, wann). Nur für das eigene Konto.

### Zustände

![Zustände](projekt-prioliste/states.png)

| Zustand | Anzeige |
|---|---|
| Lädt | Platzhalter in Zeilenform |
| Keine Projekte | „Noch keine Projekte“ und „Projekt hinzufügen“ |
| Speichern schlägt fehl | Zeile springt zurück: „Nicht gespeichert.“ und „Noch einmal“ |
| Ohne Verbindung | Liste lesbar, Griff und Knöpfe aus: „Ohne Verbindung. Verschieben geht gleich wieder.“ |
| Gleichzeitig woanders geändert | Liste lädt neu: „Die Liste wurde gerade geändert. Bitte noch einmal.“ |
| Ohne Recht | Entfällt für Menschen: Jeder sortiert nur seine eigene Liste. |

## Wer schiebt

Jedes Konto hat seine **eigene** Liste über die Projekte, die es sieht. Vaty kann also schieben, ohne Linos Reihenfolge zu ändern. Das Brain liest Linos Liste, weil es mit Linos Konto verbunden ist. Das passt zu ADR 0012 (Reihenfolge je Konto, fremde Sichtbarkeit bleibt verborgen).

## Speicherung

- `project_user_state` (vorhanden, eine Zeile je Konto und Projekt) bekommt `priority_group` (`first`, `important`, `background`, `paused`) und `priority_rank`. Leer bedeutet: wie das Oberprojekt, sonst Ende von „Nebenbei“.
- Neue Tabelle `project_priority_changes` (Konto, Projekt, vorher, nachher, Person oder Verbindung, Zeit). Bewusst **nicht** im Projekt-Aktivitätsfeed: Den sehen alle mit Zugriff, die Liste ist aber persönlich.
- Ein Verschieben heißt „Projekt X in Abschnitt Y hinter Projekt Z“. Ist Z inzwischen woanders, antwortet der Server mit Konflikt. Schreiben läuft wie heute unter der gemeinsamen Sperre.
- Startbestand: einmalig aus der heutigen Tabelle in `BRIEFING.md` eingetragen, danach von Lino in der Liste geprüft. Die heutige Stufe 3 hat keinen eigenen Abschnitt und kommt unter „Wichtig“.

## MCP (dieselben Daten)

| Zweck | Werkzeug |
|---|---|
| Lesen | `list_projects` liefert zusätzlich `priorityGroup`, `priorityRank`, `priorityInherited`. Kein zweites Lesewerkzeug. |
| Verschieben | `set_project_priority {projectID, group, afterProjectID}` ersetzt `set_project_position`. |

- Lesen: `projects:read`. Verschieben: neue Berechtigung `priorities:write`, die man einer Verbindung ausdrücklich gibt. Grund: Wer schieben darf, bestimmt, woran Agenten arbeiten; `projects:write` haben viele Verbindungen schon.
- Eine Verbindung mit eingeschränkten Projekten sieht nur diese, mit fortlaufenden Plätzen ohne Lücken.
- REST für die PWA: `PUT /v1/projects/{id}/priority`.

## Zusammenspiel mit `BRIEFING.md` und `config/portfolio.json`

- `BRIEFING.md`: Die Spalte „Prio“ entfällt. Ziel und Autonomie bleiben.
- `portfolio.json`: `prio` entfällt. Pfade, Testbefehle, Parallelität und abweichende Wartezeiten bleiben; das sind Betriebsangaben, kein Vorrang.
- Das Brain liest zu Beginn jeder Runde `list_projects` und legt eine Lesekopie `runtime/priorities.json` ab (nie von Hand ändern). `stillstand.py`, `brain-status.py`, `auftrag.py`, `karten.py` und `eskalation.py` lesen die Kopie. Die Widerspruchsprüfung `prio_abweichung` entfällt.
- Übersetzung: Zuerst = 1 (Wartezeit 8 h), Wichtig = 2 (24 h), Nebenbei = 4 (168 h), Pausiert = 5 (wird nicht vergeben). Abweichende Wartezeiten einzelner Projekte (auch die 48 h der heutigen Stufe 3) bleiben als Betriebsangabe. Innerhalb eines Abschnitts entscheidet die Reihenfolge, wer einen freien Platz zuerst bekommt.
- Ist Todolino nicht erreichbar, gilt die letzte Kopie; ist sie älter als 24 h, meldet das Brain das.
- Zuordnung über die Todolino-Projekt-ID. Teilen sich zwei Repositories ein Projekt, haben sie denselben Platz.

## Bau nach Freigabe (frühestens 26.12.)

1. Server: Felder, Verlauf, REST, MCP, Handbuch; Tests zuerst (Rechte, fremde Projekte, Konflikt, Vererbung).
2. PWA: Liste auf „Projekte“, Ziehen mit Zeigerereignissen (geht auch am Handy), Knöpfe, ein E2E-Test.
3. Seitenleiste folgt der Liste (falls Frage 1 so entschieden wird). Ziehen dort ändert nur noch den Oberordner. `PUT /v1/projects/{id}/position` bleibt für die Apple-App und übersetzt ihre Position in die Liste.
4. Orchestrator (eigener Auftrag): Werkzeuge auf die Lesekopie umstellen, alte Angaben löschen.

## Offene Entscheidungen

1. **Eine Reihenfolge oder zwei?** Empfehlung: eine. Die Seitenleiste zeigt Geschwister in der Reihenfolge der Liste. Alternative: Die Seitenleiste behält ihre eigene Ordnung (dann gibt es zwei Stellen zum Sortieren).
2. **Wie ordnen?** Empfehlung: vier Abschnitte mit Reihenfolge darin (A). Alternativen: nur eine durchnummerierte Liste (B) oder Stufen 1 bis 5 wie bisher.
3. **Wessen Liste?** Empfehlung: jedes Konto seine eigene, das Brain folgt Linos. Alternative: eine gemeinsame Liste, die Lino und Vaty beide schieben.
4. **Unterprojekte?** Empfehlung: zählen wie das Oberprojekt, eigener Platz nur auf Wunsch. Alternative: jedes Projekt steht einzeln in der Liste.

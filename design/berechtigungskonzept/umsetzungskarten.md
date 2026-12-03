# Umsetzungskarten zum Berechtigungskonzept (Kapitel 7)

Stand 3.12.2026, Auftrag f-d46211c8, Konzeptkarte `C10D41E1`.

**Zustand: am Board (3.12.2026, 21:13).** Alle dreizehn Positionen aus Kapitel 7 haben eine Karte, die IDs stehen in der Übersicht. Die Abnahme R1 (3.12., „Needs changes“) verlangt fünf Korrekturen am Board. Sie stehen wortgenau im Abschnitt „Offene Board-Korrekturen“ und sind **noch nicht eingetragen**: Die Sitzung, die diese Datei nachgezogen hat, hatte keine Todolino-Anmeldung. Das Brain trägt sie ein und hakt sie dort ab.

Quelle: `teile/70-reihenfolge.html` (Reihenfolge, Größe, Abhängigkeiten), `teile/60-faelle.html`, `teile/50-zugriff.html`, `teile/40-bestandsaufnahme.html`. Alle vierzehn Entscheidungen sind gefallen, keine Karte wartet auf Lino. Gebaut wird je Karte erst mit eigenem Auftrag.

## Übersicht

| Nr. | Kartentitel | ID | Größe | hängt ab von (Board) |
|---|---|---|---|---|
| 1 | Plätze für Team-Mitglieder | `EF38C247` (erledigt) | M | nichts |
| 2 | Klartext statt „Forbidden“ | `5FB995A1` | M | nichts |
| 3 | Sonderregeln öffnen, Papierkorb | `837D3736` | L | nichts (G1, G2 entschieden) |
| 4 | OAuth mit Unterprojekten | `BBD9F607` | M | nichts (O1, O2 entschieden) |
| 5 | „Zugriff anfragen“ für Personen | `030F01C6` | M | `5FB995A1` |
| 6 | Konto-Freigaben und Seite „Zugriff“ | `3D955968` | L | `EF38C247`, `030F01C6` |
| 7 | Agenten starten als Projektrecht | `4F2C1AE5` | M | nichts (M2 entschieden) |
| 8 | Macs teilen, mehrere Macs | `087F27F9` | L | `3D955968`, `4F2C1AE5` |
| 9 | Sprache: Recht, Weg, Deckel | `4504D313` | L | `3D955968`, `087F27F9`; läuft mit `044F3620` |
| 10 | Server-KI: Schalter je Projekt, Freigabe, Protokoll | **noch anzulegen** (Korrektur 1) | L | `3D955968` |
| 11 | Agenten-Freigaben vom Handy und Dauerfreigaben | `F96206D5` und `5364575A` (vorhanden) | L | `030F01C6`, APNs-Schlüssel |
| 12 | „Ansehen als …“ | `4ED61DD6` | M | `3D955968` |
| 13 | Deploy-Nacharbeiten | `D091535A` | S | nichts |

Sofort startbar, weil ohne Vorgänger: 2, 3, 4, 7 und 13.

Neu angelegt wurden zehn Karten (2 bis 9, 12, 13). Karte 1 und Karte 11 gab es schon. Karte 10 wurde am 3.12. irrtümlich auf die laufende Karte `A3402FAD` (Chat-Wächter, 90 %, PR #15) gelegt. `A3402FAD` ist nicht Karte 10: Sie baut den Chat-Wächter und ist der erste Nutzer der Server-KI. Karte 10 bekommt eine eigene Karte (Korrektur 1).

## Offene Board-Korrekturen (Abnahme R1, 3.12.2026)

Reihenfolge wie im Bericht `runtime/abnahmen/f-d46211c8.md` des Orchestrators. Jede Zeile ist ein Board-Aufruf.

1. **Karte 10 (B1, B2)**
   - `set_dependencies` an `A3402FAD`: die Abhängigkeit auf `3D955968` entfernen. Die Karte läuft unblockiert weiter.
   - `create_task` im Projekt Todolino, Titel „Server-KI: Schalter je Projekt, Freigabe „nutzen“, Protokoll“, Text aus Abschnitt 10 unten, Elternbezug `C10D41E1`.
   - `set_dependencies` an der neuen Karte: `3D955968`. Als „verwandt“ mit `A3402FAD` verknüpfen (keine harte Abhängigkeit).
   - Kommentar an `A3402FAD`: „Die Abhängigkeit auf 3D955968 war ein Irrtum und ist entfernt. Diese Karte baut den Chat-Wächter wie beschrieben fertig. Schalter je Projekt, Konto-Freigabe „nutzen“ und Protokoll aus Kapitel 6.5 des Berechtigungskonzepts gehören nicht hierher, sie stehen auf der Karte <neue ID>.“
   - Die neue ID oben in der Übersicht eintragen.
2. **Karte 11 (B3, B4)**
   - Kommentar an `F96206D5` und an `5364575A`, Text aus Abschnitt 11 unten (je der eigene Block).
   - `5364575A` aus dem Projekt ShowerNow (`0FBD00F1`) nach Todolino (`A53494A1`) verschieben. Geht das Verschieben nicht: in Todolino mit gleichem Titel und Text neu anlegen, Abhängigkeiten `030F01C6` und `F96206D5` setzen, die alte Karte mit Verweis auf die neue schließen und die neue ID hier eintragen.
3. **`5DE65616` (B5):** als „verwandt“ mit Karte 4 (`BBD9F607`) verknüpfen und dort kommentieren: „Gehört zum Berechtigungskonzept C10D41E1, Karte 4 (OAuth mit Unterprojekten): Beide ändern die Verbindungsverwaltung und `set_connection_projects`. Zusammen planen, damit die Auswahl mit Unterprojekten auch für die Brain-Vollmacht gilt.“ Die Zuordnung folgt dem Titel „Brain-Vollmacht: Verbindungen verwalten“. Der Kartentext war ohne Board nicht lesbar. Geht es darin um Freigaben für Agenten statt um die Verbindungsverwaltung, gehört die Karte zu Karte 11 (`F96206D5`).
4. **Bedienkonzept (B6):** `5FB995A1`, `837D3736` und `030F01C6` als „verwandt“ mit `03BA5012` verknüpfen und je kommentieren: „Passt zum Bedienkonzept 03BA5012: dessen Gestaltung übernehmen, sobald sie abgestimmt ist. Keine harte Abhängigkeit, inhaltlich unabhängig.“
5. **Kartentexte (B8, B9, B10)**
   - `D091535A`: Text aus Abschnitt 13 unten übernehmen (drei Vorgaben, D1 als Hinweis).
   - `030F01C6`, `3D955968`, `087F27F9`, `4504D313`, `4ED61DD6`: Zeile „Hängt ab von“ mit IDs wie unten.
   - Alle zehn neuen Karten und die neue Karte 10: Elternbezug `C10D41E1` setzen, wenn das Board es zulässt.
6. **Beleg:** `list_dependencies` für alle vierzehn Karten und `search_tasks` über alle Projekte je Kartentitel ausführen, Ergebnis ins Inventar. Erwartete Abhängigkeiten: Spalte „hängt ab von (Board)“ oben, dazu `5364575A` → `F96206D5`, und `A3402FAD` ohne `3D955968`.
7. Fortschritt `EB2B0DFB` an `C10D41E1` ersetzen oder ergänzen: Zeile 10 mit der neuen ID, Hinweis „sofort startbar: 2, 3, 4, 7, 13“.

## Kartentexte

Jede neue Karte: Elternkarte bzw. Bezug `C10D41E1`, Text wie unten.

### 2 · Klartext statt „Forbidden“ (M)

- Ziel: Jede Ablehnung nennt, was fehlt, warum und wer es ändern kann. Keine neuen Rechte.
- Vorgaben:
  - Server liefert bei jeder Ablehnung Grund und zuständige Person (Baustein „Sperre mit Satz“, 5.2).
  - PWA zeigt den Satz an der Stelle der Sperre.
  - Schließt die stummen Sperren mit Urteil „erklären“ aus Kapitel 4 (26 Zeilen, Zählung 4.10).
  - Prüfschritt für Aktivität, Suche, Kalender und die Apple-App (4.8, 4.10).
- Erledigt, wenn: keine Stelle aus der Liste „erklären“ mehr einen Fehlercode oder ein stummes Schloss zeigt; Vertrag additiv erweitert; Tests je Ablehnungsgrund; Bilder aus Vatys Sicht hell und dunkel.
- Hängt ab von: nichts.

### 3 · Sonderregeln öffnen, Papierkorb (L)

- Ziel: Die vier Sonderregeln „nur der Eigentümer“ fallen weg (G1), dazu die zwei Öffnungen aus G2.
- Vorgaben:
  - Karte löschen ab Bearbeiten, mit Papierkorb: wiederherstellen, nach 30 Tagen aufräumen, Anhänge mitnehmen. Agenten löschen weiter nur mit Bestätigung (4.1).
  - Rückfragen und Reviews aus Agentenläufen nach Projektrolle (4.7).
  - Agentenläufe und Pipeline ab Lesen sichtbar (4.3).
  - „Wer hat Zugriff“ ab Lesen sichtbar (4.2); mit G2 auch, welche Verbindungen zugreifen (4.9).
  - Eine Verbindung sieht Host, Port, Pfad und Benutzer eines Deploy-Ziels wie ihre Person, nie Passwort oder Schlüssel (G2, 4.9).
- Erledigt, wenn: alle fünf Punkte in PWA, REST und MCP gelten; Papierkorb mit Wiederherstellen und Aufräumlauf getestet; ADR für Papierkorb und geänderte Regeln; Bilder aus Vatys Sicht.
- Hängt ab von: nichts. Empfehlung: als Epic mit Teilkarten schneiden (Papierkorb getrennt von den Sichtbarkeiten).

### 4 · OAuth mit Unterprojekten (M)

- Ziel: Unterprojekte gehören zur Auswahl einer Verbindung, und der Agent erfährt im Klartext, wenn ein Projekt nur für ihn gesperrt ist (6.1).
- Vorgaben:
  - Haken „mit Unterprojekten“ je Projekt, Standard an, spätere Unterprojekte automatisch dabei; bestehenden Verbindungen beim nächsten Öffnen vorgeschlagen (O1). Gilt auf der Zustimmungsseite, in der Verbindungsverwaltung und für `set_connection_projects`.
  - Projekte, die eine Verbindung selbst anlegt, gehören zu ihrer Auswahl.
  - „Alle meine“ zählt verwaltete Teamprojekte mit.
  - Zusammenfassung vor „Erlauben“ als ein Satz.
  - „Verwaltung lesen“ nur bei Server-Admins.
  - Antwort „für diese Verbindung nicht freigegeben, Hinweis an die Person ist gestellt“ statt „not_found“, nur bei Projekten, die die Person lesen darf (O2).
- Erledigt, wenn: neues Unterprojekt ohne Nacharbeit für die Verbindung erreichbar; Folge-ADR zu 0037 und 0028; Vertrag und Tests; Bild der Zustimmungsseite.
- Hängt ab von: nichts. Verwandt: `C35D897E` (erledigt), `2B04E7A6` (gebaut).

### 5 · „Zugriff anfragen“ für Personen (M)

- Ziel: Der Hinweis für Verbindungen wird zum allgemeinen Baustein für Personen (5.3).
- Vorgaben:
  - Knopf an jeder Sperre, an der es etwas freizugeben gibt.
  - Anfrage erscheint in „Für dich“; Freigeben oder Ablehnen mit einem Tipp.
  - Erste Stellen: Projekt, Platz „Anderes Projekt“ (3.4).
  - Vorbild ist `2B04E7A6`.
- Erledigt, wenn: Anfrage, Freigabe und Ablehnung an beiden ersten Stellen durchgehend getestet; Bilder aus Sicht von Anfragendem und Eigentümer.
- Hängt ab von: Karte 2 (`5FB995A1`).

### 6 · Konto-Freigaben und Seite „Zugriff“ (L)

- Ziel: Grundgerüst für das Teilen von Dingen am Konto in zwei Stufen, sehen und nutzen (Kapitel 1 und 2), und der eine Ort dafür (Kapitel 5).
- Vorgaben:
  - Konto-Freigabe an Teams oder Personen, Stufen sehen und nutzen.
  - Die Plätze ziehen auf dieses Gerüst um.
  - Seite „Zugriff“ (5.4) und Baustein „Wer hat Zugriff“ (5.1) an Projekt, Platz, Mac und Verbindung.
- Erledigt, wenn: Plätze laufen über die Konto-Freigabe, ohne dass sich für Mitglieder etwas ändert; Seite „Zugriff“ in 390 px und Desktop, hell und dunkel; ADR und Vertrag.
- Hängt ab von: Karte 1 (`EF38C247`), Karte 5 (`030F01C6`).

### 7 · Agenten starten als Projektrecht (M)

- Ziel: Wer Agentenläufe starten darf, ist je Projekt einstellbar (M2, 6.4).
- Vorgaben:
  - Standard nur der Eigentümer; je Projekt umstellbar auf „ab Verwalten“ oder „ab Bearbeiten“.
  - Sehen dürfen die Läufe alle ab Lesen (kommt mit Karte 3).
  - Am gesperrten Startknopf der Satz, wer es ändert.
- Erledigt, wenn: Einstellung in Projekt-Einstellungen, Server prüft sie in REST und MCP; Tests je Stufe.
- Hängt ab von: nichts.

### 8 · Macs teilen, mehrere Macs (L)

- Ziel: Ein Mac lässt sich wie die Plätze freigeben, mehrere Macs teilen sich die Aufgaben (6.4).
- Vorgaben:
  - Sehen: Name, online, belegt oder frei; was läuft, nur bei lesbaren Projekten.
  - Nutzen getrennt für „Sprache“ und „Agentenläufe“.
  - Der Mac-Besitzer lässt jedes Projekt am Mac ausdrücklich zu; gestartet wird nur von Personen mit Startrecht im Projekt (M1).
  - Server nimmt den ersten freien, erlaubten Mac; Besitzer kann eine Reihenfolge festlegen.
  - Baustein „Wer hat Zugriff“ an jedem Mac.
- Erledigt, wenn: Lauf auf fremdem Mac nur mit beiden Bedingungen aus M1 möglich und getestet; Verteilung auf zwei Macs getestet; ADR.
- Hängt ab von: Karte 6 (`3D955968`), Karte 7 (`4F2C1AE5`).

### 9 · Sprache: Recht, Weg, Deckel (L)

- Ziel: „Sprache nutzen“ wird eine Konto-Freigabe mit einstellbarem Weg und Kostendeckel (6.3).
- Vorgaben:
  - Freigabe der Stufe „nutzen“ an Personen oder Teams; für Team LAB aus, mit einem Klick einschaltbar (S2).
  - Was die Sprache sieht und tut, folgt der sprechenden Person.
  - Weg je Nutzer: OpenAI, ein bestimmter Mac oder automatisch; nur freigegebene Macs wählbar.
  - Ein Schlüssel des Servers, Deckel je Nutzer 5 € im Monat, je Person änderbar; Verbrauch sichtbar (S1).
  - Riskante Befehle bleiben gesperrt, mit Satz warum und wo es geht.
- Erledigt, wenn: Vaty mit Freigabe per Sprache nur tut, was er in der Oberfläche darf; Deckel greift und wird angesagt; Tests.
- Hängt ab von: Karte 6 (`3D955968`), Karte 8 (`087F27F9`). Läuft mit der Sprachstrecke T1 (`044F3620`).

### 10 · Server-KI: Schalter je Projekt, Freigabe „nutzen“, Protokoll (L)

Eigene Karte, noch anzulegen (Korrektur 1). Nicht `A3402FAD`.

- Ziel: Wer die Claude-API des Servers nutzen darf und für welche Projekte, ist einstellbar und nachvollziehbar (6.5). Erster Nutzer ist der Chat-Wächter (`A3402FAD`).
- Vorgaben:
  - Einschalten nur durch Server-Admins; Schlüssel im Secret-Speicher, von Lino angelegt.
  - Konto-Freigabe „nutzen“ durch den Admin, Standard nur Lino.
  - Schalter je Projekt, Standard aus, vererbt auf Unterprojekte. Kubus bleibt aus (K1, von Lino am 3.12. entschieden). Ist er an, steht der Hinweis für alle sichtbar am Projekt.
  - Je Aufruf nur die betroffene Karte und ihr Chat; keine Anhänge, keine Zugangsdaten.
  - Verbrauch in der PWA, Warnung bei 80 %; bei erreichtem Limit geht Unklares ans Brain.
  - Protokoll je Aufruf ohne Inhalte, sichtbar für Admin und Projekt-Eigentümer.
- Erledigt, wenn: der Schalter in den Projekt-Einstellungen steht und der Server ihn prüft; für Kubus steht er auf aus (K1); ist er an, zeigt das Projekt den Hinweis; bei Schalter aus verlässt nachweislich nichts den Server (Test); Protokoll und Verbrauch sichtbar.
- Hängt ab von: Karte 6 (`3D955968`). Verwandt: `A3402FAD` (Chat-Wächter, läuft, hängt nicht von dieser Karte ab). Schlüssel und Ausgabenlimit in der Console legt Lino an.
- Quelle: Berechtigungskonzept `C10D41E1`, Abschnitt 6.5 und Kapitel 7; `design/berechtigungskonzept/umsetzungskarten.md` auf main.

### 11 · Agenten-Freigaben vom Handy und Dauerfreigaben (L, vorhandene Karten)

- Karten: `F96206D5` (einzeln vom Handy erlauben) und `5364575A` (Dauerfreigaben). Nicht neu anlegen. Die Kommentare unten sind noch einzutragen (Korrektur 2).
- Vorgaben (6.6):
  - Auf den vorhandenen Bestätigungsanfragen und Push. Erlauben darf nur die Person, deren Sitzung fragt. Nie automatisch.
  - Anfrage erscheint in „Für dich“ wie die Anfragen aus Karte 5.
  - Dauerfreigaben je Projekt und Aktionsart (Build-Upload, Push, Merge), für alle Verbindungen der Person im Projekt (A1); vom Eigentümer erteilt, am Projekt sichtbar, jederzeit widerrufbar; der Agent liest sie beim Sitzungsstart.
  - Server-Deploys und App-Store-Veröffentlichungen bleiben ausgenommen.
- Hängt ab von: Karte 5 (`030F01C6`), APNs-Schlüssel. `5364575A` zusätzlich von `F96206D5`.

Kommentar für `F96206D5`:

> Vorgaben aus dem Berechtigungskonzept C10D41E1 (Abschnitt 6.6, Kapitel 7 Karte 11), von Lino am 3.12.2026 entschieden:
> - Aufbau auf den vorhandenen Bestätigungsanfragen und Push. Erlauben darf nur die Person, deren Sitzung fragt. Nie automatisch.
> - Die Anfrage erscheint in „Für dich“ wie die Anfragen aus Karte 5 (030F01C6).
> - Server-Deploys und App-Store-Veröffentlichungen bleiben ausgenommen.
> - Wird zusammen mit 5364575A (Dauerfreigaben, Entscheidung A1) gebaut. Hängt ab von 030F01C6 und dem APNs-Schlüssel.

Kommentar für `5364575A`:

> Linos Entscheidung A1 (3.12.2026, Berechtigungskonzept C10D41E1, Abschnitt 6.6):
> - Dauerfreigaben gelten je Projekt und Aktionsart (Build-Upload, Push, Merge), für alle Verbindungen der Person im Projekt.
> - Der Eigentümer erteilt sie. Sie sind am Projekt sichtbar und jederzeit widerrufbar. Der Agent liest sie beim Sitzungsstart.
> - Server-Deploys und App-Store-Veröffentlichungen bleiben ausgenommen, dafür gibt es keine Dauerfreigabe.
> - Wird zusammen mit F96206D5 gebaut. Hängt ab von F96206D5, 030F01C6 und dem APNs-Schlüssel.

### 12 · „Ansehen als …“ (M)

- Ziel: Der Eigentümer sieht eine Seite so, wie eine gewählte Person sie sieht (Kapitel 5, 5.4).
- Vorgaben: nur lesend, deutlich als Ansicht gekennzeichnet, keine Aktion im Namen der Person.
- Erledigt, wenn: „Ansehen als Vaty“ für Projekt, Plätze und Seite „Zugriff“ stimmt mit Vatys echter Sicht überein (Vergleichstest); Bilder hell und dunkel.
- Hängt ab von: Karte 6 (`3D955968`).

### 13 · Deploy-Nacharbeiten (S)

- Ziel: Drei kleine Nacharbeiten am Deploy-Recht (6.2). Kann jederzeit vorgezogen werden.
- Vorgaben:
  - Erklärtext am deaktivierten Knopf für Lesende: „Deploys starten und freigeben braucht Bearbeiten. Lino oder Vaty können das ändern.“
  - Agenten-Befehl „Ziel testen“ verlangt ein Schreib-Recht.
  - Wirkungslose Server-Einstellung „Interne Deploy-Ziele“ entfernen.
- Hinweis: D1 ändert nichts. Eigene Pläne darf man freigeben, Pläne von Agenten gibt ein Mensch frei.
- Erledigt, wenn: alle drei Vorgaben umgesetzt und getestet; Vertrag angepasst.
- Hängt ab von: nichts.

## Abhängigkeiten (Soll am Board)

- `030F01C6` (5) → `5FB995A1` (2)
- `3D955968` (6) → `EF38C247` (1), `030F01C6` (5)
- `087F27F9` (8) → `3D955968` (6), `4F2C1AE5` (7)
- `4504D313` (9) → `3D955968` (6), `087F27F9` (8)
- neue Karte 10 → `3D955968` (6)
- `F96206D5` (11) → `030F01C6` (5)
- `5364575A` (11) → `030F01C6` (5), `F96206D5`
- `4ED61DD6` (12) → `3D955968` (6)
- `5FB995A1`, `837D3736`, `BBD9F607`, `4F2C1AE5`, `D091535A`: keine
- `A3402FAD`: keine aus diesem Konzept (die Abhängigkeit auf `3D955968` wird entfernt)

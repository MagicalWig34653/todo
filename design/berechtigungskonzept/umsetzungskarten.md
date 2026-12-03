# Umsetzungskarten zum Berechtigungskonzept (Kapitel 7)

Stand 3.12.2026, Auftrag f-d46211c8, Konzeptkarte `C10D41E1`.

**Zustand: Entwurf, noch nicht am Board.** Die Todolino-Verbindung dieser Sitzung war nicht angemeldet. Die Karten unten sind fertig formuliert und müssen noch mit `create_task` und `set_dependencies` eingetragen werden. Vor dem Eintragen `search_tasks` je Titel ausführen (Dublettenprüfung war ohne Board nicht möglich).

Quelle: `teile/70-reihenfolge.html` (Reihenfolge, Größe, Abhängigkeiten), `teile/60-faelle.html`, `teile/50-zugriff.html`, `teile/40-bestandsaufnahme.html`. Alle vierzehn Entscheidungen sind gefallen, keine Karte wartet auf Lino. Gebaut wird je Karte erst mit eigenem Auftrag.

## Übersicht

| Nr. | Kartentitel | ID | Größe | hängt ab von |
|---|---|---|---|---|
| 1 | Plätze für Team-Mitglieder | `EF38C247` (vorhanden, läuft als f-2cf9e148) | M | nichts |
| 2 | Klartext statt „Forbidden“ | neu | M | nichts |
| 3 | Sonderregeln öffnen, Papierkorb | neu | L | nichts (G1, G2 entschieden) |
| 4 | OAuth mit Unterprojekten | neu | M | nichts (O1, O2 entschieden) |
| 5 | „Zugriff anfragen“ für Personen | neu | M | 2 |
| 6 | Konto-Freigaben und Seite „Zugriff“ | neu | L | 1, 5 |
| 7 | Agenten starten als Projektrecht | neu | M | nichts (M2 entschieden) |
| 8 | Macs teilen, mehrere Macs | neu | L | 6, 7 |
| 9 | Sprache: Recht, Weg, Deckel | neu | L | 6, 8; läuft mit `044F3620` |
| 10 | Server-KI (Claude-API) | neu | L | 6 |
| 11 | Agenten-Freigaben vom Handy und Dauerfreigaben | `F96206D5` und `5364575A` (vorhanden) | L | 5, APNs-Schlüssel |
| 12 | „Ansehen als …“ | neu | M | 6 |
| 13 | Deploy-Nacharbeiten | neu | S | nichts |

Neu anzulegen sind elf Karten (2 bis 10, 12, 13). Karte 1 und Karte 11 gibt es schon; sie werden nur verknüpft.

Am Board zu klären, weil von hier nicht einsehbar:
- `5DE65616` (Brain-Vollmacht Verbindungen): Inhalt prüfen und an die passende Karte hängen, voraussichtlich Karte 4 (Verbindungen, OAuth) oder Karte 11 (Freigaben für Agenten). Nicht neu anlegen.
- Karte 11: `F96206D5` und `5364575A` bleiben zwei Karten und werden zusammen gebaut. Beide bekommen die Abhängigkeit auf Karte 5; `5364575A` zusätzlich auf `F96206D5`.
- Karten 2, 3 und 5 als „verwandt“ mit dem Bedienkonzept `03BA5012` verknüpfen (Gestaltung übernehmen, keine harte Abhängigkeit).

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
- Hängt ab von: 2.

### 6 · Konto-Freigaben und Seite „Zugriff“ (L)

- Ziel: Grundgerüst für das Teilen von Dingen am Konto in zwei Stufen, sehen und nutzen (Kapitel 1 und 2), und der eine Ort dafür (Kapitel 5).
- Vorgaben:
  - Konto-Freigabe an Teams oder Personen, Stufen sehen und nutzen.
  - Die Plätze ziehen auf dieses Gerüst um.
  - Seite „Zugriff“ (5.4) und Baustein „Wer hat Zugriff“ (5.1) an Projekt, Platz, Mac und Verbindung.
- Erledigt, wenn: Plätze laufen über die Konto-Freigabe, ohne dass sich für Mitglieder etwas ändert; Seite „Zugriff“ in 390 px und Desktop, hell und dunkel; ADR und Vertrag.
- Hängt ab von: 1, 5.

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
- Hängt ab von: 6, 7.

### 9 · Sprache: Recht, Weg, Deckel (L)

- Ziel: „Sprache nutzen“ wird eine Konto-Freigabe mit einstellbarem Weg und Kostendeckel (6.3).
- Vorgaben:
  - Freigabe der Stufe „nutzen“ an Personen oder Teams; für Team LAB aus, mit einem Klick einschaltbar (S2).
  - Was die Sprache sieht und tut, folgt der sprechenden Person.
  - Weg je Nutzer: OpenAI, ein bestimmter Mac oder automatisch; nur freigegebene Macs wählbar.
  - Ein Schlüssel des Servers, Deckel je Nutzer 5 € im Monat, je Person änderbar; Verbrauch sichtbar (S1).
  - Riskante Befehle bleiben gesperrt, mit Satz warum und wo es geht.
- Erledigt, wenn: Vaty mit Freigabe per Sprache nur tut, was er in der Oberfläche darf; Deckel greift und wird angesagt; Tests.
- Hängt ab von: 6, 8. Läuft mit der Sprachstrecke T1 (`044F3620`).

### 10 · Server-KI (Claude-API) (L)

- Ziel: Der Server kann die Claude-API nutzen, zuerst für den Chat-Wächter (6.5).
- Vorgaben:
  - Einschalten nur durch Server-Admins; Schlüssel im Secret-Speicher, von Lino angelegt.
  - Konto-Freigabe „nutzen“ durch den Admin, Standard nur Lino.
  - Schalter je Projekt, Standard aus, vererbt auf Unterprojekte; Kubus bleibt aus (K1). Ist er an, steht der Hinweis für alle sichtbar am Projekt.
  - Je Aufruf nur die betroffene Karte und ihr Chat; keine Anhänge, keine Zugangsdaten.
  - Verbrauch in der PWA, Warnung bei 80 %; bei erreichtem Limit geht Unklares ans Brain.
  - Protokoll je Aufruf ohne Inhalte, sichtbar für Admin und Projekt-Eigentümer.
- Erledigt, wenn: Chat-Wächter antwortet bei ausgeschaltetem Mac; bei Schalter aus verlässt nachweislich nichts den Server (Test); Protokoll und Verbrauch sichtbar.
- Hängt ab von: 6. Schlüssel und Ausgabenlimit in der Console legt Lino an.

### 11 · Agenten-Freigaben vom Handy und Dauerfreigaben (L, vorhandene Karten)

- Karten: `F96206D5` (einzeln vom Handy erlauben) und `5364575A` (Dauerfreigaben). Nicht neu anlegen; diesen Text als Kommentar ergänzen.
- Vorgaben (6.6):
  - Auf den vorhandenen Bestätigungsanfragen und Push. Erlauben darf nur die Person, deren Sitzung fragt. Nie automatisch.
  - Anfrage erscheint in „Für dich“ wie die Anfragen aus Karte 5.
  - Dauerfreigaben je Projekt und Aktionsart (Build-Upload, Push, Merge), für alle Verbindungen der Person im Projekt (A1); vom Eigentümer erteilt, am Projekt sichtbar, jederzeit widerrufbar; der Agent liest sie beim Sitzungsstart.
  - Server-Deploys und App-Store-Veröffentlichungen bleiben ausgenommen.
- Hängt ab von: 5, APNs-Schlüssel.

### 12 · „Ansehen als …“ (M)

- Ziel: Der Eigentümer sieht eine Seite so, wie eine gewählte Person sie sieht (Kapitel 5, 5.4).
- Vorgaben: nur lesend, deutlich als Ansicht gekennzeichnet, keine Aktion im Namen der Person.
- Erledigt, wenn: „Ansehen als Vaty“ für Projekt, Plätze und Seite „Zugriff“ stimmt mit Vatys echter Sicht überein (Vergleichstest); Bilder hell und dunkel.
- Hängt ab von: 6.

### 13 · Deploy-Nacharbeiten (S)

- Ziel: Drei kleine Nacharbeiten am Deploy-Recht (6.2). Kann jederzeit vorgezogen werden.
- Vorgaben:
  - Erklärtext am deaktivierten Knopf für Lesende: „Deploys starten und freigeben braucht Bearbeiten. Lino oder Vaty können das ändern.“
  - Agenten-Befehl „Ziel testen“ verlangt ein Schreib-Recht.
  - Wirkungslose Server-Einstellung „Interne Deploy-Ziele“ entfernen.
  - D1 ändert nichts: eigene Pläne darf man freigeben, Pläne von Agenten gibt ein Mensch frei.
- Erledigt, wenn: alle drei Punkte umgesetzt und getestet; Vertrag angepasst.
- Hängt ab von: nichts.

## Abhängigkeiten für `set_dependencies`

- 5 → 2
- 6 → 1 (`EF38C247`), 5
- 8 → 6, 7
- 9 → 6, 8
- 10 → 6
- 11 (`F96206D5`, `5364575A`) → 5
- 12 → 6
- 2, 3, 4, 7, 13: keine

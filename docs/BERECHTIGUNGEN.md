# Berechtigungen und Teilen

Stand 31.10.2026, Chat und Assistent am 16.12.2026 ergänzt. Verständliche Erklärung des Rechtemodells von Todolino, wo es in der PWA zu finden ist und welche Lücken bewusst offen sind. Die Entscheidung dahinter steht in [ADR 0005](adr/0005-projektrechte.md), die Leitplanken in [IDENTITAET-UND-RECHTE.md](IDENTITAET-UND-RECHTE.md), der Vertrag in `contracts/sharing.yaml`.

## Kurzfassung

- Jedes Projekt hat genau **einen Eigentümer** (eine Person oder ein Team).
- Andere bekommen Zugriff über **Freigaben**: an eine Person oder an ein Team, mit einer von vier **Rollen** (Lesen, Kommentieren, Bearbeiten, Verwalten).
- **Unterprojekte erben** die Freigaben des übergeordneten Projekts. Das lässt sich pro Projekt abschalten.
- Bei mehreren Wegen zum selben Projekt (direkt, über ein Team, geerbt) gilt immer die **stärkste Rolle**. Es gibt keine Verbote und keine Herabstufung.
- Agenten und Apps (MCP/OAuth, Runner) handeln im Namen einer Person und haben **nie mehr Rechte als diese Person**.

## Wo finde ich das in der PWA?

![Teilen-Fenster eines Projekts: Eigentümer, Personen und Teams mit Rolle, Hinzufügen, Wer kann was sehen](../docs-site/screenshots/freigaben.png)

| Wo | Was |
| --- | --- |
| **Projektkopf, Schaltfläche „Teilen“** (Avatar-Stapel und Zahl der Beteiligten), in **beiden** Modi (Klassisch und Projektmanagement) | Teilen-Fenster: Personen und Teams mit Rollen, Hinzufügen, Rolle ändern, Entfernen, Vererbung, „Wer kann was sehen?“, Eigentümerwechsel. Das Projektmenü der Seitenleiste enthält denselben Eintrag. |
| **Projektkopf, Chip „Du: Bearbeiten“** | Die eigene Rolle im Projekt. Der Tooltip erklärt, was sie erlaubt. |
| **Seitenleiste, „Teams“** (mit Zähler für offene Einladungen) | Teams anlegen, Mitglieder einladen und verwalten, Einladungen annehmen oder ablehnen, Team verlassen, Projekte des Teams. |
| **Seitenleiste, „Mit mir geteilt“** | Projekte anderer Personen, mit Symbol und Namen des Eigentümers. Eigene Projekte stehen darüber unter „Meine Projekte“. |
| **Konto, Reiter „Berechtigungen & Zugriff“** | Eine Übersicht: Meine Teams, offene Einladungen, mit mir geteilte Projekte (mit meiner Rolle), von mir geteilte Projekte (wer hat Zugriff), verbundene Apps und Runner, Anmeldung. |
| **Konto, Reiter „Verwaltung“** (nur Administration) | Wiederherstellungscode ausstellen, Konto-ID. |

Fehlende Rechte werden **erklärt, nicht versteckt**: Wer nur lesen darf, sieht oben einen Hinweis und deaktivierte Eingabefelder, Häkchen, Statuswahl und Bearbeiten-Knöpfe. Der Tooltip sagt, was fehlt („Dafür brauchst du die Rolle Bearbeiten.“). Der Server prüft unabhängig davon jede Anfrage; die Oberfläche ist nur die freundliche Seite derselben Regel.

![Sicht einer Person mit der Rolle Lesen: Projekt unter „Mit mir geteilt“, Hinweis, deaktivierte Aktionen](../docs-site/screenshots/geteilt-mit-mir.png)

## Rollen

| Rolle | Darf | Kurz gesagt |
| --- | --- | --- |
| **Lesen** | Projekt, Aufgaben, Kommentare, Projekt-Chat und Verlauf ansehen; Agentenläufe und Pipeline mit Fortschritt; wer Zugriff hat | Zuschauen |
| **Kommentieren** | zusätzlich an Karten schreiben und Rückfragen beantworten, auch die von Agentenläufen (den Projekt-Chat nur mitlesen) | Mitreden |
| **Bearbeiten** | zusätzlich im Projekt-Chat schreiben, Aufgaben anlegen, ändern, abhaken, verschieben, Planung und Kriterien pflegen, Reviews entscheiden (auch von Agentenläufen), Fragen und Reviews übergeben, Aufgaben in den Papierkorb legen und wiederherstellen | Mitarbeiten |
| **Verwalten** | zusätzlich Projekt umbenennen, verschieben, Unterprojekte anlegen, Freigaben und Vererbung ändern | Mitverantworten |

Zusätzlich gibt es **Eigentümerfähigkeiten**, die nicht aus der Rolle folgen:

- Eigentum übertragen (an eine Person oder an ein Team, dessen Administration man ist),
- das Projekt **löschen** (Aufgaben: ab „Bearbeiten“ in den Papierkorb, 30 Tage wiederherstellbar),
- Teamfreigaben verwalten, wenn das Projekt einem Team gehört (nur Teamadministration).

Wer das Projekt besitzt, hat immer „Verwalten“. Kommentare ändert nur die Autorin oder der Autor; löschen darf sie oder er sowie jede Person mit „Verwalten“.

## Vererbung

Ein Unterprojekt übernimmt die Freigaben seiner Eltern, bis zur Wurzel. Im Teilen-Fenster erscheinen diese Zugriffe mit dem Vermerk **„geerbt von <Elternprojekt>“**. Sie sind am Unterprojekt nicht änderbar; der Link führt zum Elternprojekt, wo man sie ändert.

![Teilen-Fenster eines Unterprojekts: geerbte Zugriffe mit Link zum Elternprojekt](../docs-site/screenshots/freigaben-geerbt.png)

Regeln (ausführlich in ADR 0005):

1. Direkte Freigaben am Projekt gelten immer.
2. Ist „Freigaben des übergeordneten Projekts übernehmen“ an, kommen die Freigaben der Eltern dazu.
3. Schaltet man das aus, enden geerbte Rechte an dieser Stelle. Direkte Freigaben und das eigene Eigentum bleiben.
4. Ein Zugang nur zu einem Unterprojekt gibt **keinen** Zugang zu den Eltern oder Geschwistern. Ist das Elternprojekt unsichtbar, wird es in der Navigation als Wurzel gezeigt.
5. Der Abschnitt **„Wer kann was sehen?“** im Teilen-Fenster rechnet alles zusammen (Eigentum, direkte Freigaben, Teams, geerbte Freigaben) und zeigt pro Person die wirksame Rolle samt Quelle.

## Teams

Ein Team ist eine Gruppe von Personen. Wer ein Projekt mit einem Team teilt, gibt allen angenommenen Mitgliedern die gewählte Rolle.

- Teams anlegen darf jede Person. Wer ein Team anlegt, ist **Gründung** und bleibt dauerhaft Administration.
- Einladungen richten sich an Konten. Sie wirken erst, wenn die eingeladene Person sie **annimmt**; sie kann sie auch ablehnen oder später das Team verlassen (die Gründung nicht).
- **Teamadministration** darf Mitglieder einladen und entfernen und Administration vergeben. Das ist unabhängig von der Projektrolle.
- Gehört ein Projekt einem Team, hat jedes angenommene Mitglied mindestens Lesen; die Administration verwaltet die Freigaben.
- Personen finden: Die Suche liefert nur Personen, mit denen schon eine Beziehung besteht (Team, Projekt). Alle anderen lädt man **über die Konto-ID** ein (zu finden im Profil der Person).

![Teams: Mitglieder, Einladung offen, eigene Rolle im Team](../docs-site/screenshots/teams.png)

![Einladung zum Team annehmen oder ablehnen, Zähler an „Teams“](../docs-site/screenshots/teams-einladung.png)

## Berechtigungen im Konto

![Konto, Berechtigungen & Zugriff](../docs-site/screenshots/berechtigungen.png)

Die Übersicht zeigt nur, was das Backend sicher liefert:

- **offene Einladungen** (annehmen oder ablehnen; die eigenen Teams stehen auf derselben Seite darüber),
- **Mit mir geteilt**: Projekt, Eigentümer, meine Rolle,
- **Von mir geteilt**: Projekte, die ich besitze und an andere freigegeben habe, mit den Personen und Teams,
- **Verbundene Apps und Agenten**: Zahl der aktiven OAuth-Verbindungen und Runner-Geräte mit Sprung zur Verwaltung,
- **Anmeldung**: aktive Passkeys und Sitzungen mit Sprung zur Verwaltung.

„Von mir geteilt“ und die Projektliste eines Teams zeigen Projekte, die ich verwalte oder besitze.

## Wer hat Zugriff

Ab „Lesen“ zeigt das Teilen-Fenster alle Beteiligten ([ADR 0055](adr/0055-sichtbarkeit-ab-lesen.md)): Personen und Teams mit Rolle und Herkunft (direkt, Team, geerbt) und die Verbindungen mit Namen und Person.

- Ändern und Entfernen bleibt bei „Verwalten“; eine Verbindung entfernt auch ihr Besitzer.
- Kommt eine Freigabe aus einem Elternprojekt, das man nicht sehen darf, steht dort nur „geerbt“, ohne dessen Namen.
- Rechte und letzte Nutzung fremder Verbindungen sieht nur „Verwalten“.
- Zugangsdaten von Deploy-Zielen (Passwort, Schlüssel) zeigt der Server niemandem.

## Agenten, MCP und Runner

Menschlicher Login, MCP/OAuth und Runner sind getrennte Rollen. Der wirksame Zugriff eines Agenten ist die **Schnittmenge** aus

1. den aktuellen Rechten der Person, in deren Namen er handelt,
2. den bei der Zustimmung gewählten **Scopes** (lesen, schreiben, kommentieren),
3. den von der Person **zugelassenen Projekten**: ausdrücklich gewählt, über ihre Projektgruppen oder als „alle meine außer“ (ADR 0037, serverseitig an einer Stelle aufgelöst; mit dem Haken „mit Unterprojekten“ auch alle Unterprojekte, spätere eingeschlossen, ADR 0056),
4. bei lokalen Läufen der Runner-Bindung und der Freigabe am Mac.

Verliert die Person Rechte, verliert der Agent sie sofort; er kann seine Rechte nie selbst erweitern. „Aufgabe bearbeiten“ erlaubt nicht, Code auszuführen; das Starten von Agentenläufen ist eine eigene Fähigkeit (siehe „Agenten starten“). Maßgeblich ist immer das **aktuelle** Eigentum (Eigentümer laut Freigabe-Einstellungen, bei Teamprojekten die Teamadministration), nie das Erstellerfeld des Projekts. Bei einem **Eigentümerwechsel** endet die Runner-Fähigkeit der früheren Eigentümerin sofort: Bindungen und Aufträge werden bei jeder Nutzung neu gegen das aktuelle Eigentum geprüft (Anlegen, Freigeben, Anfordern, Heartbeat usw. scheitern). Im selben Schritt werden offene Aufträge ihrer Geräte (wartend, übernommen, laufend, wartet auf Antwort) abgebrochen und deren Läufe gesperrt (der Repository-Platz bleibt belegt, bis der Runner das Ende bestätigt, wie bei „Stoppen“); Bindungen ohne Verlauf werden gelöscht, solche mit Verlauf bleiben als wirkungslose Zeilen. Begründung: Abbrechen ist sicherer als stilles Neuautorisieren, weil das Gerät der früheren Eigentümerin weiter ihr gehört und die neue Eigentümerin ihre eigenen Geräte bindet. Weitere Folge: Aufgaben, die eine andere Person angelegt hat, dürfen vom Runner des aktuellen Eigentümers bearbeitet werden (die Prüfung „Aufgabe vom Gerätebesitzer erstellt“ entfiel).
 Verbindungen und Geräte sind einzeln widerrufbar (Konto, „Verbundene Anwendungen“, und Seite „Agenten“).

## Agenten starten (Karte 4F2C1AE5)

Der Eigentümer legt je Projekt unter „Teilen“ fest, wer Agenten starten darf (`agentStart`): nur Eigentümer (Standard), ab Verwalten, ab Bearbeiten.

| Frage | Regel |
| --- | --- |
| Wer stellt es um? | Nur der Eigentümer, bei Teamprojekten die Teamadministration. Über MCP: enger stellen direkt, erweitern nur nach Bestätigung. Eine Freigabe über MCP, deren Rolle das Startrecht mitbringt, braucht ebenfalls eine Bestätigung |
| Wofür gilt es? | Nur für dieses Projekt, nicht für Unterprojekte |
| Was darf man damit? | Eigene Läufe auf dem eigenen Mac binden, starten, fortsetzen, stoppen, beantworten |
| Läufe anderer | Sehen ab „Lesen“, Rückfragen beantworten ab „Kommentieren“, Ergebnis entscheiden ab „Bearbeiten“ ([ADR 0055](adr/0055-sichtbarkeit-ab-lesen.md)). Stoppen kann nur der Eigentümer. Fortsetzen kann nur, wer gestartet hat, weil der Lauf auf dessen Mac arbeitet |
| Automatische Starts | Bleiben beim Eigentümer |
| Recht verloren | Offene Läufe der Person in diesem Projekt enden sofort (Regel enger, Rolle gesenkt, Freigabe weg, Projekt verschoben) |
| Eigentümerwechsel | Setzt auf „Nur Eigentümer“ zurück |

Eine Ablehnung nennt in einem Satz, wer starten darf und wer es ändern kann.

## Chat und Assistent

(Konzept `design/ux-konzept/konzept.md` §10, [ADR 0049](adr/0049-claude-api-anbindung.md) bis [0052](adr/0052-assistent-kommentar-und-auftrag.md). Was dabei an Anthropic geht, steht in [PWA-DATENSCHUTZ.md](PWA-DATENSCHUTZ.md#kartentexte-gehen-an-anthropic).)

Zwei Dinge heißen „Assistent“: der **Assistent in der Seitenleiste** (persönliche Gespräche, läuft über einen Runner) und der **Server-Assistent**, der als „Todolino-Assistent“ auf Kartenkommentare antwortet (läuft über die Claude-API, je Projekt freigegeben).

### Reiter „Chat“ im Projekt

| Rolle | Projekt-Chat | Gespräch an einer Karte |
| --- | --- | --- |
| Lesen | mitlesen | mitlesen |
| Kommentieren | mitlesen | schreiben |
| Bearbeiten, Verwalten | schreiben | schreiben |

- Der Server erzwingt das, nicht nur die Oberfläche. Ein Gespräch an einer Karte ist derselbe Kartenchat wie an der Karte.
- Eigene Nachrichten im Projekt-Chat kann auch nach einer Herabstufung auf „Kommentieren“ noch ändern und löschen, wer sie geschrieben hat.
- Verweist eine Nachricht auf eine Karte, die die lesende Person nicht sehen darf, zeigt die PWA „Karte ohne Zugriff“. Das ist nur die Anzeige: Im gespeicherten Nachrichtentext steht der Titel, den die schreibende Person eingefügt hat.

### Wer den Assistenten in der Seitenleiste hat

- Nur Konten auf der Liste unter Einstellungen › Verwaltung › Assistent. Ein Administratorkonto zählt ohne Eintrag nicht.
- Administratoren tragen Konten ein und nehmen sie heraus. Wer nicht auf der Liste steht, kann über „Bei Lino anfragen“ anfragen.
- Vorgabe (4.12.): Lino und ein Teammitglied, keine weiteren Nutzer. Das ist eine Regel für die Pflege der Liste; der Server begrenzt die Zahl nicht. Bei der Einrichtung steht das erste Administratorkonto darauf.
- Ein Verbrauchskontingent gibt es dafür nicht (höchstens 10 offene Fragen je Konto).

### Was der Assistent in der Seitenleiste darf

- Er liest nur, was die fragende Person in dem Moment lesen darf, in dem die Frage bearbeitet wird. Der Server stellt den ganzen Text zusammen, über dieselbe Projektprüfung wie REST und MCP. Kundenprojekte werden nicht gesondert behandelt, einen Schalter je Projekt gibt es nicht.
- Er hat keine Werkzeuge und ändert selbst nichts. Einen **Kommentar an eine Karte** oder einen **Auftrag ans Brain** schlägt er nur vor; gesendet wird erst, wenn die Person tippt. Dafür braucht sie an der Karte mindestens „Kommentieren“. Der Kommentar steht unter ihrem Namen.
- Ein Auftrag ans Brain ist ein solcher Kommentar („Auftrag ans Brain: …“) plus eine Zeile in #brain der Konten mit Brain-Vollmacht (ohne Vollmacht: des ältesten Administrators), mit Absender, Projekt, Karte und Wortlaut.
- Reviews entscheiden, Fragen beantworten, Freigaben ändern, löschen oder deployen kann er nicht: Dafür gibt es keinen Weg.
- Gibt ein Administrator seinen Runner frei (er muss selbst auf der Liste stehen), beantwortet dieser auch die Fragen der anderen Konten der Liste, jede nur mit den Rechten der fragenden Person.

### Wem die Gespräche gehören

- Jedes Gespräch gehört einem Konto. Über Todolino kann es niemand sonst lesen, auch keine Administration und kein Projekteigentümer (fremde Gespräche sind „nicht gefunden“). Den Text einer Frage bekommt aber der Runner, der sie beantwortet, und wer die Datenbank betreibt, kann ihn dort lesen.
- Einzeln löschbar („Löschen“ in der Liste der Gespräche). Bereits gesendete Kommentare und Aufträge bleiben an der Karte und in #brain.
- Im Datenexport enthalten (`GET /v1/me/export`, ohne zurückgezogene Fragen).
- Beim **Löschen** des Kontos werden sie mitgelöscht. „Konto sperren und anonymisieren“ löscht sie **nicht**; sie bleiben gespeichert, aber niemand kann sich mehr mit dem Konto anmelden.
- Sie verfallen nicht von selbst.
- Wer von der Liste genommen wird, sieht frühere Gespräche nicht mehr; sie bleiben gespeichert und stehen im Export.
- Gespeicherte Antworten werden nicht nachträglich gefiltert: Verliert eine Person den Zugriff auf ein Projekt, stehen frühere Antworten dazu weiter in ihrem Gespräch und gehen bei einer Folgefrage dort als Verlauf mit.

### Server-Assistent (Antworten im Kartenchat)

- Er ist aus, solange kein Anthropic-Schlüssel eingerichtet oder kein Projekt freigegeben ist. Administratoren haken Projekte unter Verwaltung › Claude-API einzeln an (Standard: keines); Kundenprojekte gehören nicht hinein. Unterprojekte sind nicht automatisch dabei.
- In freigegebenen Projekten löst jeder Kommentar einer Person an einer Karte ihn aus, unabhängig von der Liste oben. Projekt-Chat und Kommentare von Agenten lösen nichts aus.
- Er ändert nichts außer seiner Antwort im selben Gespräch. Sie erscheint als Agenten-Kommentar „Todolino-Assistent“ (technisch unter dem Konto des Projekteigentümers).
- Den Projektstand (Titel, Notizen, offene Fragen) bekommt er nur, wenn die fragende Person das Projekt lesen darf.

## Unteraufgaben und Projektgrenzen

Eine Verknüpfung Unteraufgabe zu übergeordneter Aufgabe gilt nur innerhalb eines Projekts. Beim Verschieben einer Aufgabe in ein anderes Projekt werden ihre Verknüpfung zum Elternteil und die ihrer Unteraufgaben gelöst. Lesepfade (Aufgabenkontext, Command Center, MCP) vertrauen der Verknüpfung nie allein: Unteraufgaben zählen nur im selben Projekt wie ihr Elternteil, damit ein Leser des alten Projekts nichts aus einem verschobenen Kind erfährt. Bestandsdaten bereinigt die Migration `ClearCrossProjectSubtaskLinks`; bis dahin filtern die Leser.

## Karte in ein anderes Projekt verschieben

(Karte `B48A82D3`; REST `PATCH /v1/tasks/{id}` mit `projectID`, MCP `update_task`, PWA-Kartenmenü „Verschieben nach …“)

- **Rechte:** Bearbeiten in Quelle und Ziel. Unsichtbares Projekt: 404; sichtbar ohne Bearbeiten: 403. Die PWA bietet nur Ziele mit Bearbeiten an, ohne Bearbeiten an der Karte keinen Menüpunkt. MCP zusätzlich: beide Projekte in der Verbindung, keine Karte mit offener Frage oder offenem Review.
- **Zieht mit:** Beschreibung, Kommentare, Anhänge, Kriterien, Fragen, Reviews, Notizen, Entscheidungen, Aktivität, Etiketten, Termine, Wiederholung, Plan-Text und Planschritte, Plan-Schlüssel (außer im Ziel schon vergeben).
- **Spalte:** die Spalte des Ziels, die zum Status passt (Ziel ohne Spalten: ohne Spalte).
- **Unteraufgaben:** mit `withSubtasks: true` (so die PWA) ziehen sie mit und bleiben verknüpft; ohne den Schalter (MCP, Sync, ältere Clients) bleiben sie zurück und werden gelöst. Eine einzeln verschobene Unteraufgabe wird vom Elternteil gelöst.
- **Wird entfernt:** Abhängigkeiten und Meilensteine zu Karten, die zurückbleiben; Verknüpfungen unter gemeinsam verschobenen Karten bleiben.
- **Zuständigkeit:** bleibt nur, wenn die Person das Zielprojekt sehen darf (ADR 0043). Die einmalige Erlaubnis zum automatischen Start verfällt.
- **Planfreigabe:** Verlangt das Ziel eine Freigabe, wartet ein freigegebener Plan dort erneut.
- **Runner:** 409 `agent_work_open`, solange ein Auftrag offen ist (auch wartend auf Abnahme), ein Lauf nicht als beendet bestätigt ist oder eine Pipeline-Ausführung läuft. Ausgenommen sind Läufe widerrufener Geräte und früherer Besitzer; diese bleiben nach dem Verschieben abschließbar. Der Auftragsverlauf bleibt beim Quellprojekt und zeigt den Titel nur, wer die Karte noch lesen darf.

## Klassisch und Projektmanagement

Der Modus eines Projekts („Anzeige“) ändert nur die **Darstellung**: Klassisch zeigt reine Aufgabenliste und Board, Projektmanagement zusätzlich Überblick, Meilensteine, Agenten und Sync. Er ändert **keine Rechte**. Die Schaltfläche „Teilen“, die eigene Rolle und die Erklärung fehlender Rechte stehen in beiden Modi.

## Warum fiel das System bisher nicht auf?

Befund vom 31.10.2026, bevor die Oberfläche überarbeitet wurde:

- Das Backend kannte Teams, Rollen, Vererbung und die Sichtbarkeitsprüfung bereits (ADR 0005), die PWA hatte `SharingPanel`, `TeamsView` und `PersonPicker`.
- Der Einstieg war aber ein unscheinbarer, schmaler Textknopf „Teilen“ in der Kopfleiste (auf dem Handy nur ein Symbol) und ein Eintrag im Dreipunkt-Menü eines Projekts. „Teams“ lag versteckt unter „Mehr“ in der Seitenleiste.
- Fremde Projekte sahen aus wie eigene: kein Hinweis, wem sie gehören und welche Rolle man hat. Fehlende Rechte führten zu Fehlermeldungen oder fehlenden Wirkungen statt zu einer Erklärung.
- Im Konto stand nur die Konto-ID mit einem Satz zur Einladung; eine Übersicht „Wer darf was“ gab es nicht.
- Das Fenster selbst zeigte Roh-IDs statt Namen, keine Erklärung der Rollen und keine Vererbung.

## Verwaltung (Administration)

Vorhanden und im Reiter „Verwaltung“ gebündelt: Wiederherstellungscode für ein Konto ausstellen und die eigene Konto-ID. Der Reiter ist für Nicht-Administratoren sichtbar, erklärt dort aber nur, dass der Bereich Administratoren vorbehalten ist.

## Lücken und Vorschläge

Nichts hiervon ist umgesetzt; es sind Vorschläge zur Entscheidung. Nutzerliste, Sperren, Löschen und Datenexport sind inzwischen gebaut, siehe [VERWALTUNG.md](VERWALTUNG.md).

**Backend fehlt (bewusst nicht gebaut):**

| Lücke | Vorschlag |
| --- | --- |
| Freigaben eines Teams einsehen | `GET /v1/teams/{id}/projects` (nur Projekte, die der anfragenden Person sichtbar sind); heute sieht man nur, was man selbst verwaltet |
| Alle Zugriffe von mir aus einer Hand | `GET /v1/me/access` mit „mit mir geteilt“, „von mir geteilt“ und Rollen in einer Antwort, statt je Projekt Grants zu lesen |
| Einladung unregistrierter Personen in ein Team | Einladungslink mit Rolle, der Registrierung und Annahme verbindet |
| Verlauf der Rechteänderungen | Audit-Ereignisse „Freigabe erteilt/entzogen, Eigentum übertragen“ im Aktivitätsfeed |
| Ablaufdatum für Freigaben | optionales `expiresAt` je Freigabe (Gäste, Projekte auf Zeit) |

**Roadmap-Ideen für das Rechtemodell:**

- **Zuweisungen an Personen**: „Wer macht das?“ je Aufgabe, mit Filter „Mir zugewiesen“ und Benachrichtigung. Setzt voraus, dass die zugewiesene Person das Projekt sehen darf; Zuweisung ist keine Freigabe.
- **Feinere Rollen**: etwa „Gast“ (nur eigene und zugewiesene Aufgaben), „Kommentieren und Status ändern“ (Abhaken ohne Bearbeiten), „Nur Aufgaben anlegen“. Rollen weiter als Rang statt freier Rechtematrix halten, damit die Erklärung einfach bleibt.
- **Nutzerverwaltung** mit Rollen auf Instanzebene (Administration, Mitglied, Gast) statt des einzelnen Admin-Flags.
- **Teams mit Untergruppen** und Rollen im Team (Mitglied, Betrachter).
- **Freigabelinks** (nur Lesen, mit Ablauf) für Außenstehende.

## Performance

Der Rechte-Snapshot (`SharingAccess.snapshot()`, genutzt von `/v1/projects`, `/v1/tasks`, Agentenliste) lädt nur, was für das Konto zählen kann: eigene Projekte, Projekte seiner akzeptierten Teams, Projekte mit Freigabe für das Konto oder seine Teams, dazu alle Nachfahren (geerbte Rechte) und alle Vorfahren (Vererbungskette, versteckte Eltern), samt Sharing-Zeilen und Freigaben nur dieser Projekte. Alle anderen Projekte haben für das Konto keine Rolle. Das Ergebnis ist identisch zu `SharingAccess.visibility` (Äquivalenztest `SharingSnapshotEquivalenceTests`). Ein Zyklus ohne Bezug zum Konto wird nicht mehr berührt.

`SyncRecorder.visibility(on:)` (Vorher/Nachher-Vergleich unter der Graph-Sperre, auch bei `/v1/teams`-Änderungen) bildet je Konto einen begrenzten Snapshot statt einer Prüfung je Konto und Projekt; `readers(of:)` lädt nur die Vererbungskette des Projekts und die betroffenen Konten. Messung (SQLite, 3000 fremde und 50 eigene Projekte): Snapshot 6 ms statt 96 ms für das frühere Vollladen.

Offen: Der Vorher/Nachher-Vergleich läuft noch über alle Projekte (je Konto begrenzt, aber ohne Einschränkung auf den betroffenen Teilbaum).

## Screenshots

Die Aufnahmen entstanden mit erfundenen Demo-Daten gegen ein frisches Backend, Desktop, Dunkel und Mobil, siehe Seite „Screenshots“ der Dokumentation. Das alte Aufnahmeskript ist entfernt (ADR „Aufräumen“ vom 17.12.2026); neue Bilder kommen aus den E2E-Specs unter `web/e2e/`.

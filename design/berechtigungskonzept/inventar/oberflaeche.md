# Inventar: Wo die Oberfläche je nach Person, Rolle, Team oder Verbindung sperrt, versteckt oder nur liest

Stand: Code im Worktree `t3-b605f6df-ebcdce04fc523f0f` (nur gelesen, nichts geändert, nichts ausgeführt). PWA unter `web/src/lib/…` (Pfade unten ohne dieses Präfix), Apple-App im Repo `…/Xcode/todo`.

Lesehilfe zu "Art":
- **erklärt**: Text steht in der Oberfläche (wörtlich zitiert). Zusatz "(nur Tooltip)": Erklärung steht im `title` und ist auf Touch-Geräten nicht erreichbar.
- **stumm gesperrt**: ausgegraut, schreibgeschützt oder ohne Wirkung, ohne Text oder ohne Weg zur Lösung.
- **ausgeblendet**: Bedienelement oder Bereich ist gar nicht da.

Grundregeln aus dem Code (damit die Tabellen kurz bleiben): `lib/access.ts` (Rollen lesen < kommentieren < bearbeiten < verwalten), `access.need` = "Dafür brauchst du die Rolle {role}." wird meist nur als `title` gesetzt. Ungeschützte Aktionen enden nach dem Klick in `error.forbidden` = "Dafür fehlt dir die Berechtigung." (kein Hinweis, wen man fragen kann). Zugriffsanfragen gibt es nur für MCP-Verbindungen (`AccessRequestCard`), nie für Personen.

Abweichung zur Doku: `docs/BERECHTIGUNGEN.md` behauptet "Fehlende Rechte werden erklärt, nicht versteckt" und dass der Bereich "Verwaltung" für Nicht-Admins sichtbar sei. Beides stimmt nur teilweise (siehe N1, N2 und die Liste unten).

---

## 1. Navigation

| Nr. | Stelle | Für wen eingeschränkt | Art | Weg zur Lösung? | Fundstelle | Bild |
|---|---|---|---|---|---|---|
| N1 | Einstellungen: Gruppe "Verwaltung" (Konten, Einladungen, Server, Mail) | Alle ohne Admin-Flag | ausgeblendet | Nein, kein Hinweis, dass es sie gibt | `settingsNav.ts:81-86`, `components/SettingsView.svelte:39` (`visibleGroups(isAdmin)`) | Bild 4.26 |
| N2 | Direkter Aufruf eines Verwaltungs-Eintrags per URL | Nicht-Admins | erklärt: "Dieser Bereich ist nur für Administratoren." | Nein (kein Verweis auf Admin/Kontakt) | `components/SettingsView.svelte:42`, `i18n/de-settings.ts` (`settings.denied`) | Bild 4.27 |
| N3 | Projektliste links: Menü "Umbenennen" / "Unterprojekt" | Rollen unter Verwalten | erklärt (nur Tooltip): "Dafür brauchst du die Rolle Verwalten." (aus `access.need`) | Nein | `components/ProjectItem.svelte:51,180-184` | Bild 4.32 |
| N4 | Projektliste: "Löschen" | Alle außer Eigentümer | stumm gesperrt, Tooltip ist falsch: zeigt den Text von "Eigentum übertragen" statt eines Löschtexts | Nein | `components/ProjectItem.svelte:52,186` | Bild 4.4 |
| N5 | Projektliste: "Eigentum übertragen" | Alle außer Eigentümer | erklärt (nur Tooltip), Text für Eigentümer-Recht | Nein | `components/ProjectItem.svelte:52,186` | kein Bild: der Punkt steht nicht im Projektmenü, nur im Teilen-Fenster (Bild 4.9) |

## 2. Projekt / Board / Karte

| Nr. | Stelle | Für wen eingeschränkt | Art | Weg zur Lösung? | Fundstelle | Bild |
|---|---|---|---|---|---|---|
| P1 | Banner oben im Projekt | Rolle unter Verwalten (geteiltes Projekt) | erklärt: "Du hast in diesem Projekt die Rolle {role}: {help} Änderungen, die mehr erfordern, sind ausgegraut." plus "Wer das Projekt verwaltet, kann dir eine höhere Rolle geben." | Nur Hinweis, kein Button "Rolle anfragen" | `components/ProjectPage.svelte:466`, `i18n/de.ts` (`access.banner`, `access.bannerShare`) | Bild 4.1, Bild 4.33 |
| P2 | Rollenchip am Projekt | Alle mit Rolle | erklärt (nur Tooltip): "Deine Rolle in diesem Projekt: {role}. {help}"; Eigentümer: "Das Projekt gehört dir. Du darfst alles, auch löschen und das Eigentum übertragen." | Nein | `components/RoleChip.svelte:16` | Bild 4.34 |
| P3 | Projektname und Beschreibung (schreibgeschützt) | Rolle unter Verwalten | stumm gesperrt (`readonly`, kein Text) | Nein | `components/ProjectPage.svelte:453` | Bild 4.34 |
| P4 | "Aufgabe anlegen" im Projekt | Rolle unter Bearbeiten | erklärt (nur Tooltip): "Dafür brauchst du die Rolle Bearbeiten." | Nein | `components/ProjectPage.svelte:72,412-413` | Bild 4.1, Bild 4.5 |
| P5 | Board: Karten ziehen | Rolle unter Bearbeiten | stumm gesperrt (`draggable` aus, kein Text) | Nein | `components/ProjectBoard.svelte:319` | kein Bild: Ziehen ist eine Bewegung; die Karte bewegt sich nicht und es erscheint kein Text (Board: Bild 4.5) |
| P6 | Board: Spalten- und Kartenmenü ("nach oben", "verschieben") | Rolle unter Bearbeiten | erklärt (nur Tooltip, `needEdit`) | Nein | `components/ProjectBoard.svelte:364,369` | Bild 4.6 |
| P7 | Board: Spalte anlegen, umbenennen, Schaltflächen am Spaltenkopf | Rolle unter Bearbeiten bzw. Verwalten | stumm gesperrt (`disabled`, an diesen Stellen kein `title` gefunden) | Nein | `components/ProjectBoard.svelte:330,501,526` | Bild 4.5, Bild 4.35 |
| P8 | Listenansicht (TaskPanel): Abhaken, Bearbeiten, Eingabefelder | Rolle unter Bearbeiten | gemischt: Bearbeiten-Knopf erklärt (nur Tooltip), Eingabe und Häkchen stumm | Nein | `components/TaskPanel.svelte:125,155,167,186` | Bild 4.36 |
| P9 | Karte: Titel und Beschreibung | Rolle unter Bearbeiten | stumm gesperrt (`InlineEdit` mit `readonly`, ohne Hinweis) | Nein | `components/card/CardDetailBody.svelte:425,513`, `components/card/InlineEdit.svelte:85` | Bild 4.2 |
| P10 | Karte: Status-Schalter und Teilaufgaben anlegen | Rolle unter Bearbeiten | stumm gesperrt (`disabled`, bzw. Teilaufgaben-Feld fehlt) | Nein | `components/card/CardDetailBody.svelte:418,529` | Bild 4.2 |
| P11 | Karte: "Aufgabe löschen" im Kartenmenü | Eigentümer-Recht, im Menü nicht geprüft | offen; Fehlschlag erst nach Klick: "Dafür fehlt dir die Berechtigung." | Nein | `components/card/CardDetailBody.svelte:353`, `i18n/de.ts:123` | Bild 4.3 |
| P12 | Karte: Zuständig-Feld ("Zuständig") | Wer nicht zuweisen darf | stumm gesperrt (Name statt Auswahl, kein Text) | Nein | `components/card/AssigneeField.svelte:15,55` | Bild 4.2 |
| P13 | Frage/Review: "Weitergeben" | Rollen/Runner, die nicht weitergeben dürfen | ausgeblendet | Nein | `components/Responsibility.svelte:33-35`, `assignment.ts` | Bild 4.24, Bild 4.38 |
| P14 | Projektkommentare: Eingabe | Rolle unter Kommentieren | erklärt: "Mit deiner Rolle kannst du Kommentare lesen, aber nicht schreiben." | Nein | `components/ProjectComments.svelte:113`, `i18n/de.ts:758` | Bild 4.7, Bild 4.37 |
| P15 | Kalender / Planung: Termine ändern | Rolle unter Bearbeiten | Im Kalender sichtbar gesperrt (Zusatz „nur lesbar“, nicht ziehbar), ohne Grund. In der Karte sieht das Datum änderbar aus; Fehler nach dem Klick | Nein | `components/CalendarView.svelte`, `calendar.ts` | Bild 4.31 |
| P16 | Pipeline-Reiter der Karte: Entscheidungen | Rolle unter Bearbeiten | erklärt (Lesehinweis `pipeline-read-only`) | Nein | `components/card/CardPipeline.svelte:238`, `:215,254` | Bild 4.14, Bild 4.50 |
| P17 | Pipeline-Ausführung: Start, Fortsetzen, Stoppen | Alle außer Eigentümer und Projekte ohne Bindung | ausgeblendet (Abschnitt fehlt ganz, wenn keine Ausführung läuft) | Nein; bei laufender Ausführung: "Fortsetzen und Stoppen kann nur der Projekteigentümer." | `pipelineExecution.ts:93`, `components/card/CardDetailBody.svelte:158,259,605`, `components/card/CardExecution.svelte:32` | kein Bild: der Abschnitt fehlt ganz (Abwesenheit); zum Vergleich wäre ein gekoppelter Mac mit Repository nötig |
| P18 | Pipeline: "Wiederholen" bei laufender Ausführung | Nicht-Eigentümer | erklärt: "Wiederholen merkt den Schritt vor. Er läuft erst, wenn der Projekteigentümer fortsetzt." | Nein | `pipelineExecution.ts:100`, `components/card/CardPipeline.svelte:35,105,178` | kein Bild: braucht eine laufende Ausführung auf einem gekoppelten Mac |
| P19 | Automatischer Start der Karte (Schalter) | Alle außer Eigentümer | erklärt: "Nur der Eigentümer des Projekts kann automatische Starts erlauben." | Nein | `components/AutoStartToggle.svelte:118,120`, `i18n/de-autostart.ts:16` | Bild 4.12 |
| P20 | Projekt-Pipelineeinstellungen | Rolle unter Verwalten | erklärt: "Du kannst die Einstellungen ansehen. Ändern können sie nur Personen mit Verwaltungsrecht in diesem Projekt." (Felder `disabled`) | Nein | `components/ProjectPipelineSettings.svelte:63,67,85,138`, `i18n/de-pipeline.ts:170` | Bild 4.15 |
| P21 | Briefing für Agenten bearbeiten | Rolle unter Verwalten | stumm gesperrt; Text "Das Briefing bearbeiten darf nur, wer das Projekt verwaltet." ist vorhanden, wird aber nicht benutzt | Nein | `components/overview/AgentBriefPanel.svelte`, `i18n/de.ts:989` (`cc.brief.readonly`) | Bild 4.8, Bild 4.51 |

## 3. Teilen / Teams

| Nr. | Stelle | Für wen eingeschränkt | Art | Weg zur Lösung? | Fundstelle | Bild |
|---|---|---|---|---|---|---|
| T1 | Knopf "Teilen" samt Zähler | Zähler zeigt für Nicht-Verwalter nur den Eigentümer | irreführend (Zahl stimmt nicht mit den Freigaben überein) | Nein | `components/ShareButton.svelte:23,60` | Bild 4.10 |
| T2 | Freigabe-Dialog: Rolle ändern, Person/Team hinzufügen, Entfernen | Rolle unter Verwalten | ausgeblendet (`{#if canManage}`), Rolle nur statisch | Nein (kein "Verwalter fragen") | `components/SharingPanel.svelte:236,282` | Bild 4.9 |
| T3 | Freigabe-Dialog: Hinweis ohne Verwalten | Rolle unter Verwalten | erklärt (Text `no-manage`), aber "Wer kann was sehen?" nennt für Nicht-Verwalter nur den Eigentümer | Nein | `components/SharingPanel.svelte:278-279,337,341` | Bild 4.52 |
| T4 | Geerbte Freigaben (Unterprojekt) | Wer am Unterprojekt verwaltet, am Elternprojekt aber nicht | erklärt: „Zugriffe von übergeordneten Projekten sind für dich nicht einsehbar: Dafür brauchst du dort die Rolle Verwalten.“ (`inherited-unknown`) | Nein | `components/SharingPanel.svelte:278` | Bild 4.53 |
| T5 | "Eigentum übertragen" im Freigabe-Dialog | Alle außer Eigentümer | erklärt (Text `transferNotAllowed`) | Nein | `components/SharingPanel.svelte:396` | Bild 4.9 |
| T6 | Teams: Mitglieder einladen, Rolle ändern, Team löschen | Alle außer Team-Admin | ausgeblendet bzw. gesperrt je nach Aktion, Hilfetext zur Teamrolle (`team-role-help`) vorhanden | Nur Rollenhilfe, kein Kontakt zum Admin | `components/TeamsView.svelte:38,164,166,184-185` | Bild 4.11, Bild 4.54 |
| T7 | Teams: Projektliste eines Teams | Nur Projekte, die du sehen darfst | ausgeblendet (andere Projekte des Teams fehlen ohne Hinweis) | Nein | `components/TeamsView.svelte:35,204` | Bild 4.54 (Linos Sicht; bei Vaty fehlen fremde Projekte ohne Hinweis) |
| T8 | Konto > Berechtigungen: "Von mir geteilte Projekte" | Abfrage kappt bei 40 Projekten | ausgeblendet (Rest fehlt ohne Hinweis) | Nein | `accessOverview.ts:5,8`, `components/AccessOverview.svelte` | Bild 4.21 |

## 4. Konto

| Nr. | Stelle | Für wen eingeschränkt | Art | Weg zur Lösung? | Fundstelle | Bild |
|---|---|---|---|---|---|---|
| K1 | Konto > Berechtigungen & Zugriff (Übersicht) | alle, zeigt nur das eigene | erklärt (`access.intro`, Leerzustände "Niemand hat ein Projekt mit dir geteilt.") | Ja, Links "Teams verwalten", "Zugriff ändern" | `components/AccessOverview.svelte`, `i18n/de.ts:1184-1215` | Bild 4.21 |
| K2 | Admin-Seite "Verwaltung" in `access.admin.*` | Nicht-Admins | ungenutzt: Texte `access.admin.denied` ("Dieser Bereich ist nur für Administratoren.") und `access.admin.gaps` existieren, werden nicht angezeigt | Nein | `i18n/de.ts:1216-1220` | kein Bild möglich: der Text erscheint an keiner Stelle |
| K3 | Benachrichtigungen, E-Mail, Passkeys, Sitzungen | keine Rolle nötig | nicht eingeschränkt (nur eigene Daten) | – | `components/NotificationSettings.svelte`, `components/EmailSettings.svelte` | Bild 4.55 |

## 5. Verbindungen / Agenten / Runner

| Nr. | Stelle | Für wen eingeschränkt | Art | Weg zur Lösung? | Fundstelle | Bild |
|---|---|---|---|---|---|---|
| V1 | Agenten > Verbindung an Projekt binden (Auswahlliste) | Liste zeigt alle Projekte, auch ohne Recht | offen; Fehlschlag danach nur als allgemeiner Fehler "Dafür fehlt dir die Berechtigung." | Nein | `components/AgentsView.svelte` | Bild 4.16 |
| V2 | Projektauswahl einer Verbindung | Nur eigene und freigegebene Projekte | ausgeblendet (andere Projekte fehlen) | Ja für MCP-Verbindungen: Zugriffsanfrage "Für dich" | `components/ProjectSelectionPicker.svelte`, `components/overview/AccessRequestCard.svelte` | Bild 4.56 |
| V3 | Zugriffsanfrage einer Verbindung auf ein Projekt | Eigentümer/Verwalter entscheiden | erklärt (Karte in "Für dich") | Ja (Annehmen/Ablehnen) | `components/overview/AccessRequestCard.svelte`, `components/ForYouView.svelte` | Bild 5.7 (Eintrag nachgestellt) |
| V4 | Runner: Gerät starten/Ordner wählen für Karte | Nur Eigentümer des Projekts (`mayStart`) | ausgeblendet (siehe P17) | Nein | `components/card/CardDetailBody.svelte:158` | Bild 4.57, Bild 4.13 |
| V5 | OAuth-Anwendungen widerrufen | Nur eigene | nicht eingeschränkt | – | `components/OAuthGrants.svelte` | Bild 4.58 |
| V6 | Webhook-Seite ohne Schlüssel/Adresse | Konto-weit | erklärt (Leerzustände) | Ja (Schlüssel anlegen) | `components/WebhookPage.svelte`, `i18n/de-webhook.ts` | Bild 4.59 |
| V7 | GitHub verbinden/Repositories | pro Nutzer | erklärt (Fehler bei Ablehnung: "Du hast die Freigabe bei GitHub abgelehnt. Es wurde nichts verbunden.") | Ja (erneut verbinden) | `components/GitHubPage.svelte`, `i18n/de-github.ts:31` | Bild 4.60 |
| V8 | Gehirn/Mandat ("Brain") | Konto-weit | erklärt über Leerzustände | Ja | `components/BrainMandatePage.svelte`, `i18n/de-brain-mandate.ts` | Bild 4.61 |

## 6. Deploy

| Nr. | Stelle | Für wen eingeschränkt | Art | Weg zur Lösung? | Fundstelle | Bild |
|---|---|---|---|---|---|---|
| D1 | Deploy-Ziele: Anlegen und Ändern | Rolle unter Verwalten | erklärt: "Ziele anlegen und ändern dürfen nur Personen mit der Rolle „Verwalten“." plus "Hochladen, Freigeben, Holen und Löschen dürfen Personen mit der Rolle „Bearbeiten“ oder höher." | Nein (kein Kontakt) | `components/deploy/DeployTargets.svelte:341-342`, `i18n/de-deploy.ts:128-129` | Bild 4.19 |
| D2 | Knopf "Ziel hinzufügen" im Reiter | Rolle unter Verwalten | ausgeblendet (`{#if canManage}`) | Nein | `components/deploy/DeployTab.svelte:55` | Bild 4.62 |
| D3 | Vergleich: ohne Recht Bearbeiten | Rolle unter Bearbeiten | erklärt: "Zum Vergleichen brauchst du das Recht „Bearbeiten“." | Nein | `components/deploy/DeployComparison.svelte:491-492`, `i18n/de-deploy.ts:85` | Bild 4.18 |
| D4 | Hochladen/Freigeben mit Rolle zwischen Lesen und Bearbeiten | Rolle unter Bearbeiten | erklärt, in zwei Zuständen: Im Reiter ohne geöffneten Vergleich steht „Zum Vergleichen brauchst du das Recht ‚Bearbeiten‘.“ (Bild 4.63). Im geöffneten Vergleich steht "Mit deinen Projekt-Rechten kannst du den Stand ansehen und Server-Dateien holen."; dieser Zustand braucht einen echten Zielserver und hat kein Bild | Nein | `components/deploy/DeployComparison.svelte:577-578`, `i18n/de-deploy.ts:84` | Bild 4.63 (erster Zustand) |
| D5 | Plan freigeben (Plan-Liste) | Rolle unter Bearbeiten | erklärt: "Freigeben dürfen Personen mit der Rolle „Bearbeiten“ oder höher. Deine Rolle reicht dafür nicht." | Nein | `components/deploy/DeployPlans.svelte:43`, `i18n/de-deploy.ts:439` | kein Bild: braucht einen Plan auf einem echten Zielserver |
| D6 | Knöpfe "Plan prüfen", "Zurückrollen" | Rolle unter Bearbeiten | ausgeblendet (`{#if canDeploy}`) | Text D4/D5 darüber | `components/deploy/DeployComparison.svelte:484,544` | kein Bild: die Knöpfe fehlen (Abwesenheit); siehe Bild 4.63 |
| D7 | Nur-Ansicht-Hinweis im Sync-Teil | Rolle unter Bearbeiten | ungenutzt: Text `deploy.sync.readonly` ("Nur Ansicht: Hochladen, Holen und Löschen dürfen Personen mit der Rolle „Bearbeiten“ oder höher. Deine Rolle reicht dafür nicht.") wird nicht angezeigt | Nein | `i18n/de-deploy.ts:325` | kein Bild möglich: der Text erscheint an keiner Stelle |
| D8 | Server-Verweigerung (kein Schreib-/Leserecht beim Zielserver) | Zugangsdaten des Ziels | erklärt (Schrittcodes), z. B. "Kein Leserecht. Diese Anmeldung darf den Basispfad auf dem Server nicht lesen." | Teilweise | `i18n/de-deploy.ts:240-248` | kein Bild: braucht einen echten Zielserver, der ablehnt |
| D9 | GitHub-Repositories im Deploy | pro Nutzer | erklärt (siehe V7) | Ja | `components/deploy/GitHubRepositories.svelte` | kein Bild: GitHub-App im Testserver nicht eingerichtet (Bild 4.60) |

## 7. Plätze / Jetzt / Kosten

| Nr. | Stelle | Für wen eingeschränkt | Art | Weg zur Lösung? | Fundstelle | Bild |
|---|---|---|---|---|---|---|
| S1 | Plätze-Übersicht | pro Konto, keine Rollenprüfung | nicht eingeschränkt; Leerzustand erklärt | Ja | `components/seats/*`, `i18n/de-seats.ts` | Kapitel 3, Bilder zu „Plätze heute“ |
| S2 | Kosten | pro Konto | nicht eingeschränkt; Leerzustand | Ja | `components/CostsView.svelte`, `i18n/de-usage.ts` | Bild 4.65 |
| S3 | Jetzt (Übersicht) | pro Konto, nur sichtbare Projekte | ausgeblendet (fremde Projekte erscheinen nicht) | Nein | `components/NowView.svelte`, `i18n/de-now.ts` | Bild 4.20 |
| S4 | Gehirn-Kanal | pro Konto | nicht eingeschränkt | – | `components/BrainView.svelte` | Bild 4.66 |

## 8. Reviews / Fragen

| Nr. | Stelle | Für wen eingeschränkt | Art | Weg zur Lösung? | Fundstelle | Bild |
|---|---|---|---|---|---|---|
| R1 | Review entscheiden (Annehmen/Änderung anfordern) | Zuständige Person bzw. Rolle unter Bearbeiten | gesperrt, Antwort des Servers nach Klick "Dafür fehlt dir die Berechtigung." | Nein | `components/overview/ReviewDecision.svelte`, `components/card/CardPipeline.svelte:215,254` | Bild 4.22, Bild 4.41, Bild 4.43 |
| R2 | Review-Liste: nur zugewiesene und sichtbare | Wer nicht zuständig ist | ausgeblendet | Nein | `components/overview/ReviewList.svelte` | Bild 4.25, Bild 4.49 |
| R3 | Frage beantworten | Zuständige Person | siehe P13 ("Weitergeben" ausgeblendet) | Nein | `components/Responsibility.svelte` | Bild 4.23, Bild 4.45 |
| R4 | Sync-Detail und Repository-Zeile | Rolle ohne Bearbeiten | stumm (Nur-Ansicht ohne Text) | Nein | `components/overview/SyncDetail.svelte`, `components/overview/RepositoryLine.svelte` | kein Bild: im Testprojekt ist kein Repository verbunden |

## 9. OAuth-Zustimmung

| Nr. | Stelle | Für wen eingeschränkt | Art | Weg zur Lösung? | Fundstelle | Bild |
|---|---|---|---|---|---|---|
| O1 | Zustimmungsseite: Liste der freigebbaren Projekte | Alle, nur Projekte mit eigenem Recht | erklärt über Liste; Leerzustand: "Du hast keine eigenen Projekte, die freigegeben werden könnten." (ungenau: freigegebene Projekte werden ebenfalls gelistet) | Nein | `routes/consent/+page.svelte`, `i18n/de.ts:513` | Bild 4.17, Bild 4.64 |
| O2 | Freigegebene Projekte einer Verbindung nachträglich ändern | Eigentümer der Verbindung | siehe V2 | Ja | `components/OAuthGrants.svelte` | Bild 4.56 |

## 10. Verwaltung

| Nr. | Stelle | Für wen eingeschränkt | Art | Weg zur Lösung? | Fundstelle | Bild |
|---|---|---|---|---|---|---|
| A1 | Konten, Einladungen, Server, Mail (Gruppe) | Nicht-Admins | ausgeblendet (siehe N1) | Nein | `settingsNav.ts:81-86` | Bild 4.26 |
| A2 | Direktaufruf | Nicht-Admins | erklärt (siehe N2) | Nein | `components/SettingsView.svelte:42` | Bild 4.27 |

## 11. Apple-App (SwiftUI, Repo `…/Xcode/todo`)

Die App schaltet fast nichts nach Rolle; die meisten Fälle enden nach dem Antippen in `APIError.forbidden` mit demselben Text wie in der PWA (`error.forbidden`).

| Nr. | Stelle | Für wen eingeschränkt | Art | Weg zur Lösung? | Fundstelle | Bild |
|---|---|---|---|---|---|---|
| M1 | Pipeline-Ausführung (Start/Fortsetzen/Stoppen) | Nur Eigentümer (`mayStart`) | ausgeblendet (am 3.12. im Simulator bestätigt, ohne laufende Ausführung) | Nein | `App/Shared/PipelineExecutionView.swift`, `PipelineCard.swift`, `TodoCore/…/PipelineExecution.swift` | Bild 4.29 (rechts) |
| M2 | Pipeline-Entscheidungen | Rolle unter Bearbeiten (`canEdit`) | nicht gesperrt: „Plan freigeben“ aktiv, Marke „Wartet auf dich“; nach Antippen „Nicht erlaubt, zum Beispiel ungültiger oder abgelaufener Token.“ (Simulator 3.12., weicht vom Code-Befund ab) | Nein | `App/Shared/PipelineCard.swift` | Bild 4.29 |
| M3 | Zuständigkeit ("Weitergeben", Zuständig-Feld) | Rolle laut `AssignmentDirectory.role` | „Weitergeben“ ausgeblendet; Feld „Zuständig“ sichtbar, Antippen ohne Wirkung und ohne Meldung (Simulator 3.12.) | Nein | `App/Shared/Responsibility.swift`, `TodoCore/…/Assignments.swift` | Bild 4.30, Bild 4.28 (rechts) |
| M4 | Teilen-Dialog | Rolle unter Verwalten | Fenster voll bedienbar; Liste „Freigaben“ leer (Server lehnt das Lesen ab); Hinzufügen scheitert am Server, die App zeigt keine Meldung (Simulator 3.12., weicht vom Code-Befund ab) | Nein | `App/Shared/TeamsView.swift` (`ShareView`), `TodoCore/…/Sharing.swift` | Bild 4.30 (rechts) |
| M5 | Projektseite, Aufgabendetail, Anhänge, Kalender | Keine Rollenprüfung in der Oberfläche | offen; nach Antippen „Eine Änderung wurde vom Server abgelehnt und verworfen.“, die Aufgabe schließt sich (Simulator 3.12.) | Nein | `App/Shared/ProjectPage.swift`, `TaskDetailView.swift`, `AttachmentsView.swift`, `CalendarParts.swift`, `CalendarDetail.swift` | Bild 4.28 |
| M6 | Zugriffsanfragen (Command Center) | Eigentümer/Verwalter | erklärt (Karte) | Ja | `App/Shared/CommandCenterView.swift`, `TodoCore/…/ActionRequests.swift` | kein Bild: Eine Zugriffsanfrage entsteht nur, wenn eine verbundene App (OAuth) ein nicht freigegebenes Projekt anfragt. Der Test-Lauf der Apple-App hat dafür keine Testdaten und meldet sich als ein Konto an. Die Karte entspricht der PWA (Bild 5.7) |
| M7 | Deploy-Vergleich | Rolle unter Bearbeiten | Antwort des Servers nach Aktion | Nein | `TodoCore/…/DeployCompare.swift` | kein Bild: Der Vergleich braucht eine eingerichtete GitHub-App und einen echten Zielserver. Ohne beides zeigt die App nur deren Fehlertexte, nichts zur Rolle |

---

## Stumme Sperren und Ausblendungen, nach Störung für einen eingeladenen Kunden mit Rolle Bearbeiten über ein Team

Priorität 1 bis 12 (Eintrag in Klammern):

1. Pipeline-Ausführung samt Start/Fortsetzen/Stoppen ist komplett weg, wenn man nicht Eigentümer ist (P17, V4, M1). Auch ein Bearbeiter sieht weder Knopf noch Grund.
2. Automatischer Start: Schalter ohne Wirkung/mit Text nur im Hinweis; Kunde kann den Start nicht auslösen und nicht anfragen (P19).
3. Freigabe-Dialog: Bereich zum Rollen-Ändern fehlt, kein "Verwalter fragen", und die Anzeige nennt nur den Eigentümer (T2, T3, T1).
4. Teams: nur Admin-Aktionen fehlen, andere Projekte des Teams erscheinen nicht; kein Hinweis auf Gründe (T6, T7).
5. Löschen und Eigentum übertragen: in der Projektliste grau mit falschem Tooltip, in der Karte ungeschützt und erst nach Klick "Dafür fehlt dir die Berechtigung." (N4, N5, P11).
6. Projektname und Beschreibung nur lesbar ohne Text (P3).
7. Briefing für Agenten bearbeiten gesperrt, obwohl ein passender Text im Code vorhanden aber ungenutzt ist (P21, K2, D7 sind weitere ungenutzte Texte).
8. Agenten-Verbindung an Projekt binden: Auswahlliste zeigt alle Projekte, Fehler allgemein (V1).
9. Zuständigkeit/Weitergeben fehlt ohne Erklärung (P12, P13, M3).
10. Board-Spaltenaktionen (Spalte anlegen/umbenennen) ohne Text; Drag ohne Hinweis (P5, P7).
11. Tooltips als einzige Erklärung: auf Touch-Geräten nicht lesbar (N3, N5, P2, P4, P6, P8).
12. Verwaltung ausgeblendet, widerspricht der Doku (N1, A1).

## Stellen ohne vorhandenes Bild, mit Weg in der PWA

Rollen: "Kunde" = eingeladen mit Rolle Bearbeiten über ein Team (Projekt unter Seitenleiste "Mit mir geteilt").

- N1, A1 Verwaltung ausgeblendet: Einstellungen (Zahnrad) als Nicht-Admin; Gruppe fehlt. Route `/einstellungen`.
- N2, A2 Verwaltung verweigert: Als Nicht-Admin `/einstellungen/verwaltung-konten` aufrufen.
- N3, N4, N5 Projektmenü: Seitenleiste, Projekt mit "…", Rolle Lesen/Kommentieren für Umbenennen; Löschen und Übertragen schon bei Bearbeiten.
- P3 Projektname: Projektseite als Rolle unter Verwalten.
- P4, P5, P6, P7, P8 Board und Liste: Projekt als Rolle Lesen oder Kommentieren öffnen (Bearbeiten genügt nicht für Spaltenaktionen, die Verwalten brauchen).
- P9 bis P12 Karte: Karte öffnen als Rolle Lesen (P11 schon als Bearbeiten).
- P14 Projektkommentare: Rolle Lesen.
- P16, P18 Pipeline-Reiter: Karte mit Pipeline als Nicht-Eigentümer.
- P17, V4 Ausführung: Karte als Bearbeiter, Projekt mit gebundenem Repository.
- P20 Pipeline-Einstellungen: Projekt > Pipeline-Einstellungen als Bearbeiter.
- P21 Briefing: Projektübersicht "Command Center" als Bearbeiter.
- T2, T3, T4, T5 Freigabe-Dialog: "Teilen" als Bearbeiter.
- T6, T7 Teams: Einstellungen > Teams als Nicht-Admin eines Teams.
- D3 bis D7 Deploy-Reiter: Projekt > Deploy als Lesen (D3), Kommentieren (D4, D5), Bearbeiter bei fehlender Verwaltung (D1, D2).
- V1, V2, V3 Agenten: `/einstellungen` > Agenten, mit Projekten ohne Verwaltungsrecht.
- R1 bis R4 Reviews: Ansicht "Für dich" bzw. Karte mit Review als Nicht-Zuständiger.
- O1 Zustimmung: Bild vorhanden, Leerzustand fehlt (Konto ohne Projekte).
- M1 bis M7: Apple-App, Projektseite als Rollen Lesen/Bearbeiten testen, Menü "Teilen".

## Wie Screenshots im Projekt entstehen

- `web/screenshots/capture.mjs` (Playwright) startet gegen einen frischen Compose-Stack mit Demodaten und schreibt die Bilder für die Doku-Seite (`docs-site/screenshots/**`); Aufruf steht in `docs/STATUS.md` (um Zeilen 2007 und 2078).
- E2E-Specs unter `web/e2e/*.spec.ts` schreiben Bilder nur, wenn eine Umgebungsvariable gesetzt ist: `E2E_SHOTS`, `E2E_SHOT_DIR`, `E2E_VARIANT_SHOTS`, `E2E_REVIEW_SHOTS`, `E2E_SCREENSHOTS`.
- Manche Specs schreiben fest nach `docs/screenshots/<Ordner>` (zum Beispiel `seats.spec.ts`, `pipeline-execution.spec.ts`).
- Rollenfälle mit zwei Konten decken `permissions.spec.ts` und `oauth-consent.spec.ts` ab; für fehlende Sperren-Bilder wäre dort ein Gast mit Rolle Bearbeiten über ein Team zu ergänzen.
- Bilder liegen je in hell/dunkel und 320 px (Namensmuster `…-hell.png`, `…-dunkel.png`, `…-320.png`); ältere Bilder zeigen teils die UI vor dem Einstellungs-Hub.

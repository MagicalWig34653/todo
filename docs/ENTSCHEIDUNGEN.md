# Entscheidungen und offene Punkte

## Inhalt

- [Bestätigte Nutzervorgaben](#bestätigte-nutzervorgaben)
- [02.01.2027: Die PWA heißt nach dem Commit, beide Architekturen liefern dieselben Dateien (Karte 083F5DF1)](#02012027-die-pwa-heißt-nach-dem-commit-beide-architekturen-liefern-dieselben-dateien-karte-083f5df1)
- [Passwortwechsel und Passkey-Widerruf beenden die anderen Sitzungen (31.12.2026, Karte 43C53D00)](#31122026-passwortwechsel-und-passkey-widerruf-beenden-die-anderen-sitzungen-karte-43c53d00)
- [Fragen und Reviews zum Vorladen ankündigen (27.12.2026, Karte 48E56CE8)](#27122026-fragen-und-reviews-zum-vorladen-ankündigen-karte-48e56ce8)
- [Arbeitsannahmen, noch keine endgültigen Nutzerentscheidungen](#arbeitsannahmen-noch-keine-endgültigen-nutzerentscheidungen)
- [Früh zu klären oder technisch zu entscheiden](#früh-zu-klären-oder-technisch-zu-entscheiden)
- [Referenzsichtung vom 25.10.2026](#referenzsichtung-vom-25102026)
- [Zeitleiste: Balken aus dem Verlauf (27.12.2026, Karte 7DEEAC43)](#zeitleiste-balken-aus-dem-verlauf-27122026-karte-7deeac43-f-2601597a)
- [Konfiguration über die PWA (31.10.2026, ADR 0025)](#konfiguration-über-die-pwa-31102026-adr-0025)
- [Deploy-Sperre mit Angaben und geführter Freigabe (04.12.2026, Karte 2A623F30)](#deploy-sperre-mit-angaben-und-geführter-freigabe-04122026-karte-2a623f30)
- [Keine Kunden- und Personennamen auf GitHub Pages (26.12.2026, Karte 8FA0E53E)](#keine-kunden--und-personennamen-auf-github-pages-26122026-karte-8fa0e53e)
- [Pages in zwei Jobs, E2E-Schleifen in CI (04.12.2026, Karten 92FA980D und EDE35954)](#pages-in-zwei-jobs-e2e-schleifen-in-ci-04122026-karten-92fa980d-und-ede35954)
- [UX-Umbau Schritt 3: Navigation in Bereichen (04.12.2026, Karte BF97A6C6)](#ux-umbau-schritt-3-navigation-in-bereichen-04122026-karte-bf97a6c6)
- [Genaues Datum auf Touch per Langdruck (04.12.2026, Karte 330C57F8)](#genaues-datum-auf-touch-per-langdruck-04122026-karte-330c57f8)
- [Löschanträge gebündelt (4.12.2026, Karte E0BAE513, ADR 0026 Nachtrag)](#löschanträge-gebündelt-4122026-karte-e0bae513-adr-0026-nachtrag)
- [Blöcke holen nutzt die Abschnitte des Teil-Uploads (04.12.2026, Karte 491F9845)](#blöcke-holen-nutzt-die-abschnitte-des-teil-uploads-04122026-karte-491f9845)
- [Plätze-Seite als Lagebild (04.12.2026, Karten 42EBA1D0 und 382D5679)](#plätze-seite-als-lagebild-04122026-karten-42eba1d0-und-382d5679)
- [„Heute“ enthält Überfälliges, in Zähler und Liste (04.12.2026, Karte DCFF6097)](#heute-enthält-überfälliges-in-zähler-und-liste-04122026-karte-dcff6097)
- [Anrufe: eigene VoIP-Token-Tabelle, nur das eigene Konto (04.12.2026, Karte 385ECBD5)](#anrufe-eigene-voip-token-tabelle-nur-das-eigene-konto-04122026-karte-385ecbd5)
- [Anrufe: Nachtruhe 22 bis 7 Uhr und Recht zum Anrufen (04.12.2026, Abnahme f-035a0d1d, Karte 385ECBD5)](#anrufe-nachtruhe-22-bis-7-uhr-und-recht-zum-anrufen-04122026-abnahme-f-035a0d1d-karte-385ecbd5)
- [Telefon T2, erster Ausbau: Fragen klären per Gespräch (04.12.2026, Karte 47829A7A)](#telefon-t2-erster-ausbau-fragen-klären-per-gespräch-04122026-karte-47829a7a)
- [Telefon T2-U, PWA-Anzeige (05.12.2026, Karte C40D42B2)](#telefon-t2-u-pwa-anzeige-05122026-karte-c40d42b2)
- [Vollmacht entscheidet gebündelte Löschanträge (05.12.2026, Karte 0843D13A)](#vollmacht-entscheidet-gebündelte-löschanträge-05122026-karte-0843d13a)
- [Anzusehende Anhänge am Review (05.12.2026, Karte 4667F414)](#anzusehende-anhänge-am-review-05122026-karte-4667f414)
- [Lade-Effekte nennen ihre Abhängigkeiten selbst (05.12.2026, Karte 73582398)](#lade-effekte-nennen-ihre-abhängigkeiten-selbst-05122026-karte-73582398)
- [Alte Sync-Baumansicht entfernt, Wächtertest statt Stehenlassen (05.12.2026, Karte F3B8C445)](#alte-sync-baumansicht-entfernt-wächtertest-statt-stehenlassen-05122026-karte-f3b8c445)
- [Ein IP-Parser, drei Sperrregeln; gemeinsame Helfer je einmal (05.12.2026, Karte 090F504D)](#ein-ip-parser-drei-sperrregeln-gemeinsame-helfer-je-einmal-05122026-karte-090f504d)
- [Anhänge: überholt markieren statt Kopien, Namen in der Mitte kürzen (05.12.2026, Karte 6E62CE6E)](#anhänge-überholt-markieren-statt-kopien-namen-in-der-mitte-kürzen-05122026-karte-6e62ce6e)
- [Gegen Flackern: Daten zentral frisch halten statt je Ansicht (05.12.2026, Karte 82DC34E0)](#gegen-flackern-daten-zentral-frisch-halten-statt-je-ansicht-05122026-karte-82dc34e0)
- [Nach einer Aktion stimmen Zähler und Name sofort (05.12.2026, Karte 82DC34E0, Nachforderung)](#nach-einer-aktion-stimmen-zähler-und-name-sofort-05122026-karte-82dc34e0-nachforderung)
- [Exporte ohne Oberflächennutzung gelöscht, auch wenn Tests sie prüfen (05.12.2026, Karte F3B8C445)](#exporte-ohne-oberflächennutzung-gelöscht-auch-wenn-tests-sie-prüfen-05122026-karte-f3b8c445)
- [Die Rolle Bearbeiten erfährt nur die Verbindung der Prüfkarte (23.12.2026, Karte D1F44114)](#23122026-die-rolle-bearbeiten-erfährt-nur-die-verbindung-der-prüfkarte-karte-d1f44114)
- [Nach dem Holen ohne Verbindung steht nur der nächste Schritt (25.12.2026, Karte E2B2427B)](#25122026-nach-dem-holen-ohne-verbindung-steht-nur-der-nächste-schritt-karte-e2b2427b)
- [Auch das Holen ohne GitHub-App startet vom zuletzt hochgeladenen Stand (23.12.2026, Karte C9EAE63B)](#23122026-auch-das-holen-ohne-github-app-startet-vom-zuletzt-hochgeladenen-stand-karte-c9eae63b)
- [Holen startet vom zuletzt hochgeladenen Stand und wartet nie auf das Hochladen (22.12.2026, Karte E5A5DEC2)](#22122026-holen-startet-vom-zuletzt-hochgeladenen-stand-und-wartet-nie-auf-das-hochladen-karte-e5a5dec2)
- [UX-Umbau Schritt 6: Einstellungen in 10 Seiten (05.12.2026, Karte CA6A7FE4)](#ux-umbau-schritt-6-einstellungen-in-10-seiten-05122026-karte-ca6a7fe4)
- [Rückgängig-Banner: 30 s, eine Zeile, Server-Fenster bleibt 5 min (05.12.2026, Karte 4411DBA1)](#rückgängig-banner-30-s-eine-zeile-server-fenster-bleibt-5-min-05122026-karte-4411dba1)
- [Ein Vorschlag je Ziel, Sperre nur für Inhalt außerhalb des Git-Verlaufs (05.12.2026, Karte 6D52838B)](#ein-vorschlag-je-ziel-sperre-nur-für-inhalt-außerhalb-des-git-verlaufs-05122026-karte-6d52838b)
- [Anhänge in der App ansehen: eine Ansicht, PDF mit pdf.js (05.12.2026, Karte 4667F414) — für Review-Varianten überholt am 15.12. (siehe unten)](#anhänge-in-der-app-ansehen-eine-ansicht-pdf-mit-pdfjs-05122026-karte-4667f414--für-review-varianten-überholt-am-1512-siehe-unten)
- [Runner-Lauf bekommt ein kurzlebiges MCP-Token, Weg A (05.12.2026, Karte C68A66E3)](#runner-lauf-bekommt-ein-kurzlebiges-mcp-token-weg-a-05122026-karte-c68a66e3)
- [Eingangsbestätigung ist eine Reaktion, keine Antwort (05.12.2026, Karte 8727B0D2)](#eingangsbestätigung-ist-eine-reaktion-keine-antwort-05122026-karte-8727b0d2)
- [Verbindungen schließen Unterprojekte per Haken ein (25.12.2026, Karte BBD9F607)](#verbindungen-schließen-unterprojekte-per-haken-ein-25122026-karte-bbd9f607)
- [Einzelne Runner-Bindung widerrufen (05.12.2026, Karte 54374037)](#einzelne-runner-bindung-widerrufen-05122026-karte-54374037)
- [ChatGPT als MCP-Client: Origin und Basic-Auth (05.12.2026, Karte D59716DA)](#chatgpt-als-mcp-client-origin-und-basic-auth-05122026-karte-d59716da)
- [Bildansicht mit einem gemeinsamen Zoom-Bauteil; Review-Dateien eindeutig (05.12.2026, Karten 992DDF0D und BE8064D1)](#bildansicht-mit-einem-gemeinsamen-zoom-bauteil-review-dateien-eindeutig-05122026-karten-992ddf0d-und-be8064d1)
- [06.12.2026: Konto-Schalter „Automatische Starts erlauben“ steht unter Einstellungen › Agenten & Runner (Karte 4418B02D)](#06122026-konto-schalter-automatische-starts-erlauben-steht-unter-einstellungen--agenten--runner-karte-4418b02d)
- [„Neu vorschlagen“ plant vom Standard-Branch, gemergte PRs warten nicht mehr (06.12.2026, Karte 5CBCED96, Abnahme f-84961703 N1–N3)](#neu-vorschlagen-plant-vom-standard-branch-gemergte-prs-warten-nicht-mehr-06122026-karte-5cbced96-abnahme-f-84961703-n1n3)
- [Agent zieht eigene Anfragen zurück (06.12.2026, Karte 5E80AD8D)](#agent-zieht-eigene-anfragen-zurück-06122026-karte-5e80ad8d)
- [Flaky ProjectGroupTests: MariaDB-Sperrreihenfolge (06.12.2026, Karte 37502186)](#flaky-projectgrouptests-mariadb-sperrreihenfolge-06122026-karte-37502186)
- [Telefon: Einstieg „Mit dem Brain sprechen“ (06.12.2026, Karte 18ADA170, Auftrag f-2fd85630)](#telefon-einstieg-mit-dem-brain-sprechen-06122026-karte-18ada170-auftrag-f-2fd85630)
- [Telefon: Fehlerarten statt einer Sammelmeldung (06.12.2026, Karte AB95EE20)](#telefon-fehlerarten-statt-einer-sammelmeldung-06122026-karte-ab95ee20)
- [Telefon: kein Neuversuch ohne Anmeldung, Titel je Fehlerart, keine Fachwörter (06.12.2026, Karte EC801178, Abnahme f-080b9ae2)](#telefon-kein-neuversuch-ohne-anmeldung-titel-je-fehlerart-keine-fachwörter-06122026-karte-ec801178-abnahme-f-080b9ae2)
- [Reiter „Chat“ im Projekt (06.12.2026, Karte 1E22D7E9, Baukarte 10a PWA, ADR 0050)](#reiter-chat-im-projekt-06122026-karte-1e22d7e9-baukarte-10a-pwa-adr-0050)
- [Rollenanfragen: Push an die Verwaltung (07.12.2026, Karte F62DE324, Frage F7C6CC0F)](#rollenanfragen-push-an-die-verwaltung-07122026-karte-f62de324-frage-f7c6cc0f)
- [Chat 10a Nachbesserung 2. Runde (07.12.2026, Abnahme f-da2e60b0, N1–N7)](#chat-10a-nachbesserung-2-runde-07122026-abnahme-f-da2e60b0-n1n7)
- [Chat 10a Nachbesserung (07.12.2026, Karte 1E22D7E9, Abnahme f-5270e5cd, ADR 0050 Nachtrag)](#chat-10a-nachbesserung-07122026-karte-1e22d7e9-abnahme-f-5270e5cd-adr-0050-nachtrag)
- [Chat 10b: Assistent in der Seitenleiste über den Runner (07.12.2026, Karte 18182C9A, ADR 0051)](#chat-10b-assistent-in-der-seitenleiste-über-den-runner-07122026-karte-18182c9a-adr-0051)
- [07.12.2026: Ein freigegebener Runner beantwortet auch Fragen eines Teammitglieds (Karte 18182C9A, B1)](#07122026-ein-freigegebener-runner-beantwortet-auch-fragen-eines-teammitglieds-karte-18182c9a-b1)
- [07.12.2026: Mitteilungen des Assistenten laufen über APNs, Anfragen stehen in „Für dich“ (Karte 18182C9A, B5)](#07122026-mitteilungen-des-assistenten-laufen-über-apns-anfragen-stehen-in-für-dich-karte-18182c9a-b5)
- [Chat 10a Nachbesserung 4 (07.12.2026, Karte 1E22D7E9, Abnahme f-da2e60b0 Runde 3)](#chat-10a-nachbesserung-4-07122026-karte-1e22d7e9-abnahme-f-da2e60b0-runde-3)
- [Telefon-Einstieg: am Mac reicht vorerst der Hinweis (07.12.2026, Karte 18ADA170, Auftrag f-9d040173)](#telefon-einstieg-am-mac-reicht-vorerst-der-hinweis-07122026-karte-18ada170-auftrag-f-9d040173)
- [07.12.2026: Dot bekommt ein eigenes Sprachprofil unter `/mcp/dot` (Karte 29C9D538)](#07122026-dot-bekommt-ein-eigenes-sprachprofil-unter-mcpdot-karte-29c9d538)
- [Telefon: gleiche zwei Knöpfe auf jeder Fehlerseite (07.12.2026, Karte EC801178, Abnahme f-1d429d18)](#telefon-gleiche-zwei-knöpfe-auf-jeder-fehlerseite-07122026-karte-ec801178-abnahme-f-1d429d18)
- [07.12.2026: Handy-Kopfzeile mit „Assistent“ und „Mit dem Brain sprechen“ (Karten 18182C9A, 18ADA170)](#07122026-handy-kopfzeile-mit-assistent-und-mit-dem-brain-sprechen-karten-18182c9a-18ada170)
- [07.12.2026: Assistenten-Mitteilungen, Apple-Teil ist eine eigene Karte (Brain, Entscheidung 7B4DCABF; Konzept §10.10)](#07122026-assistenten-mitteilungen-apple-teil-ist-eine-eigene-karte-brain-entscheidung-7b4dcabf-konzept-1010)
- [07.12.2026: Version des Agentenhandbuchs ist eine Konstante mit genau einem Abgleichtest (Karte 507937F2)](#07122026-version-des-agentenhandbuchs-ist-eine-konstante-mit-genau-einem-abgleichtest-karte-507937f2)
- [07.12.2026: E2E nach PR #122 (Karte 18182C9A, f-4b881c5b)](#07122026-e2e-nach-pr-122-karte-18182c9a-f-4b881c5b)
- [08.12.2026: Telefon, nach dem Verbinden zuhören (Karte 691C652C, Abnahme f-728de967)](#08122026-telefon-nach-dem-verbinden-zuhören-karte-691c652c-abnahme-f-728de967)
- [07.12.2026: Telefon, freies Gespräch (Karte 691C652C)](#07122026-telefon-freies-gespräch-karte-691c652c)
- [Telefon-Einstieg in der App: kurzer Knopf im Brain-Kopf (08.12.2026, Karte 18ADA170, Auftrag f-f987e4b3)](#telefon-einstieg-in-der-app-kurzer-knopf-im-brain-kopf-08122026-karte-18ada170-auftrag-f-f987e4b3)
- [08.12.2026: PWA fragt vor „Gespräch löschen“ in der Gesprächszeile (Karte 9D693C74, f-eed136c9)](#08122026-pwa-fragt-vor-gespräch-löschen-in-der-gesprächszeile-karte-9d693c74-f-eed136c9)
- [08.12.2026: Chat 10c, Auftrag ans Brain läuft über den Kartenkommentar (Karte 94781A2B, ADR 0052)](#08122026-chat-10c-auftrag-ans-brain-läuft-über-den-kartenkommentar-karte-94781a2b-adr-0052)
- [„Denksekunde“: ein gemeinsamer Zwischenstand für alle Unterseiten (06./08.12.2026, Karte 0923C344)](#denksekunde-ein-gemeinsamer-zwischenstand-für-alle-unterseiten-0608122026-karte-0923c344)
- [08.12.2026: Beleg-PDF aus der Bildtabelle über `scripts/belege-pdf.py` (Karte 691C652C, f-f361a01b)](#08122026-beleg-pdf-aus-der-bildtabelle-über-scriptsbelege-pdfpy-karte-691c652c-f-f361a01b)
- [Sammel-Entscheiden: je Eintrag melden, Datenbank-Konflikte wiederholen (08.12.2026, Karte DCF70AB8)](#sammel-entscheiden-je-eintrag-melden-datenbank-konflikte-wiederholen-08122026-karte-dcf70ab8)
- [08.12.2026: todo-apple ohne App-CI, lokale Läufe genügen als Beleg (Karte 94781A2B, Brain, f-1367305d)](#08122026-todo-apple-ohne-app-ci-lokale-läufe-genügen-als-beleg-karte-94781a2b-brain-f-1367305d)
- [08.12.2026: „Benötigt auf dem Server“ nur für unverzichtbare Dateien, die ein Upload bringen kann (Karte 3B419B1C, f-b1e77d89)](#08122026-benötigt-auf-dem-server-nur-für-unverzichtbare-dateien-die-ein-upload-bringen-kann-karte-3b419b1c-f-b1e77d89)
- [Assistent: gekoppelter, aber ungeeigneter Runner (08.12.2026, Karte ECBA4F15)](#assistent-gekoppelter-aber-ungeeigneter-runner-08122026-karte-ecba4f15)
- [Deploy-Vorlage: Geheimnisse eingeben statt Datei (10.12.2026, Karte 7F49288E)](#deploy-vorlage-geheimnisse-eingeben-statt-datei-10122026-karte-7f49288e)
- [Deploy-Vorlage nachgebessert: kein Pfad mehr, ein Weg (11.12.2026, Karte 7F49288E, Abnahme f-abb8aa1e)](#deploy-vorlage-nachgebessert-kein-pfad-mehr-ein-weg-11122026-karte-7f49288e-abnahme-f-abb8aa1e)
- [Assistenz-Chat: Markdown, Kartennamen, Verlauf (11.12.2026, Karte E3B9995F)](#assistenz-chat-markdown-kartennamen-verlauf-11122026-karte-e3b9995f)
- [Vollmacht nimmt neue Projekte automatisch auf (11.12.2026, Karte 23CF1A21, f-dfa0a4ec)](#vollmacht-nimmt-neue-projekte-automatisch-auf-11122026-karte-23cf1a21-f-dfa0a4ec)
- [Neue Startseite auf GitHub Pages (26.12.2026, Karte F911E714)](#neue-startseite-auf-github-pages-26122026-karte-f911e714)
- [Vollmacht-Aufnahme nachgebessert: ein Satz je Zustand, Person statt Verbindung (12.12.2026, Karte 23CF1A21, Abnahme f-dfa0a4ec)](#vollmacht-aufnahme-nachgebessert-ein-satz-je-zustand-person-statt-verbindung-12122026-karte-23cf1a21-abnahme-f-dfa0a4ec)
- [Deploy-Vorlage: Schlüssel im echten Terminal einfügen (12.12.2026, Karte 7F49288E, Abnahme f-30044b8f Runde 2)](#deploy-vorlage-schlüssel-im-echten-terminal-einfügen-12122026-karte-7f49288e-abnahme-f-30044b8f-runde-2)
- [Konzept Pipeline als Ablaufdiagramm: noch nichts entschieden, Plätze-Lagebild gilt weiter (12.12.2026, Karte A7E53D50, f-36cdba03)](#konzept-pipeline-als-ablaufdiagramm-noch-nichts-entschieden-plätze-lagebild-gilt-weiter-12122026-karte-a7e53d50-f-36cdba03)
- [Pipeline als Ablaufdiagramm: Richtung A, vier Annahmen, Regeln für Bewegung (12.12.2026, Karte A7E53D50, f-1232c185)](#pipeline-als-ablaufdiagramm-richtung-a-vier-annahmen-regeln-für-bewegung-12122026-karte-a7e53d50-f-1232c185)
- [Pipeline Stufe 1: Richtung A freigegeben (12.12.2026, Karte B8B5E8F6)](#pipeline-stufe-1-richtung-a-freigegeben-12122026-karte-b8b5e8f6)
- [Playwright: auf Bedingungen warten (12.12.2026, Karte 3A49755F)](#playwright-auf-bedingungen-warten-12122026-karte-3a49755f)
- [12.12.2026 – Pipeline Stufe 2: rechte Hälfte (`76496935`)](#12122026--pipeline-stufe-2-rechte-hälfte-76496935)
- [Ein Fehler im Nachladen erreicht jeden Aufrufer (13.12.2026, Karte C1A4A15C)](#ein-fehler-im-nachladen-erreicht-jeden-aufrufer-13122026-karte-c1a4a15c)
- [Rote Knöpfe: `dark:text-white` mitsetzen (13.12.2026, Karte 2A6C8D83)](#rote-knöpfe-darktext-white-mitsetzen-13122026-karte-2a6c8d83)
- [Wiederherstellen ist eine Rücknahme der Rücknahme (13.12.2026, Karte 2A6C8D83)](#wiederherstellen-ist-eine-rücknahme-der-rücknahme-13122026-karte-2a6c8d83)
- [Jedes E2E-Skript läuft in CI oder steht mit Grund auf der Ausnahmeliste (13.12.2026, Karte 55363CAD)](#jedes-e2e-skript-läuft-in-ci-oder-steht-mit-grund-auf-der-ausnahmeliste-13122026-karte-55363cad)
- [13.12.2026: Server-Assistent bekommt den Projektstand des eigenen Projekts (Karte ED91263D, ADR 0049)](#13122026-server-assistent-bekommt-den-projektstand-des-eigenen-projekts-karte-ed91263d-adr-0049)
- [24.12.2026: Server-Assistent nutzt Sonnet 5.6 mit 4096 Ausgabe-Token (Karte 1E1F0499, ADR 0049)](#24122026-server-assistent-nutzt-sonnet-56-mit-4096-ausgabe-token-karte-1e1f0499-adr-0049)
- [Überblick-Filter der PWA filtert im Browser über geladene Karten (13.12.2026, Karte CAD98EE8)](#überblick-filter-der-pwa-filtert-im-browser-über-geladene-karten-13122026-karte-cad98ee8)
- [Überblick-Filter auf dem Handy: Menüs hinter „Filter“, Trefferzahl oben (14.12.2026, Karte CAD98EE8)](#überblick-filter-auf-dem-handy-menüs-hinter-filter-trefferzahl-oben-14122026-karte-cad98ee8)
- [14.12.2026: Eine Uhrzeit-Regel in der PWA (`clockTime`, Karte 02D3A49C)](#14122026-eine-uhrzeit-regel-in-der-pwa-clocktime-karte-02d3a49c)
- [13.12.2026: Playwright-Belege nur 3 Tage (Pflege-Lauf f-5ae1d438)](#13122026-playwright-belege-nur-3-tage-pflege-lauf-f-5ae1d438)
- [Deploy-Vorlage: eine Env-Vorlage im Wurzelordner, nur Startwerte (14.12.2026, Karte 7F49288E)](#deploy-vorlage-eine-env-vorlage-im-wurzelordner-nur-startwerte-14122026-karte-7f49288e)
- [Mitteilungen je Projekt: eine Wahl je Konto und Projekt, Erbe vom Elternprojekt (14.12.2026, Karte A2D9D40E, ADR 0053)](#mitteilungen-je-projekt-eine-wahl-je-konto-und-projekt-erbe-vom-elternprojekt-14122026-karte-a2d9d40e-adr-0053)
- [Eine Zählregel für offene Fragen und Reviews; fertige Karte lässt keine Frage offen (14.12.2026, Karte 8250F06C)](#eine-zählregel-für-offene-fragen-und-reviews-fertige-karte-lässt-keine-frage-offen-14122026-karte-8250f06c)
- [15.12.2026: Mitteilungs-Wahl beim Zurückkehren in den Tab neu lesen (Karte B46A342F, ADR 0053 Nachtrag 3)](#15122026-mitteilungs-wahl-beim-zurückkehren-in-den-tab-neu-lesen-karte-b46a342f-adr-0053-nachtrag-3)
- [Review-Dateien in der Apple-App: dieselbe Regel wie in der PWA (15.12.2026, Karte BE8064D1)](#review-dateien-in-der-apple-app-dieselbe-regel-wie-in-der-pwa-15122026-karte-be8064d1)
- [Tote API-Aufrufe der PWA gelöscht, Wächter sucht selbst (15.12.2026, Karte A9CE47CF)](#tote-api-aufrufe-der-pwa-gelöscht-wächter-sucht-selbst-15122026-karte-a9ce47cf)
- [15.12.2026: Karte 5483B935 ist die PWA-Stufe von CAD98EE8, keine zweite Lösung (Abnahme f-98b8d966)](#15122026-karte-5483b935-ist-die-pwa-stufe-von-cad98ee8-keine-zweite-lösung-abnahme-f-98b8d966)
- [PDF einer Review-Variante öffnet in der PWA im neuen Tab (15.12.2026, Karte BE8064D1, Brain-Entscheidung)](#pdf-einer-review-variante-öffnet-in-der-pwa-im-neuen-tab-15122026-karte-be8064d1-brain-entscheidung)
- [Gespeicherte Filter: ein Speicher- und Löschweg am workspace (15.12.2026, Karte 7943E900)](#gespeicherte-filter-ein-speicher--und-löschweg-am-workspace-15122026-karte-7943e900)
- [Image-Tags erst nach grünem Stand, :latest dazu (16.12.2026, Karte E1CB7997)](#image-tags-erst-nach-grünem-stand-latest-dazu-16122026-karte-e1cb7997)
- [Testdaten höchstens so lang wie die Spalte (15.12.2026, Karte C3F47D8E)](#testdaten-höchstens-so-lang-wie-die-spalte-15122026-karte-c3f47d8e)
- [Eine Lease für alle Hintergrund-Jobs (15.12.2026, Karte B0DC63E7)](#eine-lease-für-alle-hintergrund-jobs-15122026-karte-b0dc63e7)
- [Tote Textschlüssel und Test-only-Exporte löschen, Wächtertest (16.12.2026, Karte 8715C510)](#tote-textschlüssel-und-test-only-exporte-löschen-wächtertest-16122026-karte-8715c510)
- [Stimm-Einstellungen in der PWA (16.12.2026, Karte 1D81916E)](#stimm-einstellungen-in-der-pwa-16122026-karte-1d81916e)
- [Geschlossene Server-Pull-Requests sperren nicht still (15.12.2026, Karte DE32C0E7)](#geschlossene-server-pull-requests-sperren-nicht-still-15122026-karte-de32c0e7)
- [Telefon: gehörte Länge rechnet der Server (16.12.2026, Karte A7BD2F61)](#telefon-gehörte-länge-rechnet-der-server-16122026-karte-a7bd2f61)
- [setup.sh behält beim zweiten Lauf alle nicht abgefragten Zeilen (16.12.2026, Karte C880CA18)](#setupsh-behält-beim-zweiten-lauf-alle-nicht-abgefragten-zeilen-16122026-karte-c880ca18)
- [Anruf nur, wenn ein Gespräch möglich ist (16.12.2026, Karte 08E93117)](#anruf-nur-wenn-ein-gespräch-möglich-ist-16122026-karte-08e93117)
- [Telefon: Anruf an das Gespräch gebunden (16.12.2026, Karte 77FD6EFF)](#telefon-anruf-an-das-gespräch-gebunden-16122026-karte-77fd6eff)
- [Web: ein Weg in die Zwischenablage (16.12.2026, Karte 1EA8F580)](#web-ein-weg-in-die-zwischenablage-16122026-karte-1ea8f580)
- [Web: Listen in „Aufgaben“ und im Projekt sehen gleich aus (16.12.2026, Karte 1409132C)](#web-listen-in-aufgaben-und-im-projekt-sehen-gleich-aus-16122026-karte-1409132c)
- [PWA: Rückfrage-Karte und Anmelden in klaren Worten (16.12.2026, Karte 5F92BD16, Review 2A8F520C)](#pwa-rückfrage-karte-und-anmelden-in-klaren-worten-16122026-karte-5f92bd16-review-2a8f520c)
- [Neuer Plan ersetzt ältere geplante, beantragte erst beim nächsten Beantragen (16.12.2026, Karte 378144D4)](#neuer-plan-ersetzt-ältere-geplante-beantragte-erst-beim-nächsten-beantragen-16122026-karte-378144d4)
- [Telefon: eine Stelle bricht die laufende Antwort ab (16.12.2026, Karte BE3D7421)](#telefon-eine-stelle-bricht-die-laufende-antwort-ab-16122026-karte-be3d7421)
- [CI: Backend-Image über den Google-Spiegel (16.12.2026, Karte BE3D7421)](#ci-backend-image-über-den-google-spiegel-16122026-karte-be3d7421)
- [Vollmacht: eigener Schalter „Löschanträge“, Standard aus (17.12.2026, Karte 0843D13A, f-95f70950)](#vollmacht-eigener-schalter-löschanträge-standard-aus-17122026-karte-0843d13a-f-95f70950)
- [Telefon: Limit-Satz unterbrochen beendet das Gespräch sofort (17.12.2026, Karte CDC7222D, f-283cab2a)](#telefon-limit-satz-unterbrochen-beendet-das-gespräch-sofort-17122026-karte-cdc7222d-f-283cab2a)
- [Entflechten und Aufräumen: je eine Funktion, keine toten Pfade (17.12.2026, Karten 7BA813D1 und 6F5DEB65, f-b947a81f)](#entflechten-und-aufräumen-je-eine-funktion-keine-toten-pfade-17122026-karten-7ba813d1-und-6f5deb65-f-b947a81f)
- [Wartende Deploys sichtbar (17.12.2026, Karte 6F74579B, f-e2a81ec2)](#wartende-deploys-sichtbar-17122026-karte-6f74579b-f-e2a81ec2)
- [Runner-Geräteprüfung an einer Stelle (17.12.2026, Karte 0549D080)](#runner-geräteprüfung-an-einer-stelle-17122026-karte-0549d080)
- [17.12.2026: Brotkrumen am Handy nur als Zurück-Pfeil (Karte 2759A4CB)](#17122026-brotkrumen-am-handy-nur-als-zurück-pfeil-karte-2759a4cb)
- [Telefon: Kostenbuchung nach der Antwort (17.12.2026, Karte 46BB1215)](#telefon-kostenbuchung-nach-der-antwort-17122026-karte-46bb1215)
- [E2E lösen nie ein Programm aus (17.12.2026, Karte 999CD341)](#e2e-lösen-nie-ein-programm-aus-17122026-karte-999cd341)
- [18.12.2026: Nachbesserung zu 2759A4CB / 0C5168EA nach der Abnahme (f-125e322f)](#18122026-nachbesserung-zu-2759a4cb--0c5168ea-nach-der-abnahme-f-125e322f)
- [18.12.2026: Aufräumfrist für ungenutzte OAuth-Clients fest im Code (Karte 3CBBE25C)](#18122026-aufräumfrist-für-ungenutzte-oauth-clients-fest-im-code-karte-3cbbe25c)
- [18.12.2026: Text kürzen mit „…“ nur an einer Stelle (Karte 05A931DF)](#18122026-text-kürzen-mit--nur-an-einer-stelle-karte-05a931df)
- [18.12.2026: Push für wartende Deploys (Karte 44C2DC50)](#18122026-push-für-wartende-deploys-karte-44c2dc50)
- [18.12.2026: Assistent mit Umschalter API / Runner, Absender sichtbar (Karten C7042994, 152C59C9)](#18122026-assistent-mit-umschalter-api--runner-absender-sichtbar-karten-c7042994-152c59c9)
- [18.12.2026: Datei-Kacheln einer Review am Handy knapper (Karte 5E6CA66C, f-9e948ef1; Lino hat die drei Vorschläge an 55D37D41 angenommen)](#18122026-datei-kacheln-einer-review-am-handy-knapper-karte-5e6ca66c-f-9e948ef1-lino-hat-die-drei-vorschläge-an-55d37d41-angenommen)
- [19.12.2026 – Gemeinsame Test-Fixtures für Python- und Shell-E2E (`86A64122`)](#19122026--gemeinsame-test-fixtures-für-python--und-shell-e2e-86a64122)
- [18.12.2026: Telefon-Warnzeile nur einmal, keine Pfade in Oberflächentexten (Karte 5D150E0E)](#18122026-telefon-warnzeile-nur-einmal-keine-pfade-in-oberflächentexten-karte-5d150e0e)
- [19.12.2026: Gespeicherte Filter kennen Zuständigkeit, Meilenstein und Frist (Karte 88FBA735)](#19122026-gespeicherte-filter-kennen-zuständigkeit-meilenstein-und-frist-karte-88fba735)
- [STATUS.md bleibt kurz (20.12.2026, Karte 94D54719)](#statusmd-bleibt-kurz-20122026-karte-94d54719)
- [22.12.2026: Übersicht mit Widgets, Konzept (Karte 6D4BB1C9)](#22122026-übersicht-mit-widgets-konzept-karte-6d4bb1c9)
- [22.12.2026: Logo, vier Punkt-Haken zur Wahl (Karte AB57FEDE)](#22122026-logo-vier-punkt-haken-zur-wahl-karte-ab57fede)
- [22.12.2026: Hellgrau als Standard-Hell](#22122026-hellgrau-als-standard-hell)
- [22.12.2026: Gestaltung der ganzen App, Grundlage (f-7e01a5b0)](#22122026-gestaltung-der-ganzen-app-grundlage-karte-gestaltung-der-ganzen-app-f-7e01a5b0)
- [22.12.2026: Überfahren nutzt überall die Fläche `hover` (Karte 2BBC71DF)](#22122026-überfahren-nutzt-überall-die-fläche-hover-karte-2bbc71df)
- [22.12.2026: Eine „erledigt“-Zeile je erledigter Karte im PWA-Projekt-Chat (Karte 6CE66748)](#22122026-eine-erledigt-zeile-je-erledigter-karte-im-pwa-projekt-chat-karte-6ce66748)
- [23.12.2026: Deploy-Reiter im neuen Design (Karte 1115D023)](#23122026-deploy-reiter-im-neuen-design-karte-1115d023)
- [29.12.2026: Zurückgehaltene Dateien stehen schon im Vergleich (Karte FCA347CA)](#29122026-zurückgehaltene-dateien-stehen-schon-im-vergleich-karte-fca347ca)
- [29.12.2026: Verbindungslimit je FTP-Ziel (Karte CD765F30)](#29122026-verbindungslimit-je-ftp-ziel-karte-cd765f30)
- [29.12.2026: Browsertest „Deploy-Ordner“ läuft gegen die gebaute PWA (Karte CD765F30)](#29122026-browsertest-deploy-ordner-läuft-gegen-die-gebaute-pwa-karte-cd765f30)
- [23.12.2026: Umschalter der Projektseite zeigt wieder alle Ansichten (Karte 021B3BA3)](#23122026-umschalter-der-projektseite-zeigt-wieder-alle-ansichten-karte-021b3ba3-f-dc90fda2)
- [26.12.2026: Knöpfe wirken sofort (Karte AC2D6402, Teil A, f-a1c8ed67)](#26122026-knöpfe-wirken-sofort-karte-ac2d6402-teil-a-f-a1c8ed67)

## 26.12.2026: Ein Baustein für Ladefehler (Karte `3B035C44`)

- Jeder gescheiterte Ladevorgang steht mit `app/LoadFailed.svelte` am Ort des Inhalts („Erneut versuchen“); die allgemeine Meldung oben entfällt dann.
  Grund: vorher sah derselbe Fehler je nach Seite anders aus und stand doppelt. Konflikte und Meldungen in Dialogen bleiben.
- Ohne geladene Daten keine Aussage („Keine verbunden“, „nichts geteilt“), sondern Platzhalter oder Fehler.

## 02.01.2027: Kürzere CI auf main ohne weniger Tests (Karte DCDF05FC)

- **Von wartenden Läufen auf `main` startet nur der neueste;** ein begonnener läuft immer zu Ende, Hand- und Nachtläufe haben eine eigene Gruppe. Ersetzt die eigene Gruppe je Commit (Karte 92A55DE9). Grund: Jeder Merge reihte einen vollen Lauf ein, obwohl schon neuere Stände warteten.
- **Der fehlende Nachweis von damals ist geklärt:** Die Stufe vergleicht mit dem letzten `main`-Stand, der einen grünen Lauf hat, nicht mit dem Commit davor. Änderungen eines ersetzten oder roten Stands gehören damit zum nächsten Lauf. Nichts gefunden = voll.
- **Hat der PR-Lauf genau diese Dateien schon geprüft** (gleicher Git-Baum, gleiches Repo, höchstens 24 Stunden alt, gleiche oder höhere Stufe, alles grün), läuft auf `main` nur noch die Prüfung auf Links und Zugangsdaten. Geänderte Lock-Dateien laufen immer neu, weil nur `main` die Caches schreibt. `:edge` und `:latest` folgen demselben Nachweis; „Docker publish“ wartet dadurch meist nicht mehr auf die CI.
- **Folge:** Nach mehreren schnellen Merges kann ein roter Lauf mehr als eine Ursache haben. Ein ersetzter Stand hat kein eigenes Ergebnis und damit kein Image.

## 02.01.2027: Die PWA heißt nach dem Commit, beide Architekturen liefern dieselben Dateien (Karte 083F5DF1)

- Anlass: `version.name` war die Bauzeit, jede Architektur baut die PWA selbst. `version.json`, `index.html` und `service-worker.js` unterschieden sich; Kopien auf amd64 und arm64 hätten den Service Worker immer neu installiert (erwartet, nicht am laufenden Betrieb nachgestellt).
- Entscheidung: `version.name` = Commit (Build-Argument `APP_COMMIT`), gewählt statt „PWA einmal bauen“, weil das Dockerfile und die getrennten nativen Läufe bleiben. Ohne das Argument (lokaler Bau) bleibt die Bauzeit.
- Gate: `docker-publish.yml`, Job `same-web-files`, vergleicht `/srv/web` beider Images (`scripts/same-web-files.sh`), auch im Probelauf (`workflow_dispatch`). Bei Abweichung wird kein Tag gesetzt. Auf Pull Requests läuft nur der Offline-Test des Skripts und des Workflows (Stufe full).
- Folge: Jedes neue Image bedeutet eine neue App-Version, auch wenn sich in `web/` nichts geändert hat; der Browser lädt die App-Hülle dann einmal neu.

## Bestätigte Nutzervorgaben

1. Todo und Projektplanung in einer intuitiven Anwendung.
2. Frei verschachtelte Projekte; keine feste Privat-/Arbeit-Trennung.
3. Teams und Projektfreigaben.
4. Passkey primär; Benutzername/Passwort nachrangig, serverseitig schaltbar.
5. MariaDB, Swarm mit mehreren Backend-Replikaten.
6. Svelte-PWA mit shadcn; SwiftUI für iPhone, iPad, Mac und Watch.
7. MCP mit OAuth, einschließlich Screenshot-/Anhangsfunktionen.
8. Coding-Agenten lesen Ideen, fragen in der App nach und dokumentieren Fortschritt.
9. Mac-App kann in einem zugeordneten Projektordner selbstständig Claude starten.
10. Genau zwei Repositories an den im Startauftrag genannten Orten; die Einrichtung darf bereits durch Codex erfolgen. Backend/PWA ist das Hauptarbeitsrepo.
11. Sessions sind wegwerfbar. Das Repository ist die Source of Truth; seine Dokumentation bleibt während der Arbeit aktuell und ermöglicht die Fortsetzung ohne alten Chat.
12. Als S3-kompatibler Speicher für Entwicklung und Tests dient der S3Mock von Adobe (`adobe/s3mock`). Entscheidung vom 25.10.2026. Seit 30.10.2026 nur noch für den optionalen S3-Speicher (Entscheidung 15).
13. Die Timetrack-Projekte bleiben ausschließlich Lesereferenz. Kein Code wird kopiert; Passkey-, OAuth- und weitere Module werden neu geschrieben. Damit ist die Lizenzfrage zur Codeübernahme erledigt. Entscheidung vom 25.10.2026.
14. Der Nutzer überlässt die Strukturierung der Arbeit dem Agenten; Routineentscheidungen werden selbst getroffen und dokumentiert.
15. S3 darf nicht verpflichtend sein: Anhänge liegen standardmäßig in der Datenbank, S3 ist optional (ADR 0013). Entscheidung vom 30.10.2026.
16. Produktname **Todolino** (30.10.2026, ADR 0017): nur sichtbarer Anzeigename; technische Namen (Repository, Module, Bundle-IDs, Image, Stack/Env/Secrets, `todo.*`-Schlüssel, Domain, API-Pfade, `todo://manual`) bleiben „todo“. Grund: Anlehnung an Todoist, aber eigene Version.

17. **OpenAI-Stimme nur vom Server** (04.12.2026, Frage 7C8589C6, ADR 0030 Nachtrag T1-5): Der Server ruft OpenAI mit seinem einen Schlüssel auf und zählt die Kosten pro Nutzer gegen eine Monatsgrenze (S1: 5 EUR); der Mac ruft OpenAI nicht auf und zählt nichts. Grund: ein Schlüssel, eine Grenze je Person, unabhängig von der Zahl der Macs.

## Arbeitsannahmen, noch keine endgültigen Nutzerentscheidungen

- Swift/Vapor statt des ursprünglich gewünschten Go, wegen nutzbarer Timetrack-Grundlagen. Der Nutzer erlaubt Swift; die konkrete Empfehlung stammt aus dem Brainstorming.
- Modularer Monolith und REST-Vertrag mit gemeinsamer Autorisierung für MCP.
- Hauptrepository als kanonisches Projektgedächtnis; Apple mit lokalem Status.
- Projektbesitz durch Person oder Team, vorgeschlagene vier Projektrollen und unterbrechbare Vererbung.
- Explizite Agentenfreigabe; zunächst ein Lauf pro lokalem Repository.
- Menschliche Abnahme, getrennte Zustände für Aufgabe und Agentenauftrag.
- Liste/Board vor Kalender/Timeline; schrittweise Umsetzung der Zusatzfunktionen.
- Einladungsbasierte Registrierung nach erstem Bootstrap.

Claude darf diese Arbeitsannahmen begründet konkretisieren und dokumentieren. Bestätigte Nutzervorgaben dürfen nicht stillschweigend geändert werden.

## Früh zu klären oder technisch zu entscheiden

- Verteilung der Mac-App und daraus folgende Runner-/Sandbox-Architektur.
- Verlässlicher automatisierter Claude-Start, Authentifizierung und Fortsetzung.
- Präzise Rechtevererbung, Eigentümerwechsel und Teamrollen.
- Dateispeicher und Uploadgrenzen.
- Registrierung/Recovery und Standardwert des Passwort-Schalters.
- RP-ID, App-Kennungen und Domainkonzept mit Platzhaltern vorbereiten.

Produktname, Geschäftsmodell und Komfortfunktionen blockieren kein Grundgerüst. Infrastruktur- und Kennungswerte als Platzhalter konfigurieren; keine persönlichen Werte erfinden.

## Referenzsichtung vom 25.10.2026

Gelesen wurden relevante Dokumentation und Quellstellen aus timetrack-backend und timetrack-pwa, insbesondere Package.swift, AuthSupport, RecoveryService, PlanningServices/-Persistence, OAuth/MCP und die PWA-Anmeldeseite.

Erkenntnisse: Swift/Vapor/Fluent, MariaDB-Anbindung, Passkeys, Recovery, OAuth/MCP und Svelte/shadcn sind passende Referenzen. Rückfallpasswort dient Recovery; Freigaben sind zeitdatenbezogen. Ein globaler auth_lock ist vorhanden. Reale Swarm-/Mehrreplikatests und reale MCP-Client-Kompatibilität dürfen nicht aus der Referenz abgeleitet werden. Die Sichtung war kein vollständiges Audit und kein ausgeführter Funktionstest.

## Rechtsklick öffnet die vorhandenen Menüs (27.12.2026, Karte CF5CA842)

- Rechtsklick, Menütaste und Shift+F10 öffnen auf Board-Karten, Listenzeilen und Projekten in der Seitenleiste dasselbe Menü wie „⋯“ (`web/src/lib/contextMenu.ts`). Kein eigenes Kontextmenü, keine zusätzlichen Aktionen.
- Fehlende Rechte: wie im „⋯“-Menü gesperrt mit Begründung, nicht ausgeblendet (gleiche Regel an beiden Wegen).
- Die Tasten werden selbst abgefangen, weil macOS dafür kein `contextmenu`-Ereignis sendet. Das Menü sitzt an der Zeile (am „⋯“), nicht am Mauszeiger.

## Klartext statt „Forbidden“ (25.12.2026, Karte 5FB995A1, Umsetzung 2 zum Konzept C10D41E1)

- **Satz vom Server, additiv:** Eine Ablehnung (403) trägt zusätzlich `sentence`; Status und Code (`reason`) bleiben. MCP hängt den Satz als zweiten Text hinter den Code. Grund: bestehende Clients prüfen den Code.
- **Zuständig ist die Eigentümerin bzw. der Eigentümer** (oder die Administration des Teams). Grund: Wer sonst verwaltet, soll eine eingeschränkte Person nicht erfahren müssen.
- **Satz steht sichtbar an der Sperre** statt in einem Blatt zum Antippen (Baustein `LockNote`). Grund: am Handy gibt es keine Tooltips; ein Weg weniger.
- **Ausgeschlossene Projekte** bleiben für Verbindungen „nicht gefunden“; nur lesbare, nicht freigegebene sagen das im Klartext.
- **Kein „Zugriff anfragen“** hier (Karte 030F01C6), **Apple-App unverändert** (Konzept 4.8: mit der neuen App-Oberfläche).

## Konfiguration über die PWA (31.10.2026, ADR 0025)

Nutzerwunsch: fast alles über die PWA einstellbar. Nutzerentscheidung zur Reihenfolge: **Umgebungsvariable vor Einstellung der PWA vor Standard**; eine gesetzte Variable sperrt die Einstellung in der PWA. Geheimnisse werden AES-GCM-verschlüsselt in der Datenbank gehalten, Schlüssel nur als Docker-Secret/Env, nie ausgeliefert. DB-Verbindung, RP_ID/RP_ORIGIN, OAUTH_ISSUER, Bootstrap-Token und der Konfigurationsschlüssel bleiben nur per Umgebung. Details und Alternativen: docs/adr/0025-konfiguration-ueber-die-pwa.md.

## Deploy-Sperre mit Angaben und geführter Freigabe (04.12.2026, Karte 2A623F30)

- Entscheidung:
  - Die Swarm-Config `<stack>_deployment-lock` bleibt die einzige Deploy-Sperre; es gibt keine zweite.
  - Sie trägt Labels (Werkzeug, Rechner, Benutzer, PID, Tag, Token). `update.sh` nimmt sie vor dem Schreiben des Tags und übergibt sie per Token an `swarm-deploy.sh`.
  - Verwaiste Sperren werden nur nach Eintippen von „freigeben“ und per ID gelöscht, nie mit `--yes`.
  - Die Schwelle für fremde oder unbekannte Halter liegt bei 15 min.
- Grund: Lino bekam nach der Bestätigung „already exists“, und der Tag stand schon in `stack.env`. Die Sperre muss sagen, wer sie hält; sonst ist Freigeben Raten. 15 min liegen weit über Migration (240 s) und Rollout-Wartezeit (600 s).

## Keine Kunden- und Personennamen auf GitHub Pages (26.12.2026, Karte 8FA0E53E)

- **Entscheidung (Lino 26.12.):** Die veröffentlichten Seiten nennen keine Kunden, keine weiteren Personen und nicht die Adresse des eigenen Servers. Ersatz: „Kunde A“, „Kunde B“, „Teammitglied“, `todo.example.com`.
- `docs-site/privacy-check.mjs` bricht den Bau ab, wenn ein gesperrter Begriff in der Seite steht. Die Begriffe liegen nur als SHA-256 vor; Bilder prüft er nicht.
- Die Telefon-API liefert den Hinweis als `localOnlyNotice`/`localOnlyNoticeText`. Die alten Feldnamen sendet der Server weiter mit, weil installierte Apple-Apps sie lesen; sie stehen nicht mehr im Vertrag und entfallen, sobald die Apps umgestellt sind.
- Git-Historie wird nicht umgeschrieben; Code, Tests und unveröffentlichte Doku bleiben unverändert.
- Nachtrag 02.01.2027: Die Bundle-IDs der Apple-Apps (und Pfade mit dem Benutzernamen des Betreibers) bleiben stehen. Grund: Bundle-IDs sind echte technische Kennungen, weder Kunde noch dritte Person noch Serveradresse, auch wenn sich aus ihnen die Domain erraten lässt.

## Pages in zwei Jobs, E2E-Schleifen in CI (04.12.2026, Karten 92FA980D und EDE35954)

- Entscheidung:
  - Pages baut und veröffentlicht in getrennten Jobs. Der Artefaktname trägt den Versuch und geht als Job-Output an den Deploy-Job.
  - Wiederholungsläufe einzelner E2E-Specs laufen über die Dispatch-Eingabe `specs` von `e2e.yml` auf dem Linux-Runner.
- Grund:
  - Im selben Job sah deploy-pages das frische Artefakt noch nicht. Ein Rerun fand zwei Artefakte.
  - Flakes zeigen sich unter Linux. Lokale Schleifen warten auf einen sparsam-Platz.

## UX-Umbau Schritt 3: Navigation in Bereichen (04.12.2026, Karte BF97A6C6)

- Entscheidung:
  - Hauptnavigation: Für dich · Aufgaben · Projekte · Suche (Seitenleiste am Computer, Tableiste am Handy). Der fünfte Bereich „Zeitleiste“ kommt mit Schritt 8 (die PWA-Ansicht fehlt noch); ihn hinzuzufügen heißt nur `AREAS` in `web/src/lib/areas.ts` ergänzen.
  - Keine Schublade „Mehr“ mehr. Überblick, Jetzt, Aktivität, Brain, Plätze und Kosteneffizienz sind bis Schritt 4 Knöpfe oben auf „Für dich“ und zählen zum Bereich Für dich.
  - Aufgaben unter `/tasks…` mit den Segmenten Heute · Anstehend · Als Nächstes · Eingang; der Kalender ist die Darstellung „Kalender“ (`/tasks/calendar`), kein Segment.
  - Teams, Agenten und Hilfe sind Einträge der Einstellungen (Hilfe als eigene Gruppe am Ende). Die Hilfeseite „Claude Code“ ist dieselbe wie „Claude Code (MCP)“ und führt dorthin.
  - Team-Einladungen am Handy im Konto-Menü (Punkt am Avatar, Eintrag „Team-Einladungen (n)“ → Einstellungen › Teams); am Computer bleibt die Glocke.
  - Die eigene Ansicht „Filter & Labels“ entfällt: Die Suche zeigt gespeicherte Filter und „Labels verwalten“ schon selbst.
  - Alte Adressen (`/today`, `/inbox`, `/calendar`, `/teams`, `/agents`, `/help/…`, deutsche Pfade) leiten per `replaceState` auf die neuen.
- Nachtrag nach der Abnahme (04.12.2026, f-c0fd8b89):
  - „Heute“ in der PWA enthält Überfälliges, zuerst (über `includeOverdue` aus Karte `DCFF6097`); „Anstehend“ bleibt ab morgen.
  - Kein Konto-Popover: Name/Avatar öffnet die Einstellungen; „Abmelden“ unten in der Einstellungsliste, Einladungen als Zahl an „Teams“.
  - Ein Eintrag „Agenten & Runner“ statt zwei.
  - Die Seite „Projekte“ wiederholt am Computer den Baum der Seitenleiste nicht.
  - „Weitere Ansichten“ als Liste unter „Braucht dich“, „Brain“ nur mit Verbindung (Vollmacht oder Kanalnachrichten).
- Grund: UX-Konzept §2/§3/§7 Schritt 3; jede Funktion an genau einem Ort (Linos Kritik K4), am Handy ohne versteckte Schublade.

## 25.12.2026: Politur der übrigen Seiten (Karte `3B035C44`, f-4349bb37; nur PWA, kein Deploy)

- **Orange auch auf den Nebenseiten nur auf der Sprechtaste**, auch bei Schaltern und Auswahlpunkten, obwohl der Katalog
  `toddler.html` sie orange zeigt. Grund: Linos Vorgabe „Orange nur auf der Sprechtaste“ geht dem Katalog vor. Umgesetzt
  an einer Stelle (`--ui-accent` neutral) statt je Seite, damit nichts zurückrutscht.
- **„Labels“ statt „Etiketten“** in allen Oberflächentexten. Grund: ein Wort je Sache; die Karte und die Filter sagten
  schon „Labels“.
- **Laden zeigt Platzhalter in Inhaltsform** statt eines Ladesatzes (`LoadingPlaceholder`, Satz nur für Vorleser).
  Grund: Regel in `GESTALTUNG.md`; `tests/polish-rest.test.ts` hält sie fest.
- **An/Aus-Einstellungen sind Schalter** (Server-Regeln, Transparenz, Mitteilungsinhalt, Zähler am Symbol, Webhook).
  Grund: Regel „an/aus macht der Schalter“.
- **Die Pipeline trägt den Seitentitel in Punktschrift** wie alle Seiten (Entscheidung vom 23.12.2026); die ältere Prüfung
  in `tests/v2-findings.test.ts` verlangt jetzt `type-dot`.

## Zeitleiste: Balken aus dem Verlauf (27.12.2026, Karte 7DEEAC43, f-2601597a)

- Lino am 27.12.: „Ja, Balken aus dem Verlauf“. Vorlage `berichte/todolino-ideen/zeitleiste.html` (Orchestrator).
- Beginn = erste Übernahme, Ende = letzter Statuswechsel einer erledigten oder zur Prüfung liegenden Karte; „in Arbeit“ läuft bis heute. Von Hand auf „in Arbeit“ gesetzt, nie übernommen: seit diesem Statuswechsel. Grund: beim Lesen aus dem Verlauf berechnet, wirkt rückwirkend, keine Migration, nichts wird erfunden (freigegebene und ohne Arbeit abgehakte Karten bekommen keinen Balken).
- Echte Arbeit geht dem Plan vor. Bei laufenden Karten steht der Rest bis zur Fälligkeit als Umriss dahinter. Beginn und Ende aus dem Verlauf sind nicht änderbar, die Fälligkeit schon.
- Meilensteine bleiben die angelegten (z. B. je Version). Aus Builds oder Versionsnamen werden keine erzeugt: Todolino speichert keine Versionen mit Termin.
- Heute-Linie bleibt rot statt orange wie im Entwurf. Grund: „Orange nur auf der Sprechtaste“.
- Die vorhandene Ansicht ist umgebaut (Diagramm und Handy-Liste), keine zweite; dieselben Felder `workStart`/`workEnd` liefert MCP `get_timeline`.
- Nach der Abnahme (27.12.2026):
  - Am Handy stehen die Meilensteine als Raute an ihrem Tag auf der Zeitachse, mit Wochenlinien hinter den Balken (wie in der Vorlage).
  - Gefüllt wird nur laufende Arbeit. Gemeldeter Fortschritt auf einer nie begonnenen Karte bleibt ein Umriss; der Prozentwert steht als Text dabei. Grund: Füllung heißt „daran wurde gearbeitet“.
  - Ab 11 sichtbaren Zeilen steht die Legende über der Ansicht statt darunter. Grund: sonst ist sie bei vollen Projekten nicht zu sehen.

## UX-Umbau Schritt 8: Zeitleiste lesen (25.12.2026, Karte 3FA84340)

- Vorlage: `design/ux-konzept/konzept.md` §6 und die Wireframes `zeitleiste-*`. Nur Web; keine Serveränderung.
- Technisch entschieden:
  - Sechster Eintrag „Zeitleiste“ in der Seitenleiste (vor „Jetzt“), fünfter Reiter am Handy. Dafür sind Suchtaste und Abstand in der Handy-Leiste schmaler.
  - Adresse `/timeline?zoom=&group=&project=|projectGroup=`; die letzte Wahl bleibt zusätzlich auf dem Gerät.
  - „Beginn“ schreibt `startOn` (`PATCH /v1/tasks/{id}/schedule`), „Fällig“ schreibt die Planung neu (`PUT /v1/planning/tasks/{id}`, Uhrzeit in Berlin bleibt).
  - Unter 700 px Breite Liste, darüber Diagramm; Detail ab 1280 px als Spalte, darunter als Blatt.
- Nicht in diesem Schritt: Ziehen, Verbinden, Tastatursteuerung, Rückgängig, „Nachfolger mitschieben“ (Schritt 9); gespeicherte Ansichten samt „Nur Konflikte“ (Konzept: später eigenes Feld); Umschalter „Zeitleiste“ im Projektkopf (Schritt 5 baut den Kopf).
- Grund: Konzept §6/§7; jede Funktion genau einmal (Projektauswahl sitzt in der Zeitleiste selbst).

- Nach den CI-Bildern (25.12.2026): Die Detailspalte steht erst ab 1280 px neben dem Diagramm (bei 1024 px blieben rund 90 px Zeitachse), darunter als Blatt. Das Diagramm beginnt an einer Datumsmarke. Fünf Reiter am Handy: Leiste 12 px vom Rand, Such-Taste 48 px; unter 353 px Leiste 4 px vom Rand, Such-Taste 44 px und engere Buchstaben, damit die Namen überall bei 11 px bleiben.
- Nach der Abnahme (25.12.2026):
  - „Früher“/„Später“ rücken um 7, 14 oder 56 Tage (Tag, Woche, Monat), weniger als sichtbar ist; das Diagramm folgt dem neuen Zeitraum statt auf heute zurückzuspringen.
  - Konflikt kurz („3 Tage zu spät“) in der Namensspalte, der Grund in Detail, Handy-Liste und Vorlesetext. So wird nichts abgeschnitten.
  - Handy (hoch und quer): Maßstab, Projektwahl und Gruppierung liegen hinter „Ansicht“.
  - Eine Karte steht unter ihrem frühesten Meilenstein, weitere als „◆ Name“. Nach Projekt gruppiert steht der Name an der Raute (Handy: unter der Überschrift).
  - Heute-Linie am Handy dunkel, damit Rot dort nur „zu spät“ heißt.

## Agenten starten als Projektrecht (25.12.2026, Karte 4F2C1AE5)

- **Standard nur Eigentümer, je Projekt umstellbar** auf ab Verwalten oder ab Bearbeiten (Umsetzungskarte 7 aus C10D41E1). Bestehende Projekte ändern sich nicht.
- **Keine Vererbung auf Unterprojekte.** Sonst bekämen Leute ein Startrecht, das der Eigentümer des Unterprojekts nie vergeben hat.
- **Nur eigene Läufe.** Ein Lauf arbeitet auf dem Mac der Person, die ihn gestartet hat; fremde Läufe sieht und stoppt nur der Eigentümer. Fortsetzen kann nur, wer gestartet hat; das gilt auch unter mehreren Team-Admins. Mitsehen ab Lesen: ADR 0055.
- **Automatische Starts bleiben beim Eigentümer,** weil der Wächter auf dessen Mac startet.
- **Recht verloren heißt Lauf beendet,** auch bei gesenkter Rolle, entzogener Freigabe oder verschobenem Projekt. Abbrechen ist sicherer als weiterlaufen lassen.
- **Über MCP braucht mehr Recht eine Bestätigung der Person,** weniger Recht wirkt direkt. Eine Verbindung soll Rechte nicht allein ausweiten.
- **Die Einstellung liegt im Teilen-Dialog,** weil dort schon steht, wer was darf. Einen zweiten Ort gibt es nicht.
- **Ablehnungen tragen das Feld `sentence`** neben `reason`: Satz für Menschen, Code für Programme.

## Genaues Datum auf Touch per Langdruck (04.12.2026, Karte 330C57F8)

- Entscheidung: `Timestamp.svelte` ist die einzige Zeitanzeige. Auf Touch öffnet ein Langdruck (500 ms) eine Blase mit der genauen Berliner Zeit; mit Maus bleibt der Tooltip (`title`). Kurzes Tippen auf die Zeit öffnet wie bisher die Karte.
- Nachtrag Abnahme R2 (04.12.2026): Die genaue Zeit endet auf MEZ/MESZ statt GMT+n. Board-Karten zeigen „erstellt … · geändert …“. Am Handy stehen die Aufgabenzeiten unter dem Titel statt hinter „Weitere Felder“.
- Grund: Lino wollte „genaues Datum im Tooltip/Langdruck“. Touch-Geräte zeigen `title` nie. Ein Tippen zum Umschalten würde in klickbaren Karten das Öffnen stören.

## Löschanträge gebündelt (4.12.2026, Karte E0BAE513, ADR 0026 Nachtrag)

- 4.12.2026 – In „Für dich“ werden Löschanfragen je Verbindung, Karte und Art gebündelt; **ein Tipp** bestätigt oder lehnt ab (Einzelauswahl optional). Grund: Lino, „~150 Einzel-Löschanträge sind zu viele“.
- 4.12.2026 – Gebündelt wird auf dem Server beim Lesen, je Ziel bleibt eine Anfrage. Grund: PWA und Apple-App gleich, bestehende Anfragen eingeschlossen, keine zweite Ausführung.
- Offen (Lino): Dürfen Agenten eigene, überholte Anhänge ohne Bestätigung entfernen oder nur als „überholt“ markieren? Bis zur Antwort: nein, nur gebündelt bestätigen.

## Blöcke holen nutzt die Abschnitte des Teil-Uploads (04.12.2026, Karte 491F9845)

- Entscheidung: Ein Abschnitt ist überall dasselbe: Zeilenbereiche plus SHA-256 beider Stände aus `.../diff` (`DeployPartialUpload`). Holen ist die Gegenrichtung, als Feld `blocks` der vorhandenen Pull-Wege, kein eigener Endpunkt. Nur mit Repo-Stand aus GitHub.
- Grund: Eine Adressierung für beide Richtungen; die SHAs verhindern, dass veraltete Zeilennummern falsche Zeilen holen.

## Plätze-Seite als Lagebild (04.12.2026, Karten 42EBA1D0 und 382D5679)

- Entscheidung:
  - Die Plätze-Seite bleibt der eine Ort für „was läuft, was hängt, was wartet auf mich“; kein zweiter Bereich in „Für dich“. UX-Schritt 4 („Für dich als Zentrale“) bindet später dieselben Bausteine ein (`SituationHead`, `BrainOrders`, `lib/seatsSituation.ts`) statt sie nachzubauen.
  - Der Orchestrator liefert Urteil und Aufträge, der Server rechnet nichts nach: `seats[].verdict`, `activity`, `waitingFor`, `header.idleWithWork`, `queue[].reviewer` und die Liste `orders` gehen unverändert durch (`contracts/seats.yaml` 1.3.0). Die PWA zählt nur und sortiert die Aufträge (Überfällige oben).
  - `lastSign` bleibt das Datum des Lebenszeichens; der Satz „was tut der Auftrag“ heißt `activity` (sonst bräche jeder ältere Melder).
  - „wartet grundlos“ zählt im Kopf unter „hängt“, denn es ist kein berechtigtes Warten.
  - Karte 382D5679 („wartet auf Lino/Teammitglied“) war nicht begonnen und ist hier mit erledigt (`waitingFor`, Filter „Wartet auf mich“).
  - Mitglieder sehen keines der neuen Felder (ADR 0049 unverändert).
- Grund: Lino (HITL 4.12. 14:15) sieht nicht, was läuft und wo es hängt, und dass das Brain Aufträge liegen lässt. Die Bewertung kennt nur der Orchestrator; eine zweite Bewertung im Server wäre eine zweite Wahrheit.
- Nachtrag nach Abnahme f-4db85d4a (Block, 04.12. abends; `contracts/seats.yaml` 1.5.0, Handbuch 1.80.0):
  - Der Server nimmt die Meldung so an, wie `tools/seats.py` sie schickt: `verdict.code` (deutsch) wird zu `kind`, bei `wartet_berechtigt` wird der Text nach „wartet:“ zu „worauf“, `since` der Bewertung fällt weg („hängt seit“ kommt aus `lastSign`). `verdict`, `history` und `header.verdicts` sind nachsichtig: Unlesbares fällt weg, die Meldung bleibt gültig. Grund: eine abgelehnte Meldung friert die Seite ein, und der Melder fällt nur bei `invalid_arguments` zurück.
  - Solange der Orchestrator kein `orders` schickt, werden Einträge mit `priorityLabel` „Lino-Auftrag“ im Server zu `orders` und verlassen die Warteschlange; damit stehen Linos Aufträge einmal, im eigenen Bereich, auch für die Apple-App.
  - Der Satz in `job` gilt als „gerade:“-Zeile, wenn kein `activity` kommt; `lastSign` steht als Uhrzeit („zuletzt aktiv 14:16“) statt „vor 30 Min.“; der Verlauf (`history`, letzte 5 Schritte) ist aufklappbar.
  - Im Kopf gelten die Zahlen des Brain (`header.verdicts`, auch Plätze ohne Kachel); jeder sichtbare „wartet grundlos“-Platz wandert von „wartet“ nach „hängt“, die Zählregel steht sichtbar unter „hängt“.
  - Kartentitel: der Orchestrator meldet die Karte als Kurz-ID; der Server setzt den Titel aus Todolino ein, wo der Leser die Karte lesen darf.
  - Mitglieder (ändert die Zeile oben, Lino 4.12. 14:25): bei Projekten, die sie lesen dürfen, sehen sie das Lagebild des Platzes (`activity` bzw. der `job`-Satz, `verdict`, `history`, `waitingFor`); sonst nur „Belegt“ ohne Text. Aufträge, `idleWithWork`, `verdicts` und Prüfer bleiben beim Besitzer.
  - Die Kacheln stehen direkt unter den Kopfzahlen; Aufträge und Kontingent folgen darunter, überfällige Aufträge verlinkt der Kopf.
- Nachtrag nach Abnahme f-4db85d4a Runde 2 (Needs changes, 05.12.; `contracts/seats.yaml` 1.6.0; ersetzt die Kopfzahl-Zeile oben):
  - Der Kopf zählt Plätze, jeden einmal, aus dem Urteil des Platzes; belegte Plätze ohne Kachel (`hiddenRunning`) oder ohne Urteil stehen als „ohne Urteil“. Die Platzzeile („1 von 26 Plätzen frei · 24 belegt“) steht direkt über den Zahlen und geht auf (belegt = arbeitet + wartet + hängt + ohne Urteil). Grund: `tools/seats.py` zählt in `header.verdicts` Aufträge (25 + 14 bei 23 belegten Plätzen); zwei Zählweisen auf einer Seite beantworten „wie viele arbeiten?“ nicht (K4).
  - Die Notiz des Brain verliert die Teile, die anders zählen oder die rote Zeile wiederholen („arbeitet N, wartet N, …“, „N Platz frei trotz bereiter Arbeit“, „Belegt N, M arbeiten (…)“). Mit der Orchestrator-Seite abgestimmt (Kommentar an 42EBA1D0, Rückfrage f-4db85d4a 05.12.): sie lässt die Teile weg und schickt den Grund freier Plätze als `idleWithWork.reason`.
  - Rote Zeile ohne Grund sagt „Das Brain nennt keinen Grund.“: eine fehlende Ausrede ist für Lino selbst eine Auskunft.
  - Aufträge aus der Warteschlange: „vergeben: f-…“ bekommt die Karte des Platzes oder Eintrags mit dieser f-ID aus derselben Meldung; „Frage XXXXXXXX-XX“ wird zur Frage in Todolino (Text, „Frage beantworten“), nur bei lesbarem Projekt.
  - Sperrgrund „Kontingent“ als sechstes festes Wort für Mitglieder statt „Sonstiges“ (Codex-Wochenkontingent).

## „Heute“ enthält Überfälliges, in Zähler und Liste (04.12.2026, Karte DCFF6097)

- Entscheidung: Überfällige gehören in „Heute“, zuoberst. Die PWA fragt `GET /v1/planning/today?includeOverdue=true`; ohne Parameter bleibt die Route beim Kalendertag.
- Grund: Konzept §4 („Überfälliges steht in Heute oben“). Der Zähler zählte sie schon. Die Apple-App setzt Überfällige selbst über die Liste; ein geänderter Standard zeigte sie dort doppelt. MCP `list_planned_tasks` bleibt unverändert.

## Anrufe: eigene VoIP-Token-Tabelle, nur das eigene Konto (04.12.2026, Karte 385ECBD5)

- Entscheidung:
  - VoIP-Tokens (PushKit) liegen in `voip_devices`, nicht als Spalte in `push_devices`. Die bestehenden Alert-Wege bleiben unverändert.
  - `start_call` klingelt nur auf den Geräten des eigenen Kontos. Ein Anruf ohne erreichtes Gerät ist sofort `missed`; ohne Antwort nach 45 s ebenfalls. Kein Wiederholen über die Outbox.
  - Der Grund des Anrufs geht nie über APNs; der Push trägt nur `callID` und `callerName`.
  - Nach „Annehmen“ startet die App das T2-U-Gespräch selbst und gibt die `callID` mit; die Server-Teile bleiben getrennt (Frage 686E9F8C, 04.12. 21:06).
- Grund:
  - Ein Alert an ein VoIP-Token (oder umgekehrt) lehnt Apple mit `DeviceTokenNotForTopic` ab, und der Server widerruft dann das Token. Eine eigene Tabelle schließt das aus, ohne die Abfragen im Alert-Weg anzufassen.
  - Karte 18C85554 sieht „Weg pro Nutzer“ vor: Jedes Brain ruft seinen eigenen Menschen an. Fremde Konten anzurufen bräuchte ein eigenes Recht.
  - Ein später Klingelton nützt nichts; das Brain schreibt bei `missed` Text.

## Anrufe: Nachtruhe 22 bis 7 Uhr und Recht zum Anrufen (04.12.2026, Abnahme f-035a0d1d, Karte 385ECBD5)

- Entscheidung:
  - Nachtruhe: Von 22:00 bis 07:00 Uhr Berliner Zeit lehnt der Server jeden Anruf ab (`409 quiet_hours`, REST und MCP). Es wird nichts angelegt und nichts gesendet. Die Zeiten gelten für alle Konten fest im Code (`QuietHours` in `Calls.swift`); eine Einstellung je Konto kann später additiv dazukommen.
  - Anrufen darf jede Verbindung des Kontos mit Scope `tasks:write`, auch eine, die nur für einzelne Projekte freigegeben ist. Ein Anruf erreicht nur den Menschen desselben Kontos.
  - Prüfen und Anlegen eines Anrufs laufen in einer Transaktion unter der Zeilensperre des Kontos (`lockRow`), damit höchstens ein Anruf klingelt.
- Grund:
  - Lino hat für T3 entschieden: „nie in der Nachtruhe“ (Karte 18C85554, 3.12.). Die Zeiten waren dort offen. 22 bis 7 Uhr deckt die übliche Nachtruhe ab. Die Sperre sitzt im Server, nicht nur im Handbuch, damit auch ein Brain, das das Handbuch nicht liest, nachts nicht klingelt.
  - Ein Anruf gehört zum Konto, nicht zu einem Projekt: Er verrät keine Projektdaten über den `reason` hinaus, den der Aufrufer selbst schreibt, und erreicht nur den eigenen Menschen. Ein zusätzliches Projektrecht schützt hier nichts. Die Freigabe ist der OAuth-Scope beim Verbinden; wer der Verbindung `tasks:write` nicht geben will, gibt nur `tasks:read`.
- Rückweg: `QuietHours` anpassen oder `start_call` eine eigene Scope-Prüfung geben; beides betrifft nur `Calls.swift` und `MCPCallTools.swift`.

### Nachtrag 16.12.2026: Nachtruhe je Konto (Karte A9A5A6F2)

- Entscheidung: Jedes Konto stellt sein Fenster selbst ein (`GET`/`PUT /v1/me/call-settings`, nur Personensitzung), Standard bleibt 22:00 bis 07:00 Uhr. Eigene Tabelle `call_settings` statt des Einstellungs-Dokuments. Gleicher Beginn und Ende wird abgelehnt (`invalid_quiet_hours`). Die Zeitzone bleibt Europe/Berlin. Es gelten die Werte des angerufenen Kontos.
- Grund: Das Einstellungs-Dokument ist über MCP `update_settings` beschreibbar; wer anruft, darf seine eigene Grenze nicht verschieben. Gleiche Zeiten wären mehrdeutig (nie oder immer Ruhe).
- Rückweg: Zeile in `CallService.start` entfernen, dann gilt wieder `QuietHours`; Route und Tabelle können stehen bleiben (rein additiv).

## Telefon T2, erster Ausbau: Fragen klären per Gespräch (04.12.2026, Karte 47829A7A)

- Entscheidung:
  - Neuzuschnitt durch Lino (04.12. 15:20, Kommentar 74CB3535): Der erste Stand klärt offene Fragen und Reviews per Gespräch. Nur ein Weg: **OpenAI Realtime vom Server**, weil er schneller steht (die App braucht nur einen WebSocket, der Mac nichts; Schlüssel bleibt auf dem Server, Frage 7C8589C6). Wegwahl per Heartbeat, Weg lokal, Rückfrage bei Mac-Ausfall und Plakette mit Weg sind zurückgestellt und als Code entfernt, nicht halb gebaut.
  - Tagesordnung beim Start fest: offene Fragen und wartende Reviews, die die Person sieht; blockierend zuerst, dann Projektname, dann älteste. Optionen mit Buchstaben, Empfehlung = Option mit „Empfehlung“, sonst die erste.
  - Gespeichert wird nur ein vorher gemerkter Vorschlag nach dem Ja (`propose` → `confirm`), über dieselben Dienste wie answer_question/decide_review, mit `answeredVia` = `telefon` und Kommentar „Per Telefon beantwortet: …“ bzw. Notiz „Per Telefon: …“. Am Ende Zusammenfassung in #brain.
  - Der Assistent (OpenAI) antwortet selbst und ruft Werkzeuge, die der Server ausführt; die Knöpfe „Weiter“, „Später“, „Erklär genauer“ führt der Server direkt aus und teilt dem Assistenten das Ergebnis mit.
  - Kunde A: Einträge aus Projekten von Kunde A (lokal-only wie `VoicePrivacy`) liest der Weg OpenAI nicht vor; sie bleiben für den Weg lokal (`localOnlySkipped`). Das ersetzt für diesen Ausbau die frühere Regel „Kunde A ohne Sonderregel“ (E34C6945), die für frei gesprochene Lagefragen galt; `localOnlyNotice` bleibt. Klasse C bleibt per Sprache gesperrt.
  - Ein Zähler und eine Grenze je Person mit T1-5 (`voice_speech_usage`, `SpeechService.book` nur sichtbar gemacht). Recht „Sprache nutzen“ über `voice_grants` (Person oder Team, nur Administratoren vergeben; Administratoren immer; Team ohne Zeile = aus).
- Grund: Linos Neuzuschnitt; Konzept 046BF783 (Stand 4b6854e), Berechtigungskonzept 6.3. Ein deploybarer Stand statt aller Wege halb.

## Telefon T2-U, PWA-Anzeige (05.12.2026, Karte C40D42B2)

- Entscheidung:
  - Die PWA zeigt nur, was der Server meldet: Weg aus `route`, Betrag aus `usage.label`, Zustände aus `state`. Kein eigenes Ereignis, keine Oberfläche für Weg lokal oder Rückfrage ohne Serverereignis (Brain, 04.12.).
  - Eigene Einwilligung fürs Gespräch, einmal je Konto und Gerät (localStorage), wie die App 48BD0E19. Sie unterscheidet sich von der Einwilligung für Sprachnachrichten.
  - E2E mit dem Stub `scripts/realtime-mock.py` (OpenAI Realtime, nie ein echter Aufruf). Der Stub ist wie der Anthropic-Stub in `web-check.sh` und `e2e-ci.sh` eingebunden.
- Grund: Kein zweiter Weg neben dem Server. Der Weg lokal (7F1575D3) soll ohne Umbau an derselben Stelle erscheinen.

## Vollmacht entscheidet gebündelte Löschanträge (05.12.2026, Karte 0843D13A)

- Entscheidung: Eine Verbindung mit Brain-Vollmacht darf Löschanträge anderer Verbindungen (Anhänge, Kommentare, Kriterien) bestätigen oder ablehnen, mit Zitat, Protokoll und Notiz an der Karte; auf `action_requests` und `DeletionBundles`, kein zweites Datenmodell.
- Grund: Linos Vorgabe vom 4.12. 18:30. Ändert ADR 0032 („keine Sammelentscheidung per MCP“) nur für diese drei Löscharten.

## Anzusehende Anhänge am Review (05.12.2026, Karte 4667F414)

- Entscheidung: Die Review führt eine eigene Liste `attachmentIDs` (Spalte an `task_reviews`), neben `variants`; kein Kennzeichen am Anhang selbst. Die PWA zeigt an der Review nur diese und klappt die übrigen Kartenanhänge ein.
- Grund: Welche Datei anzusehen ist, gehört zur einzelnen Anfrage (Lino 4.12.: „die Anhänge, die ich mir angucken soll, direkt ans Review hängen“). Die Anhänge selbst und ihre Rechte bleiben unverändert.

## Lade-Effekte nennen ihre Abhängigkeiten selbst (05.12.2026, Karte 73582398)

- Entscheidung: Der Lade-Effekt der Projektseite ruft `reload` in `untrack` auf; Auslöser sind nur die ausdrücklich genannten Werte. Beim Öffnen werden die Projekt-Einstellungen nicht neu gelesen, wenn sie jünger als 5 s sind (wie `CommandCenter`).
- Grund: Mitverfolgte Lesezugriffe luden nach jedem Neulesen der Einstellungen die Karten doppelt. Die Kaltstart-Grenze bleibt bei 10.

## Alte Sync-Baumansicht entfernt, Wächtertest statt Stehenlassen (05.12.2026, Karte F3B8C445)

- Entscheidung:
  - Die Hilfen der alten Sync-Baumansicht (EABB035C, ersetzt durch die Abgleich-Tabelle E3A96243) sind gelöscht, ebenso `BoardView.svelte` und vier Swift-Reste ohne Aufruf (`cleanTitle`, `BindingRequest`, `AttachmentConfigError`, `reconfigurePush`).
  - `web/tests/deployDeadCode.test.ts` hält fest: kein `deploy.sync.*`-Text ohne wörtliche Verwendung im Quelltext, die gelöschten Namen bleiben weg.
  - `buildTree`, `compareBy` und `sideBySide` in `deploy.ts` bleiben (laut Auftrag, mit Tests); `buildTree` und `compareBy` erreicht die Oberfläche derzeit nicht mehr.
- Grund: Wer die Deploy-Ansicht ändert, soll keine zweite, tote Fassung mitpflegen. Der Wächtertest verhindert, dass tote Texte unbemerkt zurückkommen. Verhalten unverändert.

## Ein IP-Parser, drei Sperrregeln; gemeinsame Helfer je einmal (05.12.2026, Karte 090F504D)

- Entscheidung:
  - `Security/IPAddress.octets` ist der einzige Zerleger für numerische Adressen. Er entfernt ein Klammerpaar `[…]` und danach die Zone `%…`.
  - Die Sperrregeln SMTP/S3 (`OutboundGuard`), Webhook (`WebhookTarget`) und Deploy (`DeployNetworkPolicy`) bleiben getrennt (ADR 0025, 0045). Deploy lehnt die Klammer-Schreibweise weiter ab (`DeployNetworkPolicy.octets` gibt bei führendem `[` nil).
  - Je eine Funktion für Namen/Titel (`boundedText`, Grenze und Fehlercode als Parameter), JSON-Textfeld (`optionalString`), Teillisten (`Array.chunked`) und den APNs-Sender (`APNsSender.configured`). Neue Stellen nutzen diese.
- Grund: Eine Korrektur am Parser wirkt überall. Verhalten unverändert; `Tests/TodoKitTests/SharedHelperTests.swift` hält die Entscheidungen aller drei Regelwerke als Tabelle fest.

## Anhänge: überholt markieren statt Kopien, Namen in der Mitte kürzen (05.12.2026, Karte 6E62CE6E)

- Entscheidung:
  - Ein fertiger Anhang trägt `superseded_at` (nullable, Migration `AddAttachmentSuperseded`). Markieren per REST `POST /v1/attachments/{id}/superseded {superseded}` und MCP `mark_attachment_superseded` (Scope `attachments:write`, Klasse A, umkehrbar, Bearbeitungsrecht an der Aufgabe, fremd = 404). Eine Regel: `AttachmentService.setSuperseded`.
  - Überholte Dateien bleiben erhalten und abrufbar; die PWA zeigt sie ausgegraut in der eingeklappten Gruppe „Überholt (n)“. Agenten laden keine `UEBERHOLT-`-Kopien mehr hoch (Handbuch 1.85.0, Plugin-Skill).
  - PWA-Kachel: Name in der Mitte gekürzt (Anfang…Ende, Revision und Endung bleiben); würden zwei Namen gleich aussehen, steht der volle Name (umbrechend). Voller Name per Tooltip und Tippen; Upload-Zeit aus `createdAt` (Berlin).
- Grund: Elf ähnlich benannte PDFs waren am Ende abgeschnitten und nicht zu unterscheiden; Kopien mit Präfix vervielfachten die Liste. Löschen bleibt Klasse C, Überholt-Markieren ist harmlos und umkehrbar.

## Gegen Flackern: Daten zentral frisch halten statt je Ansicht (05.12.2026, Karte 82DC34E0)

- Entscheidung:
  - Die API-Schicht verwirft keinen Lesestand, sie liest neu: Lief während eines geteilten GETs eine Schreibaktion, wird das GET wiederholt (höchstens dreimal).
  - Ein Nachladen-Aufruf während eines laufenden Nachladens wird nicht verworfen, sondern danach einmal nachgeholt.
  - `settle` hält einen erledigten Eintrag nach Erfolg noch 5 s versteckt; Rückgängig und Fehler geben ihn sofort frei (`forget`).
- Grund: Lino 5.12.: „Ursache zentral beheben, nicht je Ansicht“. Alle Ansichten lesen über `api.ts` und blenden über `settle` aus; damit gilt der Fix überall. Keine Versionsnummern pro Liste nötig.

## Nach einer Aktion stimmen Zähler und Name sofort (05.12.2026, Karte 82DC34E0, Nachforderung)

- Entscheidung:
  - Die Zähler im Projekt-Überblick (Reiter-Zahl, Kopfzeile „Offene Fragen/Fällige Reviews“, „Alle (n)“) ziehen Einträge ab, die `settle` gerade ausblendet. Sie folgen damit der Liste und nicht erst dem langsamen Nachladen.
  - Weitergeben zeigt die gewählte Person sofort (`Responsibility`, lokaler Stand `chosen`). Das gilt, bis die Liste sie liefert, bei Ablehnung bis zur Rücknahme, höchstens 20 s.
  - Unter „Für mich“ verlässt eine weitergegebene Karte die Liste sofort wie eine beantwortete (`leaveKey` → `settle`). Das Laden dort läuft in einer Warteschlange (wie `CommandCenter.refresh`).
  - In der geöffneten Karte sind Frage und Review sofort bestätigt (`SettleSlot`, gleiche Schlüssel wie in den Listen), klappen aber nicht zu (`keep`). Die Bestätigung bleibt über dem Block, bis das Nachladen ihn an derselben Stelle durch den beantworteten bzw. entschiedenen Block ersetzt. „Rückgängig“ steht schon in der Bestätigung, sobald der Server die Entscheidung gespeichert hat. (Nachprüfung 1: Das Zuklappen ließ die Stelle 1–2 s leer, dann kam ein neuer Block; das war wieder „weg, wieder da“.)
  - Abzug der Zähler ab dem Tippen, nicht ab dem Zuklappen: Ein Zählerstand, der nach dem Tippen erfragt wurde, wird nicht mehr abgezogen (bei schnellem Server sonst doppelt).
  - `settle` hält erledigte Einträge 5 s ab dem Schließen des letzten Dialogs. Das Nachladen der Listen dahinter bleibt aufgeschoben (Fokus, Tippen), statt es während des Dialogs zu erzwingen.
- Grund: Die Abnahme sah nach dem ersten Fix etwa 5 s alte Zähler. Beim Weitergeben stand bis zu 5 s noch die alte Person. Ein Nachladen, das vor der Aktion begann, liefert den alten Stand; die Anzeige darf darauf nicht warten.

## Exporte ohne Oberflächennutzung gelöscht, auch wenn Tests sie prüfen (05.12.2026, Karte F3B8C445)

- Entscheidung: 23 Exporte in `web/src/lib` ohne Treffer außerhalb ihrer Definition und ihrer Tests sind gelöscht (Liste: `docs/pflege/2026-12-05.md`). Ihre Tests fallen mit weg, außer sie prüfen verbliebenes Verhalten (dann über die weiter genutzte Funktion). `web/tests/deadExports.test.ts` hält die Namen draußen.
- Grund: Ein Test, der nur eine ungenutzte Funktion prüft, hält tote Logik am Leben. Verhalten der Oberfläche unverändert.

## Entwurfs-PRs ohne CI (05.12.2026, Karte 57A7D9C0)

- Entscheidung:
  - Jeder Job in `ci.yml` überspringt Entwurfs-PRs; `ready_for_review` startet den vollen Lauf. Auch keine Schnellprüfung.
  - Neue Jobs in `ci.yml` bekommen dieselbe `if`-Bedingung.
  - Kein Workflow hat `schedule` oder macOS-Runner; so bleibt es. Die Läufe auf `main` bleiben unverändert.
- Grund: Das Actions-Budget stand bei 90 %. 18 rote CI-Läufe in 24 h waren alle PR-Iterationen. Erst lokal grün, dann „Ready for review“.

## UX-Umbau Schritt 6: Einstellungen in 10 Seiten (05.12.2026, Karte CA6A7FE4)

- Entscheidung:
  - 36 Einstellungsseiten werden 10 Seiten; jede alte Seite ist ein Abschnitt. Zuordnung: [UX-EINSTELLUNGEN.md](UX-EINSTELLUNGEN.md), im Code nur `web/src/lib/settingsNav.ts`.
  - Alte Adressen werden auf `/settings/<seite>#<abschnitt>` umgeschrieben und springen zum Abschnitt.
  - Die alten Komponenten bleiben als Abschnitte; Sicherheitsbestätigungen (Vollmacht, Verbindungen, Webhook) ändern sich nicht.
  - Nach der Abnahme (05.12., f-23bb867c) ist „Agenten-Zugriff“ verbindungszentriert (Konzept §4): eine Zeile je Verbindung mit Projekten/Gruppen und Schalter „Vollmacht“; der Abschnitt „Brain-Vollmacht“ entfällt, seine Adresse führt auf „Verbindungen & Vollmacht“. Zwei Aktionen heißen verschieden: „Zugriff ändern“ (Verbindung) und „Vollmacht-Umfang ändern“.
  - Die Karte „Meine Teams“ in „Berechtigungen“ entfällt (die Teams stehen auf derselben Seite darüber).
  - „Abmelden“ steht auf der Seite Konto statt in der Einstellungsliste.
  - Einstellungen zeigen Liste und Seite erst ab 1024 px nebeneinander (vorher 768 px): dazwischen blieben neben der App-Leiste rund 200 px für den Inhalt und fünf Seiten liefen seitlich über.
  - Ein Abschnitt hat genau eine Überschrift; die zweite Erklärzeile entfällt.
- Grund: Konzept §4/§7 Schritt 6 und die Befunde der Abnahme (zwei Listen derselben Sache, ein toter Knopf, doppelte Texte).
- Nicht geändert: Fachbegriffe der Verwaltungsfelder (APNs, STARTTLS, „aus“) standen schon vor dem Umbau so da und gehören zu den Server-Einstellungen, nicht zu diesem Schritt.

## Rückgängig-Banner: 30 s, eine Zeile, Server-Fenster bleibt 5 min (05.12.2026, Karte 4411DBA1)

- Entscheidung:
  - Das Banner nach einer Entscheidung (`ReviewUndoToast`, das einzige Rückgängig-Banner der PWA) bleibt 30 s (`UNDO_BANNER_MS`, `bannerUntil`), nie länger als das Server-Fenster. Am Handy steht es einzeilig über der Tableiste und der Safe-Area, mit kurzem Text und „Rückgängig“, ohne Countdown.
  - Das Rückgängig-Fenster des Servers bleibt 5 min (`WorkflowLimits.reviewUndoWindow`). Im Kartenfenster gibt es weiter „Rückgängig“ mit Restzeit.
- Grund: Lino (5.12.) „30 Sekunden Sichtbarkeit reichen“; gemeint ist das störende Banner. Eine kürzere Server-Frist hätte einen Vertrag, die native App und den Variantenhinweis „5 Minuten“ geändert, ohne dass die Karte das verlangt. Wer sich später umentscheidet, findet „Rückgängig“ im Kartenfenster.
- Rückweg: `UNDO_BANNER_MS` in `web/src/lib/reviewUndo.ts`.

## Elementkatalog Toddler in der Web-App (24.12.2026, Karte 92A55DE9)

- Jedes übernommene Element ist ein Baustein in `web/src/lib/components/ui/`; wo die App es schon zeigte (Rückgängig-Meldung, Fragen), nutzt sie jetzt diesen Baustein statt einer zweiten Fassung. Was die Web-App nicht braucht, steht mit Grund in `GESTALTUNG.md`.
- Die Karte beim Verschieben wird angehoben (gedreht, tiefer Schatten) statt ausgeblendet: ausgeblendet las sie sich wie gesperrt.
- CI-Läufe auf `main` werden nicht mehr von nachfolgenden abgebrochen (eigene Gruppe je Commit, auch ein wartender Lauf bleibt): sonst gibt es bei dichter Folge von Merges keinen vollständigen Nachweis für `main`. Für wartende Läufe ersetzt am 02.01.2027 (unten „Kürzere CI auf main“).

## Ein Vorschlag je Ziel, Sperre nur für Inhalt außerhalb des Git-Verlaufs (05.12.2026, Karte 6D52838B)

- Entscheidung:
  - Wird ein Deploy-Plan beantragt (REST `.../request`, MCP `request_deploy`, auch die Freigabe in der PWA beantragt zuerst), werden alle älteren offenen Pläne desselben Ziels `superseded` mit `supersededBy`. Ihr Inhalt wird verworfen; Freigeben antwortet `deploy_plan_superseded`. Später angelegte Pläne bleiben. Kein eigenes Werkzeug zum Zurückziehen: Die Antwort nennt die überholten in `replaced`.
  - Ersetzt am 16.12. (Karte 378144D4, siehe unten): Schon ein neuer Plan ersetzt die älteren nur geplanten.
  - Sperren mit Stand aus GitHub prüfen den Git-Verlauf statt nur den letzten Upload: Die Blob-ID des Serverinhalts (roh, LF, CRLF) wird im Verlauf der Datei im geplanten Commit gesucht (`commits?path` und `contents?ref`, je Datei die letzten 10 Fassungen, höchstens 60 Abfragen je Plan oder Abgleich). Treffer = bekannter alter Stand, Grund `older`, keine Sperre. Ohne Treffer, bei GitHub-Fehlern oder über der Grenze bleibt die Sperre (vorsichtig).
  - Gepullt, aber nur in einem Branch, sperrt weiter; erst gemergt (im Verlauf des hochgeladenen Commits) ist der Stand bekannt.
  - Die PWA erklärt `server_changed` in drei Sätzen (was, geht es verloren, Empfehlung) und bietet am Plan „Unterschied ansehen“ (vorhandenes Diff-Panel) und „Als Pull Request holen“ (vorhandener Holen-Weg). Keine zweite Diff- oder Holen-Logik.
- Grund: Lino (5.12.): zwei Vorschläge für dieselbe Datei und eine Sperre für schon heruntergeladene Serveränderungen verwirren. Der Git-Verlauf ist die Quelle, was „bekannt“ ist; die Blob-ID lässt sich aus dem Serverinhalt selbst rechnen, ohne Dateien herunterzuladen.

## Anhänge in der App ansehen: eine Ansicht, PDF mit pdf.js (05.12.2026, Karte 4667F414) — für Review-Varianten überholt am 15.12. (siehe unten)

- Entscheidung:
  - Alle Anhänge öffnen in einer Ansicht in der App (`FileViewer`), nicht mehr in einem neuen Tab. PDFs zeichnet pdf.js (`pdfjs-dist`, genau 4.10.38) Seite für Seite auf Canvas; das Paket lädt erst beim Öffnen.
  - Der Server bleibt unverändert: die Vorschau-Route liefert weiter nur Bilder, PDFs liest die PWA über `/download`.
  - Einklappen von Dateien geht überall über `FoldToggle` mit dem Wort „Übrige …“; gezählt werden nur Dateien, die die offene Review nicht nennt.
- Grund: Am Handy laden Browser ein PDF herunter oder zeigen eingebettet nur die erste Seite; die Standalone-PWA verlässt man mit einem neuen Tab. Ein eingebettetes PDF bräuchte dazu eine gelockerte Sandbox-CSP an der Download-Route. Eine Einklapp-Bedienung statt zwei vermeidet widersprüchliche Zahlen (Abnahme B3).

## Runner-Lauf bekommt ein kurzlebiges MCP-Token, Weg A (05.12.2026, Karte C68A66E3)

- Entscheidung:
  - Lino (18:22, Frage F4D0FDD9): Der Server stellt je Lauf ein MCP-Token aus; der Runner reicht es an Claude Code weiter. Kein dauerhaftes Token auf dem Mac, keine eigene Anmeldung von Claude.
  - Das Token kommt einmalig in der Antwort auf den Claim (`Run.mcpToken`, `contracts/agents.yaml`). Technisch ein gewöhnliches Access-Token eines verborgenen `OAuthGrant` (`oauth_grants.run_id`, Client „Todolino Runner“): `/mcp` und alle Werkzeuge bleiben unverändert, kein zweiter Authentifizierungsweg.
  - Reichweite: nur das Projekt des Auftrags (`explicitProjects`), Rechte der Person des Geräts, Scopes ohne `account:*`, `sharing:*`, `teams:*`, `admin:*`, `projects:write`, `filters:write`.
  - Laufzeit: höchstens 12 h, ohne Refresh-Token; zusätzlich prüft jede `/mcp`-Anfrage den Lauf (`RunMCPToken.isLive`): Lauf beendet, Auftrag nicht mehr offen (Stopp, Abbruch, Eigentümerwechsel), Gerät gesperrt, Grant widerrufen (`OAuthRevocation.run`) oder Token abgelaufen ergibt 401.
  - Run-Grants erscheinen nicht in der Verbindungsliste, im Teilen-Dialog und in der Brain-Verwaltung (`run_id` nicht leer wird gefiltert).
- Grund: Lauf und Projekt als Bindung begrenzen den Schaden eines abgegriffenen Tokens; der vorhandene Grant-Pfad liefert Rechteprüfung, Projektbegrenzung und Widerruf ohne neue Logik. Der Runner-Teil (Token an Claude Code übergeben) folgt als eigene Karte im Apple-Repo.

## 24.12.2026: Zugriffsgrenzen für Lauf-Token, Anmeldeanfragen und Einladungen (Karte DD631E39)

- Seit D091535A (25.12.) gehört `test_deploy_target` nicht mehr dazu: ein Lauf hat kein `projects:write`, und der Ziel-Test schreibt eine Probedatei.
- Lauf-Token arbeiten am Board ihres Projekts. Werkzeuge auf Kontoebene gehören nicht dazu; die sichtbare Werkzeugliste ist in einem Test festgehalten.
- `request_connection` über den Zugriff der anfragenden Verbindung hinaus: nur mit Warnung (Nachtrag 25.12. unten).
- Einladungen über MCP: Neue Personen bestätigt die Person. Die Bestätigung nennt alle Projekte, die das Team erreicht; die anfragende Verbindung liest diese Namen nicht.
- Grund: Jeder Zugang soll nur so weit reichen wie sein Auftrag.
- 25.12.2026, Linos Wahl im Review (Variante „warn“), gebaut: Statt `exceeds_own_access` nennt die Bestätigung als Warnung, was über den Zugriff der anfragenden Verbindung hinausgeht; nur der Tipp der Person führt aus, die anfragende Verbindung liest die Warnung nicht. Wächst der Zugriff nach der Anfrage, läuft sie nicht (`access_changed`, beim Abholen `access_denied`). Eine andere Ressource bleibt abgelehnt. Grund: Linos Entscheidung an Karte DD631E39; bestätigt wird nur, was auf der Karte stand.

## Eingangsbestätigung ist eine Reaktion, keine Antwort (05.12.2026, Karte 8727B0D2)

- Entscheidung:
  - Eine Tabelle `comment_reactions` (Ziel: Kommentar oder Nachricht des Brain-Kanals; Art `received`, `forwarded`, `working`, `done`; Handelnder Person, Agent oder Server; `note`, bei `forwarded` Pflicht: an wen). Eine Reaktion je Handelnden und Art, erneutes Setzen ändert nur den Hinweis. Kein zweites System neben Antworten: `add_comment` bleibt für Inhalt.
  - REST `PUT/DELETE /v1/tasks/{id}/comments/{cid}/reactions/{art}` und MCP `react_to_comment {commentID, reaction, note?}` (Scope `comments:write`, Kommentarrecht) teilen `ReactionService`. Reaktionen stehen als `reactions` an der Kommentarliste (REST und `list_comments`) und an Kanalnachrichten.
  - Die servereigenen Quittungen sind Reaktionen: Der Assistent (ADR 0049) setzt bei der Übergabe `forwarded` (Server, „Brain“) statt eines Hinweistextes; die Quittung „Verstanden, ich habe es an das Brain weitergegeben“ für einen Sprachauftrag ist `forwarded` an der gesprochenen Nachricht statt einer Kanalnachricht (der Text bleibt als gesprochene Antwort im Lauf). `assistantState` bleibt im Vertrag (Mac-Wächter, ältere Clients), die PWA zeigt es nicht mehr als Text.
  - Personen setzen selbst `received`, `working`, `done` (`forwarded` braucht einen Empfänger und ist für Agenten und den Server).
  - Handbuch-Regel (1.87.0): eine reine Eingangsbestätigung ist eine Reaktion, keine Antwort.
  - Reaktionen lösen weder Aktivitätsereignis noch Webhook noch Wächter-Weckruf aus (sie sind keine Nachricht); die Live-Aktualisierung läuft über die Aufgabe.
- Grund: Lino (5.12. 11:05, HITL): eine reine „weitergegeben“-Nachricht soll ein kleines Icon an seiner Nachricht sein, wie Reaktionen bei WhatsApp. Eine eigene Tabelle statt Spalte am Kommentar, weil mehrere Handelnde mehrere Marken setzen und der Brain-Kanal (andere Tabelle) dieselbe Darstellung braucht.
- Offen: Die Quittung des Mac-Wächters (`tools/chat_waechter.py` im Orchestrator, schreibt „Ein Agent hat die Nachricht übernommen“ per `add_comment`) liegt außerhalb dieses Repos und sollte auf `react_to_comment` (`working`) umgestellt werden.

## Verbindungen schließen Unterprojekte per Haken ein (25.12.2026, Karte BBD9F607)

Ausführlich in [ADR 0056](adr/0056-verbindungen-mit-unterprojekten.md). Selbst entschieden, mit Grund:

- **Vorgeschlagen, nicht gesetzt:** Bestehende Verbindungen bekommen den Haken erst mit dem Speichern, sonst würden Rechte still wachsen.
- **Ein abgewähltes Projekt beendet den Zweig:** Wer „Buchhaltung“ abwählt, meint auch, was darunter liegt.
- **Abwählen gewinnt auch in älteren Apps (26.12.2026):** Streicht eine App, die den Haken nicht kennt, ein Projekt darunter, wird es ausgeschlossen, auch neben einer Gruppe oder „alle außer“. Sonst käme es über den Haken zurück. Wieder anwählen hebt das auf.
- **Vollmachten ohne Haken:** Sie erlauben Entscheidungen im Namen der Person und nennen jedes Projekt einzeln.
- **`project_not_released` nur bei lesbaren Projekten:** Sonst verriete die Antwort, dass es ein fremdes Projekt gibt.
- **Zusammenführen und Projektseite veröffentlichen (28.12.2026):** Lino hat beides freigegeben (Rückfrage 9842C5FC). Kein Server-Deploy, kein Release.
- **Handbuch 1.118.0, `oauth-mcp.yaml` 1.54.0 (28.12.2026):** `main` hat 1.117.0 und 1.53.0 inzwischen für den Entscheidungsstapel vergeben.

## Einzelne Runner-Bindung widerrufen (05.12.2026, Karte 54374037)

- Entscheidung:
  - `DELETE /v1/agents/bindings/{id}` und MCP `revoke_runner_binding` widerrufen genau eine Bindung eines eigenen Geräts. Offene Aufträge werden abgebrochen, laufende Runs abgezäunt (der Slot bleibt bis „stopped“ vom Runner belegt), Pipelines gestoppt; dieselbe Routine wie beim Besitzerwechsel (`AgentService.withdraw`), kein zweiter Pfad.
  - Bindungen mit Verlauf bleiben als Zeile mit `revoked_at` (Fremdschlüssel von Aufträgen/Runs); ohne Verlauf wird die Zeile gelöscht. `authorized`, Freigabe, Pipeline-Start und Auto-Start lehnen widerrufene Bindungen ab; Gerätelisten zeigen sie nicht mehr.
  - `taskID` lieferte die Runner-Auftragsliste schon (`AgentJobDTO`); die PWA verlinkt den Auftrag jetzt mit der Karte (Kartenfenster, Deep-Link `?card=task:<id>`).
- Grund: Bisher ließ sich nur das ganze Gerät widerrufen; ein Mac mit mehreren Repositories verlor damit alle Projekte.

## ChatGPT als MCP-Client: Origin und Basic-Auth (05.12.2026, Karte D59716DA)

- Entscheidung:
  - `/mcp` lässt neben RP-Origin und Issuer die Origins gehosteter MCP-Clients zu (`MCPController.clientOrigins`: `https://chatgpt.com`, `https://chat.openai.com`). Andere Browser-Origins bleiben `403`.
  - Der Token-Endpunkt nimmt `client_id` auch als HTTP-Basic-Benutzername mit leerem Secret; widersprechen sich Formular und Basic, `invalid_client`.
  - Keine ChatGPT-eigene Projektpflicht und keine Kundenprojekt-Sperre: Lino 4.12. 14:50 „Kunde A kann drinnen bleiben“. ChatGPT-Verbindungen folgen der normalen Freigabe (ADR 0037).
- Grund: Nach der Freigabe kam kein `/mcp`-Aufruf mit Token an (Grant 575C1152, `lastUsedAt` leer). Beide Änderungen beseitigen je einen Kandidaten dafür; Quellen und Gegenbelege stehen in STATUS 05.12. Live-Logs waren ohne Eingriff nicht lesbar. Der Origin-Schutz richtet sich gegen DNS-Rebinding aus dem Browser; die zugelassenen Origins gehören OpenAI, und `/mcp` verlangt weiter ein Bearer-Token.
- Rückweg: `clientOrigins` in einer Zeile; Basic-Zweig im Token-Endpunkt.

## Bildansicht mit einem gemeinsamen Zoom-Bauteil; Review-Dateien eindeutig (05.12.2026, Karten 992DDF0D und BE8064D1)

- Entscheidung:
  - Bilder öffnen in `FileViewer` in `ZoomPane.svelte`: Start „Breite“ (nie über 100 % vergrößert), feste Stufen Breite/100 %/200 % plus Plus/Minus (300 %, 400 %), Zwei-Finger-Zoom, Doppeltipp und Doppelklick (Breite ↔ 200 %), Strg+Rad, Tasten `+` `-` `0`. Nur das Bild zoomt: der Bereich scrollt selbst (`touch-action: pan-x pan-y`, `overscroll-behavior: contain`), die Seite bleibt bei Skalierung 1. Schließen mit Esc, Knopf oder Wischen nach unten vom oberen Rand.
  - Die Zoom-Rechnung steht in `lib/zoom.ts` (rein, mit vitest). `ZoomPane` bekommt die Breite bei 100 % (`naturalWidth`) und zeichnet seinen Inhalt in der angegebenen Breite: die PDF-Ansicht (Karte 98722EC1) nutzt dasselbe Bauteil, statt eine zweite Zoom-Logik zu bauen. Die PDF-Miniatur (98722EC1 Punkt 1) ist nicht Teil davon.
  - Review-Varianten, die ein PDF sind, zeigen eine Kachel mit Dateiname und Seitenzahl (`VariantFile.svelte`); ein Tipp öffnet das PDF im `FileViewer`. Kann eine Datei nicht inline gezeigt werden, gibt es immer einen Link „Datei öffnen“, nie nur „Vorschau nicht verfügbar“.
  - Gültig sind die Dateien am Review (`attachmentIDs`) und an seinen Varianten; die übrigen Kartenanhänge stehen eingeklappt unter „Ältere Anhänge (n)“ (vorher „Übrige Anhänge der Karte“; die Gruppe „Überholt (n)“ von Karte 6E62CE6E bleibt). Dateien mit gleicher Prüfsumme zeigt die PWA nur einmal.
  - Das Feld „überholt“ ist `superseded_at` aus Karte 6E62CE6E (keine zweite Spalte, kein zweites Werkzeug). Neu ist nur das automatische Setzen: `request_review`, das Dateien nennt (`attachmentIDs` oder Anhänge der Varianten), setzt diese gültig und markiert ältere fertige Anhänge mit Rolle `result` derselben Karte, die es nicht nennt, als überholt (`WorkflowService.supersedeOlderResults`). Andere Rollen, neuere Dateien und andere Karten bleiben unberührt; Rückgängig bleibt `mark_attachment_superseded`.
  - Der Eintrag „Anhänge in der App ansehen“ (4667F414) sagte „Übrige …“ für alle Einklapp-Zeilen: gilt jetzt für die Kartenanhänge als „Ältere Anhänge (n)“, der Chat bleibt bei „Übrige Dateien im Chat (n)“.
- Grund: Lino (5.12.): lange Screenshots waren am Handy nicht lesbar, Zoomen zoomte die ganze Seite; PDF-Varianten zeigten „Vorschau nicht verfügbar“ ohne Weg zur Datei, und alte Entwürfe standen gleichberechtigt neben der gültigen Fassung. Ein Zoom-Bauteil für Bild und PDF verhindert zwei Fassungen derselben Bedienung.
- Rückweg: `supersedeOlderResults` aus `requestReview` nehmen; die PWA-Teile sind einzelne Svelte-Dateien (`ZoomPane`, `VariantFile`).

### Nachtrag 06.12.2026 (Abnahme f-c7fc2b1a, Nachforderung)

- Entscheidung (dieselbe Lösung, keine zweite):
  - Blättern im `FileViewer` über `siblings` (die Bilder desselben Eintrags): Zurück-/Weiter-Knöpfe, Zähler „Bild n von m“, Pfeiltasten und Wischen zur Seite, solange das Bild bei „Breite“ steht. Das nächste Bild startet wieder bei „Breite“ (`{#key file.id}`).
  - Doppeltipp/Doppelklick wechselt Breite ↔ 100 % (nur wenn das Bild bei Breite schon 100 % erreicht, 200 %). Auf dem Desktop erscheint „100 %“ nur, wenn es sich von „Breite“ unterscheidet; die Stufe steht als Text nur, wenn keine Stufe gedrückt ist.
  - Teilen (`navigator.share`, mit Datei wo möglich) im Kopf, nur wo die Schnittstelle existiert. Das Zoom-Feld nimmt nach dem Laden den Fokus, damit Tasten sofort wirken.
  - Einstiege: Vorschaubilder im Überblick und das große Galeriebild öffnen den Viewer (kein neuer Tab).
- Grund: Abnahme „Needs changes“: Blättern, Teilen, 100 %-Doppeltipp, Desktop-Leiste und Fokus fehlten oder waren falsch.

### Nachtrag 06.12.2026 (Abnahme f-c7fc2b1a, Nachprüfung 1: Block)

- Entscheidung (dieselbe Lösung, keine zweite):
  - Kopf des Viewers am Handy: Dateiname, Teilen, Herunterladen und ✕ stehen in einer Zeile (Teilen/Herunterladen am Handy nur als Symbol mit Namen für Screenreader, ab `sm` mit Text); ✕ ist `shrink-0` und bleibt immer im Bild. Zurück/Zähler/Weiter stehen in einer eigenen Zeile darunter. Test: `image-viewer-zoom` „phone: … inside the 390 px screen“.
  - Chat (`TaskComments`) gibt dem `FileViewer` die Bilder der gerade sichtbaren Chat-Einträge als `siblings`; kein eigener Viewer-Pfad.
  - Wischen zum Schließen wird am Handy durch einen Griff (kleiner Balken) über dem Kopf angedeutet; ein Zug nach unten auf dem Griff schließt ebenfalls (sonst wäre der Hinweis gelogen). Am Desktop nicht sichtbar (`md:hidden`).
- Grund: Abnahme „Block“: bei mehreren Bildern rutschte ✕ am Handy aus dem Bild, im Chat fehlte das Blättern.
  - Teilen-Symbol: Kasten mit Pfeil nach oben (lucide `share`) statt drei verbundener Punkte, wie es iPhone-Nutzer vom Teilen-Blatt kennen (Abnahme f-9d506265, Befund 4).
  - Playwright-E2E läuft nicht in der PR-CI, sondern im eigenen Workflow `e2e.yml` nach „Docker publish“ auf `main` (braucht ein Backend-Image mit frischer Datenbank je Spec); neue Specs wie `image-viewer-zoom` werden dort automatisch aufgenommen. Kein zweiter Weg in die PR-CI (Befund 3).
- Grenze: Ein Video von einem echten iPhone mit echtem langem Screenshot kann diese Session nicht liefern (kein Gerät); belegt ist die Handy-Emulation (Chromium, Touch über CDP). Das echte Gerät bleibt bei Lino.

## 06.12.2026: Konto-Schalter „Automatische Starts erlauben“ steht unter Einstellungen › Agenten & Runner (Karte 4418B02D)

- Entscheidung: Der Schalter ist ein Block oben auf der bestehenden Seite (`AutoStartAccount.svelte`, vorhandene API und Texte), keine neue Seite. Hinweise auf Karten nennen diesen Ort und verlinken ihn.
- Grund: Beim Zusammenlegen zu „Agenten & Runner“ (BF97A6C6 B3, `RunnerPage` entfernt) ging der Block verloren; seither ließ sich der automatische Start in der PWA nicht mehr einschalten.

## „Neu vorschlagen“ plant vom Standard-Branch, gemergte PRs warten nicht mehr (06.12.2026, Karte 5CBCED96, Abnahme f-84961703 N1–N3)

- Entscheidung:
  - „Neu vorschlagen“ plant immer vom Standard-Branch (`reproposeRef`), nicht mehr vom Branch des alten Vorschlags. Das ersetzt die Zeile „vom selben Branch“ aus dem Status vom 05.12.
  - `DeployUploadService.pulledBlockers` nennt einen Pull Request nur, solange er bei GitHub offen ist. Gemergt oder geschlossen: kein `pullRequest` am Blocker, die Zeilen in `deploy_pulled_files` dieser Nummer werden gelöscht (wie schon in `openPullHolding`). Ist GitHub nicht erreichbar, bleibt die Angabe stehen.
  - Der Knopf in der Sperr-Box heißt „Zusammengeführt? Neu vorschlagen“ und steht bei jeder Sperre mit Server-Änderung, auch ohne offenen PR (nach dem Merge ist der Plan noch derselbe, der Knopf ist der Weg weiter). Keine zweite Lösung: derselbe `repropose`-Weg.
- Grund: „Als Pull Request holen“ öffnet den PR gegen den Standard-Branch. Vom alten Branch geplant, fehlte der Merge im neuen Vorschlag, die Sperre kam wieder (N1).

## Agent zieht eigene Anfragen zurück (06.12.2026, Karte 5E80AD8D)

- Entscheidung:
  - MCP `withdraw_action_request {id}`: nur Anfragen der eigenen Verbindung (fremde: `not_found`), nur `pending` (sonst `not_pending`), danach Zustand `withdrawn` (Textspalte, **keine Migration**, Rückwärtsweg: Wert bleibt harmlos). Erneutes Zurückziehen ist unschädlich; Bestätigen/Ablehnen danach ist `409 already_decided`. Verbindungs-Anmeldung wertet `withdrawn` wie abgelehnt. Kein REST-Pfad: die Person entscheidet über confirm/reject.
  - **Keine zweite Sammelanfrage:** Die Bündelung gibt es seit Karte E0BAE513 (Löschanfragen je Verbindung, Karte und Art, `DeletionBundles`); ein erster Entwurf mit eigener Sammelzeile wurde deshalb verworfen. Bündel und Zähler zeigen nur `pending`, zurückgezogene verschwinden also von selbst.
  - Keine Obergrenze offener Anfragen (im Auftrag optional): Das Bündel entschärft die Flut, ein hartes Limit würde Agenten Aufgaben verwehren.
- Offen: Kartenübergreifendes Bündeln wäre eine Erweiterung von `DeletionBundles`, nur auf Wunsch des Brains.
- Grund: Die Brain-Verbindung hatte 49 offene `delete_attachment`-Anfragen, die der Agent nicht zurücknehmen konnte.

## Flaky ProjectGroupTests: MariaDB-Sperrreihenfolge (06.12.2026, Karte 37502186)

- Entscheidung:
  - `BrainMandateService.grant` liest das Mandat per `FOR UPDATE` (`lockedMandate`) statt plain lesen + sperren: ein plain Read öffnet den Snapshot, und die Grant-Zeile (bei jedem Aufruf der Verbindung `lastUsedAt` geändert) schlug danach mit Fehler 1020 fehl.
  - `ConnectionService.record` sperrt erst die User-Zeile, dann die Grant-Zeile (wie Mandat/Zugriffsänderung); vorher Deadlock (Grant -> User-FK) gegen `PUT /v1/settings/brain-mandate`.
- Grund: Test blieb rot unter Last; Ursache im Produktcode, Test unverändert. Belege: 20/20 grün auf MariaDB 13.1 (Snapshot-Isolation an), vorher 1020 reproduziert.

## Telefon: Einstieg „Mit dem Brain sprechen“ (06.12.2026, Karte 18ADA170, Auftrag f-2fd85630)

- Entscheidung:
  - Eintritt in der PWA: fester Knopf in der Seitenleiste (Desktop), in der Kopfzeile (Handy, jede Ansicht) und an jeder offenen Rückfrage („nur diese Frage“). In der App: fester Knopf über dem Tab-Balken jeder Tab-Wurzel und an offenen Rückfragen.
  - Sichtbare Zustände statt Verstecken, Reihenfolge: nicht freigeschaltet, Server nicht eingerichtet, Monatsgrenze erreicht, bereit. „Mac offline“ blockiert nicht: Hinweis neben dem Knopf (Brain liest die Antworten später). Konzept 046BF783 Variante A.
  - Kopfzeile statt Tab: die Handy-Tab-Leiste hat vier feste Ziele; ein fünfter Tab würde Navigation und Gespräch vermischen.
  - `POST /v1/voice/conversations` nimmt optional `focus {kind,id}`; die Tagesordnung enthält dann genau diese Frage (404 wenn nicht sichtbar, übersprungen bei lokalen Kunde-A-Fragen). `GET /v1/me/voice-conversation` meldet zusätzlich `routeConfigured` und `brainReachable`.
  - Offene Karten (großer Dialog) setzen den Rest der Seite auf `inert`; Zustimmung, Erklärung und Gespräch werden deshalb spät eingehängt und per `portal.ts` an `body` gehängt (z-70).
- Grund: Lino 6.12.: „Erstmal ist die Funktion komplett versteckt, auch in der PWA.“ Eine technische Frage, kein Konzeptentscheid, deshalb nicht als Rückfrage gestellt.

## Telefon: Fehlerarten statt einer Sammelmeldung (06.12.2026, Karte AB95EE20)

- Entscheidung: Beim Gesprächsstart unterscheiden App und PWA „nicht erreichbar“ (kein Netz), „Server lehnt ab“ (mit Code), „Kanal kommt nicht durch“ und „Server erreicht OpenAI nicht“. Der Code wird als „Technik: Code 502“ gezeigt, nie Serverantworttext.
- Grund: Eine einzige Meldung machte die Ursache bei Linos Test unsichtbar. Der Live-Befund bleibt offen, bis eine Sitzung ihn zeigt.

## Telefon: kein Neuversuch ohne Anmeldung, Titel je Fehlerart, keine Fachwörter (06.12.2026, Karte EC801178, Abnahme f-080b9ae2)

- Entscheidung: Ein 401 beim Gesprächsstart heißt „Nicht mehr angemeldet“ und schickt zur Anmeldung. Ein Neuversuch wird nach jedem Fehler angeboten, außer ohne Recht, bei altem Server und ohne Anmeldung (PWA und App gleich). Die Fehlerseite hat je Fehlerart einen eigenen Titel; Fachwörter (WebSocket, Proxy, Vorschaltung) stehen nicht im Text, der Code bleibt als „Technik: Code …“.
- Grund: Die Funktion ist für alle Nutzer, nicht für Betreiber. Ein 401 ist keine Serverstörung, ein Neuversuch hilft dort nicht.

## Reiter „Chat“ im Projekt (06.12.2026, Karte 1E22D7E9, Baukarte 10a PWA, ADR 0050)

- Entscheidung:
  - Der Reiter „Chat“ ist der eine Ort für Projekt-Chat und Kartengespräche. Kopfknopf „Kommentare“ und Kommentar-Dialog entfallen; `/project/<id>/comments` leitet auf `/chat` um.
  - Projekt-Chat schreiben ab „Bearbeiten“ (Linos Antwort 4.12.), Kartengespräche ab „Kommentieren“, Rückfragen sieht jede Rolle. Der Server erzwingt es (`ProjectCommentService.create`).
  - Gelesen-Stand je Konto und Gespräch (`chat_reads`), Basis `chat_baseline`: beim Ausrollen ist nichts „neu“.
  - Verweise im Text als `#[Titel](task:<id>)` und `@[Name](user:<id>)`; `@` löst die Mitteilung aus (Kategorie `mentions`, Standard an). Antworten in eigenen Kartengesprächen: Kategorie `comments` jetzt Standard an. Projekt-Chat je Projekt zuschaltbar (`chat_prefs`).
  - Vertrag `contracts/chat.yaml`; MCP `list_chat_threads`.
- Grund: Linos sieben Antworten vom 4.12. (Konzept §10.0). Eine Rechteprüfung auf dem Server, keine zweite in der PWA.
- Offen: „Rolle ‚Bearbeiten‘/‚Kommentieren‘ anfragen“ fehlt; es gibt noch keinen Anfrageweg für Rollen im Server (nur der Hinweistext steht da).

## Sicherheitsalarme: Kennzeichen an der Frage, zeitkritisch nur für eigene Verbindungen (26.12.2026, Karte 6B3F41C9)

- Entscheidung: Ein Alarm ist eine normale Rückfrage mit `alarm: true` (kein zweiter Meldungsweg). Sie steht rot als „Sicherheitsalarm“ in PWA und App, die Mitteilung trägt das Wort im Titel.
- Zustellung zeitkritisch wie bei ShowerNow (`interruption-level: time-sensitive`, normaler Ton, Entitlement in der App), keine kritischen Meldungen. Grund: Lino, 25.12.: „Es reicht wenn die Mitteilungen wie bei Showers, kritisch gemacht werden. Es muss kein Alarm sein“. Damit entfallen Apple-Antrag, eigener Schalter und Build-Schalter (ersetzt die Fassung vom 25.12.).
- Zeitkritisch nur, wenn die fragende Verbindung dem Empfänger gehört. Grund: Sonst könnte der Agent eines anderen Projektmitglieds den Fokus durchbrechen (selbe Grenze wie bei Anrufen). Die normalen Mitteilungs-Einstellungen gelten weiter.
- Offen: Die Überwachung (`intrusion_watch.py`) setzt `alarm: true` erst nach dem Server-Update (Karte `39CAE039`).

## Rollenanfragen: Push an die Verwaltung (07.12.2026, Karte F62DE324, Frage F7C6CC0F)

- Entscheidung:
  - Wer das Projekt verwaltet, bekommt eine Push-Mitteilung (nie die anfragende Person). Das ersetzt „keine Push-Mitteilung“ in den Chat-10a-Einträgen unten. Die Zeile „Jetzt“ bleibt (Frage 013114EF).
  - Schalter ist die vorhandene Kategorie „Bestätigungen“.
  - „Inhalte anzeigen“ gilt (07.12.2026, Frage B547FA58): aus = nur „Eine Rollenanfrage wartet auf dich“, an = Person, Projekt und Rolle. Grund: Linos Antwort; Sperrbildschirm und Apples Server sehen ohne Zustimmung keine Namen (ADR 0021).
  - Tipp öffnet in der heutigen App das Projekt (dort „Freigaben“); „Für dich“ der App kennt die Rollenkarte noch nicht (ADR 0021 Nachtrag).
- Grund: Linos Antwort 7.12.; kein neuer Schalter und kein neuer Rechteweg.

## Chat 10a Nachbesserung 2. Runde (07.12.2026, Abnahme f-da2e60b0, N1–N7)

- Rollenanfragen erscheinen der Verwaltung (Rolle „manage“) als Karte in „Für dich › Braucht dich“ mit „Rolle vergeben“ (bestehender Grant-Weg) und „Ablehnen“; weiter keine Push-Mitteilung (offen, wie bei Zugriffsanfragen); die Zahl am Eintrag „Für dich“ und „n warten auf dich“ zählen sie mit (`summary.pendingRoleRequests`, Nachbesserung 3).
- Projektzeile: „n neu“ bleibt ausgeschrieben; wird es eng, werden die zwei Marken zu einer Summe, danach weicht der Eigentümername, dann die Aufgabenzahl. Der Projektname wird nie gekürzt (E2E-Zusicherung in der Bildserie).
- Die Personenzahl im Kopf des Projekt-Chats kommt vom Server (`readerCount`), weil das Verzeichnis nur Personen mit Bearbeiten-Recht liefert.

## Chat 10a Nachbesserung (07.12.2026, Karte 1E22D7E9, Abnahme f-5270e5cd, ADR 0050 Nachtrag)

- Entscheidung:
  - **Rollenanfrage** ohne neuen Freigabeweg: `POST /v1/projects/{id}/chat/role-request` legt eine offene Anfrage je Person und Projekt an (`chat_role_requests`) und schreibt `role.requested` ins Projektprotokoll. Wer das Projekt verwaltet, erteilt die Rolle im bestehenden Freigabedialog; die Anfrage zählt dann als beantwortet (kein eigener Zustand „angenommen/abgelehnt“). Es gibt keine zweite Rechteprüfung.
  - **Mitteilungsschalter** `notifyMentions` und `notifyReplies` je Konto und Projekt (Standard an) in `chat_prefs`, neben `notifyProjectChat`. Die Push-Kategorien `mentions`/`comments` bleiben die globale Obergrenze; der Projektschalter schaltet nur ab.
  - **„Deine Entscheidung“** nur, wenn die Rückfrage an die Person selbst gerichtet ist (`assigneeID == ich`); ohne Zuweisung „eine Entscheidung“. Der Fragesteller trägt „(Agent)“ nur, wenn er kein `Person` ist.
  - **Ereigniszeilen** im Projekt-Chat kommen aus dem vorhandenen Projektprotokoll (`GET /v1/activity`), nur Review angefragt, Rückfrage gestellt und Karte erledigt (nur wenn die Karte jetzt erledigt ist); kein neuer Server-Speicher. **„Karte ohne Zugriff“** zeigt ein #-Verweis, dessen Karte `GET /v1/tasks/{id}` mit 403/404 beantwortet.
  - „Für dich“ zeigt eine Summe (die Achtecke-Markierung sagt nur, dass etwas blockiert).
- Grund: Befunde B1 bis B10 der Abnahme f-5270e5cd; keine zweite Lösung neben den vorhandenen Wegen (Protokoll, Freigabedialog, Push-Kategorien).
- Offen: eine Push-Mitteilung an Verwalter bei einer Rollenanfrage gibt es nicht (nur das Projektprotokoll); wenn Lino das will, ist es ein eigener Schritt.

## Chat 10b: Assistent in der Seitenleiste über den Runner (07.12.2026, Karte 18182C9A, ADR 0051)

- Entscheidung:
  - Eigener Warteschlangenweg `assistant_jobs` nach dem Vorbild der Sprachaufträge (Lease, Generation); kein Rückfall auf die Claude-API. ADR 0049 bleibt ein anderer Weg (Kommentar-Antworten des Servers).
  - Der Server baut den ganzen Prompt aus dem, was die Person sehen darf; der Runner startet `claude` ohne Werkzeuge und ohne Projektordner. Damit gibt es keine zweite Rechteprüfung.
  - Zugang: nur die Konten der Liste (Verwaltung), auch ein Administrator nur mit Eintrag; die Migration trägt den ältesten Administrator ein. Verwaltungspfad `/v1/admin/assistant-access`, weil `/v1/admin/assistant` schon der API-Assistent ist.
  - Runner-Fähigkeit `assistent` im selben Heartbeat wie `sprache`; der Sprach-Worker hängt sie an seine Meldung an (der Server behält nur die letzte).
  - Unter dem Eingabefeld steht immer „Läuft über den Runner · ohne Begrenzung“ (Konzept §10.7); „Runner nicht erreichbar“ steht im Zustandskasten.
- Grund: Linos Entscheidungen vom 3./4.12. (nur Runner, kein API-Rückfall, nur Lino und ein Teammitglied, keine Kundenprojekt-Unterscheidung).

## 07.12.2026: Ein freigegebener Runner beantwortet auch Fragen eines Teammitglieds (Karte 18182C9A, B1)

- Entscheidung: Ein Administrator der Assistentenliste gibt seinen Runner frei (Verwaltung › Assistent); dann beantwortet er alle Konten der Liste, jeweils nur mit deren Rechten, ohne Sitzungsdateien, Hooks oder Inhalts-Logs auf dem Rechner (`claude --safe-mode --no-session-persistence`). Kein eigener Runner für das Teammitglied.
- Grund: Konzept §10.6 und Entscheidung des Brain; ohne Freigabe bleibt es beim bisherigen „Runner beantwortet nur sein Konto“.

## 07.12.2026: Mitteilungen des Assistenten laufen über APNs, Anfragen stehen in „Für dich“ (Karte 18182C9A, B5)

- Entscheidung: Kategorie `assistant` im vorhandenen Push-Versand (Anfrage an Administratoren, Ergebnis an die Person, Antwort nach mehr als 20 s); die App verspricht eine Mitteilung nur, wenn `notify` wahr ist. Kein eigener Web-Push.
- Grund: §10.7/§10.10; es gibt nur diesen Mitteilungsweg.

## Chat 10a Nachbesserung 4 (07.12.2026, Karte 1E22D7E9, Abnahme f-da2e60b0 Runde 3)

- Entscheidung: Die Zeile „Jetzt · n warten auf dich“ auf „Für dich“ zählt offene Rollenanfragen (`summary.pendingRoleRequests`) mit, damit Marke und Zeile dieselbe Zahl zeigen. Kein zweiter Zähler; Bestätigungen, Zugriffsanfragen und Pläne bleiben wie bisher nur an der Marke.
- Entscheidung: `pendingRoleRequests` gehört im Vertrag `command-center.yaml` 1.17.0 zur Antwort von `getCommandCenter`, der Tagesbericht liefert es nicht.
- Grund: Befunde R4 und R5 der Abnahme f-da2e60b0 (Runde 3).
  - Nachtrag: Ohne gebauten Push-Weg versprechen die Texte keine Mitteilung (abweichend von §10.12). Mitteilungen und die Bestätigungsanfrage in „Für dich“ sind ein eigener Schritt.

## Telefon-Einstieg: am Mac reicht vorerst der Hinweis (07.12.2026, Karte 18ADA170, Auftrag f-9d040173)

- Entscheidung (Brain, Befund N2): In der Mac-App genügt der sichtbare Eintrag mit dem Hinweis „Am Mac noch nicht möglich“. Das Gespräch am Mac (und der Knopf an Mac-Rückfragen) ist die Folgekarte 1F4B74F6.
- Grund: Der Einstieg soll jetzt auf main auffindbar sein; das Mac-Gespräch ist eigene Arbeit.

## 25.12.2026: „Jetzt“ – Plätze im Raster, freie Zahl nach oben (Karte 811C8548, f-2eae9940)

- Entscheidung (Linos Ja zum Review 945B318B): Erklärsätze weg, Frei-Zeile als Unterzeile von „Jetzt“, ein Raster für die gezählten Plätze, Kontingent-Kasten dahinter.
- Wie die Skizze der Karte: „Plätze“ und die Titel „Claude-Plätze“/„Codex-Platz“ stehen nur noch für Vorlesehilfen da. Gilt auch für geteilte Plätze, damit es eine Darstellung bleibt.
- Grund: Am Handy stand der erste Platz erst im unteren Drittel.

## 26.12.2026: „Jetzt“ – die Frei-Zeile zählt ohne den Sofort-Platz (Karte 811C8548, f-9f02b51c)

- Entscheidung (Brain, Befund 4 der Abnahme f-2eae9940): Die Frei-Zeile zählt nur die gezählten Plätze (Claude und Codex, dazu die nur als Zahl gemeldeten). Der Sofort-Platz zählt nicht mit, auch nicht als „Karte gewählt“; sein Stand steht auf seiner Kachel. Ersetzt „zählt alle Kacheln“ (Abnahme R2, H1).
- Grund: Linos angenommene Karte sagt „1 von 4“ bei vier gezählten Plätzen.
- Am Handy stehen „Live“ und „Stand“ rechts neben „Jetzt“, damit nichts zwischen Überschrift und Frei-Zeile steht.
- Nachtrag (Abnahme f-9f02b51c, Befund 1): „Übersicht“ („Plätze belegt“) und „Pipeline“ („von n Plätzen belegt“) zählen genauso ohne den Sofort-Platz (`countedSeats`). Grund: eine Gesamtzahl auf allen Seiten.

## 07.12.2026: Dot bekommt ein eigenes Sprachprofil unter `/mcp/dot` (Karte 29C9D538)

- Entscheidung:
  - Eigene Adresse `/mcp/dot` als eigene OAuth-Ressource (RFC 8707). Ein Dot-Token erreicht die vollen Werkzeuge nicht, ein normales Token das Profil nicht. Kein Schema-Umbau: die Ressource steht schon an der Verbindung.
  - Sechs deutsche Werkzeuge (`was_ist_offen`, `karte_stand`, `frage_beantworten`, `review_entscheiden`, `karte_anlegen`, `ja_speichern`); Rechte immer nur `tasks:read`/`tasks:write`, Projekte aus der Freigabeseite, Rolle der Person (ADR 0037). Keine eigene Rechtelogik.
  - Speichern in zwei Schritten: Vorschlag (`OAuthSecret` Art `dot_proposal`, 10 Minuten, einmal, an die Verbindung gebunden), dann `ja_speichern` mit den Worten der Person; nur ein klares Ja zählt. Der Server kann nicht beweisen, dass die Person gesprochen hat: Die zweite Sicherung ist die Rückfrage von ChatGPT vor schreibenden Werkzeugen.
  - Antworten und Review-Entscheidungen gelten als Entscheidung der Person (wie Telefon), `answeredVia` = `dot`, Kommentar „Per Dot …“; Karten mit „Per Dot angelegt.“. Darum zählt das Profil beim Webhook nicht als Agentenarbeit. Speichern und Vorschlag-Sätze sind mit dem Telefon gemeinsam (`AgendaService.choice`/`save`).
  - Per Sprache gesperrt: Löschen, Deployen, Freigaben, Agentenläufe (kein Werkzeug); Fragen und Optionen, die so etwas verlangen (`BrainResponder.isCritical`); Fragen und Reviews laufender Agentenaufträge.
  - Kundenprojekte: wie am 05.12. für ChatGPT keine eigene Sperre, es gilt die Freigabe der Verbindung. Die Telefon-Regel „Kunde A nicht über OpenAI“ ist hier nicht übernommen.
  - Jeder Werkzeugaufruf steht in `dot_calls`; die Person liest ihn unter `GET /oauth/grants/{id}/calls`. Aufbewahrung 90 Tage (vorhandene Aufräumroutine).
- Grund: Lino (6.12.): „eine MCP Schnittstelle mit der ich Dot von OpenAI richtig anbinden kann“. 174 Werkzeuge sind für Sprache zu viele (ANBINDUNG L8/L9).

## Telefon: gleiche zwei Knöpfe auf jeder Fehlerseite (07.12.2026, Karte EC801178, Abnahme f-1d429d18)

- Entscheidung: PWA und App zeigen nach einem Fehler „Erneut versuchen“ (wo es helfen kann) und „Nachricht schreiben“. „Fertig“ steht nach einem normal beendeten Gespräch und bei „Nicht mehr angemeldet“ (abgemeldet lässt sich nichts schreiben). Der Code heißt „Für den Betreiber: Code …“. Ersetzt die Beschriftungen aus dem Eintrag vom 6.12.
- Grund: Gleiche Störung, gleiches Verhalten; der Fehlertext bietet das Schreiben an, also gibt es dafür einen Knopf.

## 07.12.2026: Handy-Kopfzeile mit „Assistent“ und „Mit dem Brain sprechen“ (Karten 18182C9A, 18ADA170)

- Entscheidung: Beide Einstiege bleiben in der Kopfzeile. Am Handy steht „Mit dem Brain sprechen“ zweizeilig; „Assistent“ behält immer das Wort; in Projektansichten (Projektleiste) und unter 375 px entfällt sein Symbol (das Funkensymbol allein ist unten der Tab „Für dich“). Der Telefonknopf bleibt wie bisher in Projektansichten ein Symbol.
- Grund: Einzeilig sind beide Wörter bei 390 px breiter als die Zeile (Browsertests rot nach dem Merge von PR #113). Der Telefonknopf soll sichtbar bleiben (Lino 6.12.), der Assistent-Knopf ist Konzept §10.4.
- Nachweis: `web/e2e/assistant.spec.ts` prüft 390, 360 und 320 px auf Start und Projekt.

## 07.12.2026: Assistenten-Mitteilungen, Apple-Teil ist eine eigene Karte (Brain, Entscheidung 7B4DCABF; Konzept §10.10)

- Entscheidung (Brain, Befund B1/K18 der Abnahme f-958c4608): Der Apple-Teil ist Karte F23E453D (10b App) und nicht Teil der PWA-Karte 18182C9A. Wortlaut: Entscheidung 7B4DCABF an Karte 18182C9A.
- Auswirkung auf `design/ux-konzept/konzept.md` §10.10 („der Tipp öffnet genau dieses Gespräch“): Mit PR #122 noch nicht erfüllt. Die Mitteilungen gehen als APNs an die Apple-App, die weder Assistent noch Anfrage kennt; ein Tipp öffnet sie nur allgemein. Antwort und Anfrage stehen in der PWA (Seitenleiste „Assistent“, „Für dich“). Der Fall „App im Hintergrund“ und Web-Push für diese Mitteilungen sind ebenfalls nicht gebaut.

## 07.12.2026: Version des Agentenhandbuchs ist eine Konstante mit genau einem Abgleichtest (Karte 507937F2)

- Entscheidung: Die Version steht im Produktcode als `AgentManual.version`. Tests lesen sie von dort; nur `AgentManualTests.testEmbeddedManualIsCurrent` vergleicht sie mit der Kopfzeile von `docs/agent-manual.md` und der eingebetteten Fassung. Bei einer neuen Version: Kopfzeile ändern, `scripts/embed-agent-manual.sh`, Konstante ändern. Keine Versionsnummer in andere Tests schreiben.
- Grund: Die Abschrift stand 7-mal in 5 Testdateien und machte CI rot (`7c7e8298`). Das Auslesen der Kopfzeile zur Laufzeit entfällt (Bericht `docs/pflege/2026-12-04.md`, Vorschlag 3).

## 07.12.2026: E2E nach PR #122 (Karte 18182C9A, f-4b881c5b)

- Kopfzeile am Handy bleibt auch bei 320 px und 200 % Schrift einzeilig (kein Umbruch): Rahmen, Abstände und Avatar enden bei ihrer normalen Pixelgröße, nur das Wort „Assistent“ wächst mit. Grund: Eine mitlaufende dreizeilige Kopfzeile nahm gut 40 % der Höhe (Abnahme f-4b881c5b).
- Vollbild-Assistent am Handy: Die Seite dahinter ist nicht scrollbar und reserviert keinen Scrollbalken. Grund: `scrollbar-gutter: stable` ließ in Browsern mit klassischem Scrollbalken 15 px Seite neben der Spalte stehen.
- Verwaltung: eine gemeinsame Kontoliste (`web/src/lib/adminUsers.svelte.ts`) für „Konten“ und „Assistent“, immer über `loadAdminUsers` sortiert geladen. Grund: Die Assistent-Auswahl zeigte gesperrte und anonymisierte Konten noch mit altem Namen.

## 08.12.2026: Telefon, nach dem Verbinden zuhören (Karte 691C652C, Abnahme f-728de967)

- Der Server fordert beim Öffnen keine gesprochene Antwort mehr an; stattdessen ein kurzer Ton aus dem Server (beide Clients spielen ihn wie jede Audio-Meldung). Grund: Konzept Z1 → Z2 und Linos „arbeitet nur die Fragen ab“.
- Damit die offenen Fragen ohne Sprechen erreichbar bleiben: Knopf „Offene Fragen durchgehen“ (nutzt das vorhandene `control next`).
- Antwort und Fragekarte stehen nie gleichzeitig da (Platz am Handy, widersprüchliche Stände).

## 07.12.2026: Telefon, freies Gespräch (Karte 691C652C)

- Entscheidung:
  - Im Gespräch kommen zum Abarbeiten zwei Werkzeuge dazu: `look_up` (Lage, Karte, Projekt) und `hand_to_brain` (Auftrag als „Per Telefon: …“ in #brain). Die Stimme legt selbst nichts an. Sie legt nicht mehr von selbst auf, wenn nichts offen ist.
  - Keine zweite Lösung: Lage aus `BrainResponder.statusText` (T1), Kartenstand aus `CardLookup` (gemeinsam mit Dot), Quittung wie bei Sprachaufträgen.
  - Lokal-only-Projekte (Kunde A) gibt es für freie Fragen nicht, wie bei der Tagesordnung (fail closed). Die ältere Antwort E34C6945 („läuft normal weiter“) bleibt für diesen Ausbau durch den Eintrag vom 04.12. ersetzt.
  - Neue Einwilligung einmal je Gerät, weil jetzt auch erfragte Kartenstände an OpenAI gehen.
- Grund: Lino (7.12.): „arbeitet aber nur die Fragen ab“; Konzept 046BF783 sieht Lagefragen und Aufträge vor. Ist/Soll: `docs/telefon-t2/FREIES-GESPRAECH.md`.

## Telefon-Einstieg in der App: kurzer Knopf im Brain-Kopf (08.12.2026, Karte 18ADA170, Auftrag f-f987e4b3)

- Entscheidung: In der iPhone-App steht „Mit dem Brain sprechen“ über der Tab-Leiste und an Rückfragen; im Kopf des Brain-Verlaufs bleibt kurz „Gespräch“ (Vorlese-Text lang). Der fertige App-Einstieg ist jetzt auf dem App-main (Todo-Apple PR #64).
- Grund: Der lange Titel verdrängte in der Titelzeile „Brain“ und den Knopf „Anrufe“ (8 UI-Tests rot).

## 08.12.2026: PWA fragt vor „Gespräch löschen“ in der Gesprächszeile (Karte 9D693C74, f-eed136c9)

- Entscheidung: „Löschen“ öffnet die Rückfrage in der Zeile, kein Dialog; Wortlaut wie App Build 52 („Gespräch löschen?“, „„Titel“ wird endgültig gelöscht.“, „Abbrechen“ / „Gespräch löschen“). Fokus auf „Abbrechen“, Escape bricht nur die Rückfrage ab.
- Grund: Löschen ist endgültig; App und PWA verhalten sich gleich.

## 08.12.2026: Chat 10c, Auftrag ans Brain läuft über den Kartenkommentar (Karte 94781A2B, ADR 0052)

- Entscheidung: Das Modell schlägt nur vor (Block in der Antwort), gesendet wird mit dem Tipp der Person über `CommentService`. Ein Auftrag ans Brain ist ihr Kommentar `Auftrag ans Brain: …` an der Karte plus Eintrag in #brain; er braucht eine Karte. Keine Freigabe vor dem Start. Zurückziehen löscht einen Kommentar, bei einem Auftrag folgt eine zweite Zeile.
- Grund: Webhook und Chat-Wächter melden Personen-Kommentare schon ans Brain; #brain allein liest niemand verlässlich. Keine zweite Warteschlange, keine zweite Rechteprüfung.

## „Denksekunde“: ein gemeinsamer Zwischenstand für alle Unterseiten (06./08.12.2026, Karte 0923C344)

- Entscheidung:
  - Ein Speicher für die letzte Antwort je Unterseite (`web/src/lib/viewCache.ts`): Für dich, Aufgaben-Segmente, Überblick (Board, Fragen, Reviews, Updates), Jetzt, Projekt, Karte, Aktivität, Plätze, Kosten, Brain. Eine gesehene Seite steht sofort da, die frische Antwort ersetzt sie. Er ersetzt `planningCache.ts` und den eigenen Speicher des Überblicks (der beim Abmelden nie geleert wurde).
  - Ein Stand wird nur gezeigt, solange seit seiner Anfrage keine eigene Änderung gesendet wurde (`api.writeStamp`) und er höchstens 10 Minuten alt ist. Sonst lädt die Seite wie beim ersten Besuch.
  - Nur im Arbeitsspeicher; beim Abmelden und Kontowechsel geleert (`workspace.reset`).
  - Abbruch oder Fehler: der Stand bleibt mit Hinweis stehen. Karte oder Projekt 403/404: der Stand wird verworfen, nicht weiter gezeigt.
- Grund: Jede Seite startete bei jedem Besuch leer und wartete einen vollen Round-Trip (der Platzhalter ist 150 ms unsichtbar = leere Seite). Das Verfallen nach eigener Änderung verhindert, dass Erledigtes kurz wieder auftaucht (Karte 82DC34E0), ohne Sonderfälle je Ansicht.
- Bewusst offen: erster Besuch (ein Round-Trip; „Für dich“ zwei, weil Zuständigkeiten vor den Karten da sein müssen), erster Besuch nach eigener Änderung oder nach 10 Minuten, Neuladen der App. Änderungen anderer erscheinen erst mit der frischen Antwort.
- Messung/Test: `web/e2e/nav-denksekunde.spec.ts`, `web/tests/viewCache.test.ts`.
- Nachtrag 12.12.2026 (f-09664d87): Der erste Besuch von „Für dich“ wird beim Zeigen/Berühren des Navigationspunkts vorgeladen (`web/src/lib/areaPrime.ts`, über das vorhandene `api.prime`, 4 s Lebensdauer; keine zweite Vorlade-Lösung). Es lädt auch Fragen und Reviews mit denselben Parametern, weil die Ansicht sie erst nach der ersten Antwort holt (zweiter Round-Trip). Aufgaben und Projekte brauchen nichts (Daten schon im Arbeitsbereich). Grund: erster Besuch war die größte verbliebene Wartezeit.

## 08.12.2026: Beleg-PDF aus der Bildtabelle über `scripts/belege-pdf.py` (Karte 691C652C, f-f361a01b)

- Entscheidung: PDFs mit Bildbelegen baut `scripts/belege-pdf.py` aus der Inventar-Tabelle. Es bricht Unterschriften um und prüft danach, dass jede vollständig auf ihrer Seite steht. Sätze des Realtime-Nachbaus in E2E-Bildern müssen zu dem passen, was die Ansicht anbietet, und „du“ verwenden (`web/e2e/phone-call.spec.ts` prüft das).
- Grund: Das vorherige Wegwerfskript schrieb jede Unterschrift in eine Zeile (28 von 44 abgeschnitten); ein Nachbau-Satz widersprach dem Knopf „Zurück zur Frage“ (Abnahme f-728de967, B3/B4).

## Sammel-Entscheiden: je Eintrag melden, Datenbank-Konflikte wiederholen (08.12.2026, Karte DCF70AB8)

- Entscheidung: `POST /v1/action-requests/decide` antwortet auch bei einem Datenbankfehler mit 200 und meldet den Eintrag als `server_error` (bleibt offen). Bestätigen und Ablehnen wiederholen die ganze Transaktion bis zu viermal, wenn MariaDB sie wegen eines Konflikts abbricht („Record has changed since last read“, „Deadlock found“).
- Grund: Ein Datenbankfehler bei einem Antrag darf nicht den ganzen Stapel zu 500 machen. Anlass ist Linos HTTP 500 vom 8.12.; **dessen Ursache ist nicht belegt**. Das Wiederholen behebt einen davon getrennten, lokal belegten Fehler (Antrag dauerhaft „failed“, HTTP 200). Wiederholen statt weiterer Sperr-Reihenfolgen, weil es jede Tabelle und jede Löschart abdeckt.
- Nach Server- oder Netzfehler fragt die PWA den Stand der Anträge ab, bevor sie etwas behauptet; der offene Rest bleibt dasselbe Bündel mit Begründung. Serverfehler tragen im Log die feste Marke `action_requests.decide`.

## 08.12.2026: todo-apple ohne App-CI, lokale Läufe genügen als Beleg (Karte 94781A2B, Brain, f-1367305d)

- Entscheidung: Für todo-apple reichen lokale Testläufe, mit Befehl und Ergebnis als PR-Kommentar. Keine macOS-Runner anlegen.
- Grund: Entscheidung des Brains; die Läufe sind am PR nachvollziehbar.

## 08.12.2026: „Benötigt auf dem Server“ nur für unverzichtbare Dateien, die ein Upload bringen kann (Karte 3B419B1C, f-b1e77d89)

- Entscheidung:
  - Keine Voraussetzung: include/require in `if (is_file|file_exists|is_readable(<gleicher Pfad>) [&& …])`, `@include`, Ausschlüsse des Ziels (auch Vorgaben, außerhalb der Einschlüsse) und `*.local.php`. Gilt für den Abgleich und für den Lauf (`DeployPHPDependencies`, `DeployRules.keepsOut`).
  - Kein grauer Hinweis „optional“: nichts anzeigen, weil es nichts zu tun gibt.
  - Folge: Ein unbedingtes `require` einer ausgeschlossenen, von Hand gepflegten Datei meldet Todolino nicht mehr; dafür bleibt die Prüfadresse. In Kunde A gibt es heute keinen solchen Fall.
  - `DeployRealProjectTests` prüft den Abgleich gegen den echten Kunde-A-Checkout (nur lesend, sonst übersprungen).
- Grund: Linos „Was ist das?“: Ein Test-Stub, den der Deploy ausschließt, sperrte den Upload von `dialog.php`.

## Assistent: gekoppelter, aber ungeeigneter Runner (08.12.2026, Karte ECBA4F15)

- Entscheidung:
  - PWA und Apple-App leiten den Grund aus der vorhandenen Geräteliste `GET /v1/agents/devices` ab (`runnerGap`), nur wenn `/v1/assistant/status` `paired: false` meldet. Kein neues Serverfeld.
  - Es gibt zwei Gründe: Das Gerät meldet `assistent` nicht (Runner auf dem Mac aktualisieren, `todo-runner doctor`), oder die Fähigkeit ist für das Gerät abgeschaltet (Runner neu koppeln; einen Schalter gibt es in den Oberflächen nicht).
  - Den installierten Mac-Runner ersetzt `scripts/install-runner.sh` (Apple-Repository): fest signiert, damit die Schlüsselbund-Freigabe Neubauten übersteht.
- Grund: Die Daten sind schon da, die Meldung wirkt ohne Server-Deploy. Linos Runner war veraltet, und „Noch kein Runner für dein Konto“ sagte das nicht. Ein ad-hoc signierter Neubau fragt jedes Mal neu am Mac nach dem Schlüsselbund.

## Deploy-Vorlage: Geheimnisse eingeben statt Datei (10.12.2026, Karte 7F49288E)

- Entscheidung:
  - Geheimnisse werden im Skript eingegeben (verdeckt oder per stdin); das Skript legt das Swarm-Secret selbst an. Zufallswerte (Bootstrap-Token, Konfigurationsschlüssel) erzeugt `setup.sh` ohne Frage.
  - Ändern rotiert: neues Secret mit versioniertem Namen (`_v2`, `_v3`), alter Name in `<env>.retire`, `update.sh` entfernt ihn erst nach erfolgreichem Rollout. Alte Namen aus dem Bestand bleiben lesbar.
  - Mehrzeilige Schlüssel (`.pem`, `.p8`) werden eingefügt oder per stdin gegeben, nie als Pfad (Nachbesserung 11.12., siehe unten).
  - Halb fertige Einrichtung meldet `Einrichtung unvollständig (X fehlt): zuerst deploy/swarm/setup.sh ausführen …` statt Bash-Fehlern.
  - Secret-Namen werden nicht mehr abgefragt (ableitbar aus dem Stack-Namen).
- Grund: Lino 9.12.: „Es geht mir um alle Secrets, auch Datenbank“; Vorlage für alle Projekte mit Deploy-Branch. Siehe `docs/DEPLOY-SECRETS.md`. Kein Widerspruch zu ADR 0013/0025 (Oberflächen-Einstellungen bleiben unverändert).
- Nicht Teil der Vorlage: die Datenbank-Passwortänderung in der MariaDB selbst (Meldung weist darauf hin).

## Deploy-Vorlage nachgebessert: kein Pfad mehr, ein Weg (11.12.2026, Karte 7F49288E, Abnahme f-abb8aa1e)

- Entscheidung:
  - `setup.sh` fragt die `.p8` nicht mehr als Pfad, sondern nimmt den eingefügten Text (verdeckt, Strg-D). Antwortdatei: `APNS_KEY` oder `APNS_KEY_FILE`. `APNS_KEY_SOURCE` entfällt.
  - `settings.sh --secret-file`, `secret_from_file` und der Menüpunkt „GitHubSchluessel“ sind gelöscht. Es gibt einen Weg: Menü „Geheimnis“ oder `--secret KEY` (stdin, auch `< datei`).
  - „Geheimnis“ ist der erste Eintrag des Menüs.
  - `scripts/swarm-deploy.sh` erklärt eine gescheiterte Migration auf Deutsch (Ursache, letzte Zeilen, nächster Schritt).
  - Die Übernahmeliste in `docs/DEPLOY-SECRETS.md` stammt aus dem Diff und nennt `scripts/swarm-deploy.sh`.
- Grund: Abnahme f-abb8aa1e (Needs changes): Pfad-Abfragen widersprachen Linos „kein Pfad“ und waren ein zweiter Weg neben „Geheimnis“ (K2); ohne `swarm-deploy.sh` in der Liste scheitert jede Rotation an der Migration.

## Assistenz-Chat: Markdown, Kartennamen, Verlauf (11.12.2026, Karte E3B9995F)

- Entscheidung:
  - Eine Markdown-Darstellung für die ganze PWA (`miniMarkdown.ts`, `card/Markdown.svelte`), erweitert statt Bibliothek; nie HTML, Links nur http, https und mailto.
  - Der Server ersetzt Kurz-IDs je Zeile durch genau einen Titel; das Modell soll den Titel nicht selbst schreiben.
  - Der Verlauf der letzten 7 Tage kommt aus `activity_events`, beschränkt auf dieselben Projekte bzw. die Karte wie der übrige Kontext (höchstens 60 Einträge). Keine eigene Rechteprüfung.
- Grund: Linos „Die Nachrichten müssten noch Markdown Support bekommen“ (9.12.) und die Befunde 2 bis 4 der Karte F5347950; ADR 0051 (der Server baut den Prompt nur aus dem, was die Person sehen darf).

## Vollmacht nimmt neue Projekte automatisch auf (11.12.2026, Karte 23CF1A21, f-dfa0a4ec)

- Entscheidung:
  - Schalter „Neue Projekte automatisch aufnehmen“ je Vollmacht (Spalte `auto_include`), nur durch die Person in der PWA (REST mit Sitzung), nie per MCP; Standard aus, bestehende Vollmachten bleiben aus, die PWA setzt das Häkchen bei neuen Vollmachten vor.
  - Aufnahme beim Anlegen in `PlanningOperations.createProject` (ein Weg für REST, MCP, Sync), nur wenn alle übergeordneten Projekte von der Vollmacht abgedeckt sind (Ausschlüsse und nicht aufgenommene Projekte halten alles darunter draußen); Protokollzeile mit Grund `mandate.project_auto_added`.
  - Der Grant der Verbindung bekommt neue Projekte weiterhin nicht von selbst (ADR 0037 Punkt 4 bleibt).
- Grund: Lino 8.12. „Ich will mich nicht immer neu anmelden“; ADR 0032 Nachtrag 11.12. mit Sicherheitsprüfung. Kein zweiter Weg: dieselbe Vollmacht-Liste und dasselbe Protokoll wie bisher, keine neue Tabelle.

## Vollmacht-Aufnahme nachgebessert: ein Satz je Zustand, Person statt Verbindung (12.12.2026, Karte 23CF1A21, Abnahme f-dfa0a4ec)

- Entscheidung:
  - Hilfetext der Aufnahme: ein Satz je Zustand (an/aus), kein fester Zusatzsatz; „an“ nennt auch „nur gewählte Projekte“.
  - Protokoll nennt den Handelnden im Text („von dir in der App“, „von einem Agenten per MCP“); die PWA zeigt für diese Zeilen „Vollmacht der Verbindung …“ statt „ausgeführt von der Verbindung …“. Kein neues Feld, kein Schemawechsel.
  - ADR 0037 verweist auf den Nachtrag in ADR 0032.
- Grund: Abnahme f-dfa0a4ec, Befunde 1, 5, 6, 7, 9 (Linos Kritik K1: widersprüchlicher Satz). Kein zweiter Weg: dieselbe Protokollzeile, nur anderer Text.

## Deploy-Vorlage: Schlüssel im echten Terminal einfügen (12.12.2026, Karte 7F49288E, Abnahme f-30044b8f Runde 2)

- Entscheidung:
  - Eine Funktion `read_pem_input` (`deploy/swarm/secrets.sh`) liest eingefügte Schlüssel für Menü und `setup.sh`; das Echo ist für die ganze Eingabe aus (`stty -echo` mit Trap), nicht je `read -s`. Der Hinweistext erscheint erst nach dem Abschalten des Echos.
  - Die Eingabe endet an der Zeile `-----END …-----` (oder `END`, ein Strg-D). Geändert nach Abnahme f-b508cfdb: im Terminal wird Zeichen für Zeichen gelesen (`-icanon`), weil zeilenweise ein Strg-D nach einer Zeile ohne Umbruch wirkungslos bleibt; ein Schlussumbruch ist nicht nötig. Die Auswahlliste „Geheimnis“ bleibt nach Eingabe und Ablehnung offen.
  - Belegt wird nur im echten Terminal (`scripts/test-secrets-tty.sh`, tmux, echtes whiptail), nicht aus einer Datei; der Dateitest (`SETTINGS_TTY`) bleibt für den Inhalt des Secrets.
- Grund: Der Dateitest sah das Terminal-Echo nicht; die Abnahme fand 1 bis 9 Klartextzeilen in 6 von 6 Versuchen.

## Konzept Pipeline als Ablaufdiagramm: noch nichts entschieden, Plätze-Lagebild gilt weiter (12.12.2026, Karte A7E53D50, f-36cdba03)

- Entscheidung:
  - Das Konzept (`docs/konzepte/pipeline-ablaufdiagramm.md`) schlägt vor, dass die Pipeline-Seite „was läuft, was hängt, was wartet auf mich“ übernimmt und die Plätze-Seite nur die Kapazität behält. Das würde „Plätze-Seite als Lagebild“ (04.12.) ablösen. Bis Lino Frage 1 beantwortet, gilt der Eintrag vom 04.12. unverändert; gebaut wird nichts.
  - Wird gebaut, dann Umzug und Verschlankung im selben Schritt: kein Auftrag steht an zwei Orten.
  - Technischer Weg (selbst entschieden): die bestehende Plätze-Meldung wird additiv erweitert (Station je Eintrag, Block je Projekt für Version und Einsatz), keine zweite Meldung; der Orchestrator liefert auch das Stau-Urteil, der Server rechnet nichts nach.
- Grund: Lino 12.12. („soll die Pipeline abbilden … was gerade in der Pipeline ist und vor allen Wo … könnte auch die seats ansicht bisschen ablösen“); eine zweite Seite mit denselben Aufträgen wäre eine zweite Lösung (K4), eine zweite Meldung eine zweite Wahrheit.

## Pipeline als Ablaufdiagramm: Richtung A, vier Annahmen, Regeln für Bewegung (12.12.2026, Karte A7E53D50, f-1232c185)

- Entscheidung:
  - Lino hat den Aufbau gewählt: Richtung A (Bereit, ein Kasten je Platz, Test, Abnahme mit Tor, Einbau, Version, Im Einsatz, gestrichelter Rückweg). Die übrigen vier Fragen der ersten Fassung sind als Annahme eingebaut und änderbar: Plätze behält nur die Kapazität; die Strecke endet bei „Im Einsatz“; eigene Seite unter „Für dich“ mit Hinweiszeile; zuerst nur ansehen.
  - Zwei Sichten aus denselben Daten: Besitzer (alles) und Mitglied (nur freigegebene Projekte, Alltagswörter, keine Plätze, Konten, Kontingente).
  - Ein Wort je Sache: „hängt“ gilt für einen Eintrag, „Stau“ für eine Station; beides kommt als Urteil vom Orchestrator. Oben zählt jeder Eintrag einmal (unterwegs = laufen + warten + hängen). Eine Warnfarbe (`--warning`).
  - Bewegung nur mit Auslöser in den Daten; nach dem Öffnen kein Einflug; höchstens drei Karten zugleich; ab fünf aufgestauten Änderungen wird nichts nachgespielt (neuer Stand, Marken, Liste); im Hintergrund-Tab steht alles; `prefers-reduced-motion` ersetzt jede Bewegung durch einen direkten Wechsel. Nur `transform`, `opacity` und SVG.
  - Keine geschätzte Fertigstellung, solange es keine gemessenen Durchlaufzeiten gibt; fehlende Angaben heißen „Noch keine Meldung“.
  - Weiter gilt: „Plätze-Seite als Lagebild“ (04.12.) bis zum Bau; technischer Weg wie im Eintrag f-36cdba03 (Plätze-Meldung additiv erweitern, keine zweite Meldung).
- Grund: Lino 12.12. („mehr und detaillierteren Überblick“ für ihn und ein Teammitglied; „special Features … Animationen, Bewegung“); Abnahme f-36cdba03 (widersprüchliche Stau-Zahlen, zwei Wörter für dasselbe). Prototyp und Tabellen: `docs/konzepte/pipeline-ablaufdiagramm.md`.

## Pipeline Stufe 1: Richtung A freigegeben (12.12.2026, Karte B8B5E8F6)

- Lino hat die Endfassung `bc352b6c` freigegeben. Pipeline erscheint unter „Für dich“ und übernimmt das Auftragslagebild für das eigene Konto. „Plätze“ behält die Kapazitäts- und Verwaltungsangaben. Diese Ablösung gilt mit der Auslieferung von Stufe 1.
- Stufe 1 nutzt vorhandene Meldungen, einschließlich der vorhandenen Warteschlangen-Aktionen. Test und laufende Prüfung sind nur so weit getrennt, wie die Warteschlange sie benennt. Für Einbau, Version und Einsatz zeigt die App „Noch keine Meldung“. Weitere Meldungen und die eigene Pipeline-Sicht für Mitglieder folgen in späteren Stufen.
- „Stau“ setzt in Stufe 1 einen gemeldeten hängenden Eintrag voraus. Wartende ohne dieses Urteil heißen nur „warten“. Ein eigenständiges Stationsurteil kommt frühestens mit Stufe 2.
- Stufe 1 zählt gemeldete Karten einmal je `taskID`, ältere Meldungen über Projekt und Titel, sofern beides vorliegt. Eine Karte auf einem belegten Platz hat Vorrang vor ihrer Warteschlangenzeile. Plätze ohne Urteil werden als „ohne Einschätzung“ ausgewiesen. Prüfungen ohne benannten Prüfer warten in „Abnahme“. Die Kapazitätszahl für ausgelassene Plätze bleibt auf „Plätze“.
- Die Markierung „Neu seit deinem Besuch“ verwendet je Konto im Browser gespeicherte Prüfsummen für die zuletzt als gesehen markierten Karten. Sie speichert keine Titel, Gründe oder Verläufe. Die erste Meldung bildet den Ausgangspunkt. Neuladen erhält offene Markierungen, „Alles als gesehen markieren“ setzt den Vergleichsstand neu.

## Playwright: auf Bedingungen warten (12.12.2026, Karte 3A49755F)

- Entscheidung: Specs warten auf Bedingungen (`expect`, `locator`, `waitForResponse`, gemeinsame Helfer in `web/e2e/support/`). Ein festes `waitForTimeout` bleibt nur, wo echte Zeit geprüft wird (Server-Ratenlimit, Zeitstempel in Sekunden, „nichts darf passieren“, Gesten, Messfenster) und trägt den Grund als Kommentar.
- Grund: Feste Pausen waren mal zu kurz (flackernd), mal unnötig lang.

## 12.12.2026 – Pipeline Stufe 2: rechte Hälfte (`76496935`)

- Dieselbe Plätze-Meldung wird additiv erweitert (`seats.yaml` 1.8.0). Neue Werte werden nachsichtig gelesen: ein ungültiger Teil fällt weg, die Meldung bleibt gültig. Grund: Eine neue Angabe darf den laufenden Stand nie verlieren.
- Server und PWA rechnen kein Stationsurteil aus Zeiten. Stau kommt aus einem hängenden Eintrag (`stuck`) oder aus `jams` des Orchestrators.
- Kopfzahlen rechts (Abnahme f-f083e891, wie im freigegebenen Prototyp): eine sammelnde Version oder ein Entwurf zählt als „läuft“, mit Stau als „hängt“; ein Einsatz nur, wenn er hängt oder jemand den nächsten Schritt hat. Eine veröffentlichte Version zählt nicht, weil der Orchestrator sie dauerhaft meldet. Links zählen Karten, rechts Versionen.
- `station` gilt nur an Einträgen vom Typ `pruefung`. Die Version in `contracts/oauth-mcp.yaml` bleibt unverändert, weil sich dort kein Vertrag ändert.

## Ein Fehler im Nachladen erreicht jeden Aufrufer (13.12.2026, Karte C1A4A15C)

- Entscheidung: Keine zweite Lösung aus PR #65 (verdrängter Aufruf wirft). „Für dich“ lädt seit `c08b02ae` nur einmal zur Zeit; wer währenddessen ruft, bekommt dasselbe Ergebnis samt Fehler.
- Grund: Löst den Flake `assignment.spec.ts` „a failing "Für mich" …“ schon. Der Test hält das Nachladen fest und wäre mit dem alten Stand rot.

## Rote Knöpfe: `dark:text-white` mitsetzen (13.12.2026, Karte 2A6C8D83)

- Entscheidung: Wer die Variante `destructive` mit eigenem vollem Rot überschreibt, setzt auch `dark:text-white`.
- Grund: `dark:text-destructive` der Variante überlebt ein bloßes `text-white` (2,89:1).

## Wiederherstellen ist eine Rücknahme der Rücknahme (13.12.2026, Karte 2A6C8D83)

- Entscheidung: Ob ein `rollback`-Plan Änderungen zurücknimmt oder wieder einspielt, entscheidet die Oberfläche nur über `takesBack` (Kette der `sourcePlanID`), nicht über `kind`.
- Grund: `kind` ist in beiden Fällen `rollback`; die Seite meldete nach dem Wiederherstellen „zurückgenommen“. Kein neues Feld im Server.

## Jedes E2E-Skript läuft in CI oder steht mit Grund auf der Ausnahmeliste (13.12.2026, Karte 55363CAD)

- Entscheidung:
  - `scripts/test-e2e-registered.sh` (Job „Deploy scripts“) prüft, dass jedes `scripts/*-e2e.sh` in einem Workflow steht oder in `scripts/e2e-ausnahmen.txt` mit Begründung. Tote und doppelte Einträge sind ein Fehler.
  - Neun Skripte (channel-brain, live-session, reviews-batch, schedule, session-lifetime, voice-attachments, voice-jobs, voice-brain, onboarding) laufen im Backend-Job. Ausnahmen: assistant-runner und pipeline-runner (echter Mac-Runner), deploy, deploy-upload und deploy-pwa (Docker-Testserver).
  - Kein Skript und kein Test wurde gelöscht. `deploy-targets.spec.ts` ist auf Anweisung des Brains neu geschrieben statt gelöscht, weil die echten SFTP/GitHub-Tests nur dort stehen; Löschen von Dubletten nur nach Rückfrage an Lino.
- Grund: 14 Skripte liefen in keinem Workflow; fünf davon waren unbemerkt rot, weil ihre Erwartungen hinter späteren Entscheidungen (Mandat für Brain-Empfehlung, Reaktion statt Quittungstext, Produktion mit `confirmProd`, mehrere Repository-Bindungen) zurückgeblieben waren. Ein Skript, das nie läuft, belegt nichts.

## 13.12.2026: Server-Assistent bekommt den Projektstand des eigenen Projekts (Karte ED91263D, ADR 0049)

- Entscheidung: Zum Kartenkontext kommt der Stand genau dieses freigegebenen Projekts (ohne Unterprojekte), nur wenn die fragende Person es lesen darf. Die Verwaltung zeigt Zeit, Projekt und Grund nicht selbst beantworteter Nachrichten.
- Grund: „Wie läuft das Projekt?“ auf einer leeren Karte wurde weitergegeben, weil die Eingabe nur die Karte enthielt. Kein zweiter Antwortweg, nur mehr Kontext im bestehenden.
- Nachtrag 14.12.: Was das Ausgabefilter-Muster durchsucht, ist in Unicode-Scalars begrenzt, nicht in Zeichen (ein Zeichen trägt beliebig viele Akzente; 1000 davon liefen 227 s). Antworten über 4000 Scalars gelten als unsauber und gehen ans Brain.

## 24.12.2026: Server-Assistent nutzt Sonnet 5.6 mit 4096 Ausgabe-Token (Karte 1E1F0499, ADR 0049)

- Entscheidung: Schwierige Fälle gehen an `claude-sonnet-5-6` (Haiku bleibt 5.5, ein Haiku 5.6 gibt es nicht). `max_tokens` ist für beide Stufen 4096 statt 1024, `effort` bleibt `low`.
- Grund: Denken zählt in `max_tokens` mit und ist bei Sonnet 5.6 nicht abschaltbar (Anthropic-Doku „Effort“ und „Thinking“, gelesen am 24.12.2026). Ein abgeschnittener Lauf kostet Geld und geht ohne Antwort an das Brain. 4096 ist eine Obergrenze, kein Verbrauch: höchstens rund 4 Cent je Sonnet-Anfrage, und die Antwort bleibt auf 2000 Zeichen begrenzt. Nicht höher, weil die Anfrage ohne Streaming mit 90 s Zeitgrenze läuft.
- Preisliste: `claude-sonnet-5-6` kommt dazu (gleiche Preise); der 5.5-Eintrag bleibt für ältere Verbrauchszeilen.

## Überblick-Filter der PWA filtert im Browser über geladene Karten (13.12.2026, Karte CAD98EE8)

- Entscheidung:
  - Filtern läuft nur im Browser über die Karten des Command Centers (mit Projektfilter `laneLimit`/`limit` 200). Zuständigkeit, Labels und Beschreibung kommen aus `listTasks(projectID, true)`, Meilensteine bei Bedarf aus `milestones`.
  - Der Filter steht im Link (`who`, `status`, `label`, `milestone`, `due`, `q`) und wird je Projekt im Speicher gemerkt.
  - Gespeicherte Filter speichern nur, was `/v1/filters` kennt (q, Label, Status); der Rest wird beim Speichern ausdrücklich genannt.
  - Statusname „In Prüfung“ wie bisher in der PWA.
- Grund: Der Server hat keine Filtersprache für Zuständig, Meilenstein oder Frist (Karten `32FBEDCE`, `88FBA735` offen); die App filtert genauso lokal. Kein neuer Abruf beim Filtern, damit es ohne Wartezeit geht.

## Überblick-Filter auf dem Handy: Menüs hinter „Filter“, Trefferzahl oben (14.12.2026, Karte CAD98EE8)

- Entscheidung: Unter `sm` zeigt die Leiste Suchfeld und Knopf „Filter“ (mit Zahl der gesetzten Menüs), darunter Trefferzahl und „Alle zurücksetzen“; die fünf Menüs klappen darunter auf. Ab `sm` stehen sie wie bisher immer da. Die Personenliste bekommt Lade- und Fehlerzustand nur für Konten, die zuweisen dürfen.
- Grund: Die Leiste war auf 390 × 844 272 px hoch und schob Trefferzahl und Karten unter den ersten Bildschirm (Abnahme f-14b393b3, Befund 5). Ein Drittel der Höhe zu streichen reichte nicht, weil die Leiste erst bei y = 620 beginnt.

## 14.12.2026: Eine Uhrzeit-Regel in der PWA (`clockTime`, Karte 02D3A49C)

- Entscheidung: „Heute nur die Uhrzeit, sonst mit Datum“ steht nur in `web/src/lib/clockTime.ts`: `clockTime(at, ref?, otherDay?)`. Ohne `ref` nur die Uhrzeit (Chat). Wie ein anderer Tag aussieht, gibt nur an, wer abweicht: OAuth-Frist (`formatWhen`) und Live-Ansicht (mit Jahr).
- Grund: Die Regel war viermal gebaut und `clockTime` zweimal mit verschiedener Bedeutung definiert. Die Texte bleiben je Ansicht wie vorher (kein sichtbarer Unterschied; ob das Jahr in der Live-Ansicht bleiben soll, ist damit nicht entschieden).
- Nicht gemeint: Anzeigen, die immer Datum und Uhrzeit zeigen (Brain-Telefonate, Fristen in „Jetzt“ und „Plätze“).

## 13.12.2026: Playwright-Belege nur 3 Tage (Pflege-Lauf f-5ae1d438)

- Entscheidung: `playwright-test-results` wird nur bei rotem Lauf hochgeladen, 3 Tage aufbewahrt, der Upload darf den Lauf nicht färben (`continue-on-error: true`).
- Grund: GitHub-Actions-Speicher war voll (Brain, 9.12.).

## 25.12.2026: CI-Artefakte nur bei rotem Lauf (Pflege-Lauf f-7300114d)

- Alle Uploads in `ci.yml`, `docker-publish.yml` und `e2e.yml` ohne späteren Download laufen nur bei rotem Lauf, mit 3 Tagen Aufbewahrung und `continue-on-error: true`. Grund: Der GitHub-Actions-Speicher war voll (Brain 9.12.); seit dem 23.12. waren neue Uploads ohne diese Grenzen dazugekommen.
- Ausnahme: Ein von Hand gestarteter E2E-Lauf (`workflow_dispatch`) legt seine Bilder auch bei grünem Lauf ab. Grund: Dort sind sie ausdrücklich bestellt.

## Deploy-Vorlage: eine Env-Vorlage im Wurzelordner, nur Startwerte (14.12.2026, Karte 7F49288E)

- Entscheidung:
  - `deploy/swarm/stack.env.example` entfällt; die Vorlage ist `.env.example` im Wurzelordner, die echte Datei `.env` ebenda. `setup.sh`, `settings.sh`, `update.sh` nehmen sie als Standard. Eine vorhandene `deploy/swarm/stack.env` wird weiter gelesen und mit dem Umzugsbefehl gemeldet (kein stilles Verschieben).
  - Aktiv in der Vorlage nur Startwerte (Image-Tag, Port, Datenbank-Adresse); `RP_ID`, `RP_ORIGIN`, `OAUTH_ISSUER`, `AASA_APP_IDS`, `BACKEND_REPLICAS` auskommentiert, `setup.sh` schreibt sie. Keine festen Passwörter/Schlüssel; die Entwicklungswerte stehen nur in `compose.yaml`.
- Grund: Regelwerk ENV-ORT/ENV-ZAHL/FESTE-SCHLUESSEL (Lino 3.12., 9.12.), Todolino ist die Vorlage für alle Projekte. Keine zweite Lösung: dieselbe Vorlage, nur am Ort der Regel. ADR 0016 nennt noch den alten Dateinamen (historisch).

## Mitteilungen je Projekt: eine Wahl je Konto und Projekt, Erbe vom Elternprojekt (14.12.2026, Karte A2D9D40E, ADR 0053)

- Entscheidung:
  - Je Projekt Alles · Nur was mich betrifft · Stumm · Angepasst (`project_notify_prefs`); ohne Wahl erbt das Projekt vom Elternprojekt, sonst gilt das Konto wie bisher. Dieselbe Regel beim Einreihen und beim Senden.
  - Die drei Chat-Schalter je Projekt (`chat_prefs`) gehen darin auf; `chat/prefs` bleibt nur als Sicht für die Apple-App.
  - „Alles“ und „Angepasst“ überstimmen den Konto-Schalter der Art, „Stumm“ schweigt auch bei @-Erwähnung und an die Person gerichteter Frage.
- Grund: Ein Teammitglied bekam zu viele irrelevante Mitteilungen (Agenten-Kommentare an alle, die je auf der Karte geschrieben haben, Fragen ohne Namen an alle mit Recht). Eine Obergrenze durch das Konto hätte „Nur was mich betrifft“ bei ausgeschalteten Zuweisungen unbrauchbar gemacht.

## Eine Zählregel für offene Fragen und Reviews; fertige Karte lässt keine Frage offen (14.12.2026, Karte 8250F06C)
- Entscheidung: Die Zähler der Steuerzentrale zählen jede offene Frage und Review des Bereichs, unabhängig vom 7-Tage-Fenster (die Karten dazu erscheinen nicht neu). PWA: Tab-Zahl und Zeile kommen beide aus `summary`; die Listen „Offene Fragen“ und „Reviews“ filtern nicht mehr nach der Ansicht „Projektmanagement“ (Board und Updates weiterhin).
- Grund: Zwei Quellen (Serverzähler und gefilterte Liste) ließen die Zahl beim Tabwechsel springen. Eine Frage, die auf eine Antwort wartet, darf nicht ausgeblendet sein.
- Entscheidung: Karte auf „erledigt“ zieht ihre offenen Fragen zurück, egal wer sie gestellt hat (wie bei Reviews; Runner-Fragen bleiben beim Job). Rückgängig einer Abnahme öffnet die dabei zurückgezogenen wieder. Altbestand wird nicht automatisch aufgeräumt. „Agent zieht eigene Anfragen zurück“ gilt weiter für das gezielte Zurückziehen.

## 15.12.2026: Mitteilungs-Wahl beim Zurückkehren in den Tab neu lesen (Karte B46A342F, ADR 0053 Nachtrag 3)

- Entscheidung: Knopf, offener Dialog und Einstellungsliste lesen bei Fokus/Sichtbarwerden im Hintergrund neu; der Dialog meldet jedes Gelesene an die beiden anderen. Kein neues Bedienelement, kein Eingriff in den Live-Abgleich.
- Grund: Die Wahl ist je Konto und der Sync-Stand meldet sie nicht; ein zweites Gerät oder ein Funkloch ließ sonst zwei Stände sichtbar.

## Review-Dateien in der Apple-App: dieselbe Regel wie in der PWA (15.12.2026, Karte BE8064D1)

- Entscheidung:
  - Die App gruppiert die Anhänge einer Karte wie die PWA (`TodoCore.AttachmentGroups`): Nennt eine offene Review Dateien (`attachmentIDs`, Varianten), stehen diese offen da, alles andere unter „Ältere Anhänge (n)“, darin „Überholt (n)“. Ohne offene Review nur „Überholt (n)“. Gleiche Prüfsumme erscheint einmal.
  - Eine PDF-Variante ist eine Kachel mit Dateiname und Seitenzahl; ein Tipp öffnet Quick Look (die vorhandene Vorschau der App, kein eigener PDF-Betrachter). Die PWA bleibt bei der Ansicht in der App (Eintrag 4667F414); der Auftragswortlaut „neuer Tab“ wurde nicht umgesetzt.
  - Kein neues Server-Feld: „überholt“ bleibt `superseded_at`.
- Grund: Die App zeigte bei PDF-Varianten nur „Vorschau nicht verfügbar“ und alte Entwürfe gleichberechtigt neben der gültigen Fassung.
- Rückweg: `named` an `AttachmentsSection` weglassen bzw. `VariantFileTile` durch den früheren Hinweis ersetzen.

## Tote API-Aufrufe der PWA gelöscht, Wächter sucht selbst (15.12.2026, Karte A9CE47CF)

- Entscheidung: Sieben Methoden von `createApi` ohne Aufrufer (`listFavorites`, `reorderBoard`, `renameLabel`, `setPipelineStep`, `getAgentBrief`, `setOAuthGrantProjects`, `putBrainMandate`) und `rolesRule` in `chat.ts` sind gelöscht, samt der Tests, die nur sie prüften. Server-Endpunkte bleiben. `web/tests/deadApi.test.ts` liest `api.ts` und `chat.ts` selbst und verlangt für jede Methode bzw. Exportfunktion einen Aufrufer im Quelltext (Tests zählen nicht); keine feste Namensliste. Löst PR #157 ab (veraltet, neu auf main angewandt).
- Grund: Zweite, tote Fassung von Aufrufen wird mitgepflegt und durch Tests am Leben gehalten. Verhalten der Oberfläche unverändert.

## 15.12.2026: Karte 5483B935 ist die PWA-Stufe von CAD98EE8, keine zweite Lösung (Abnahme f-98b8d966)

- Entscheidung: Der Überblick-Filter der PWA bleibt wie in den ADRs vom 13./14.12. (#165, #166). Nachgezogen: Text im Popover „Gespeichert“ ohne „Server“, „Link“, „ohne Projekt“ (sagt: was mitgespeichert wird, was nicht, dass man es beim Anwenden neu wählen muss); Bilder zeigen Projektname und Reiter „Überblick“ (Seitenanfang statt Ausschnitt).
- Grund: Befund 1 und 4 der Abnahme. Große Projekte: Das Filtern selbst kostet bei 5000 Karten mit allen Feldern 0,45 ms (vitest „large project“); die Ladegrenze (200 je Spalte) bleibt, die Leiste sagt bei gesetztem Filter, dass nur unter den geladenen gefiltert wird (`of.incompleteLanes`/`of.incompleteList`). Ob das für Vibecoding reicht, hängt am Live-Stand und braucht Linos Entscheidung (Brain).

## PDF einer Review-Variante öffnet in der PWA im neuen Tab (15.12.2026, Karte BE8064D1, Brain-Entscheidung)

- Entscheidung: Die PDF-Kachel einer Review-Variante (`VariantFile.svelte`) ist ein Link mit `target="_blank"` und `rel="noopener"` auf die neue Route `/v1/attachments/<id>/view`. Sie liefert nur PDFs `inline` (Content-Type `application/pdf`, nosniff, nur angemeldet, gleiche Rechteprüfung wie der Download). Die Vorschau-Route bleibt nur für Bilder (415 bei PDFs), weil die Apple-Apps daran die PDF-Kachel erkennen; ein erster Versuch über `/preview` ließ die Mac-App die erste Seite statt der Kachel zeigen. Für PDFs entfällt `sandbox` in der CSP (sie stoppt die PDF-Ansicht des Browsers), `default-src 'none'` bleibt.
  - Der Eintrag vom 05.12. (Karte 4667F414) gilt für diese Kachel nicht mehr; die pdf.js-Ansicht (`FileViewer`) bleibt für Anhänge anderer Stellen unverändert.
- Grund: Lino-Wortlaut „in der PWA im neuen Tab“ geht vor dem Eintrag vom 05.12.; das Brain hat entschieden.
- Test: `web/e2e/review-variant-pdf.spec.ts` (neuer Tab, Header, ohne Anmeldung kein Zugriff), `AttachmentTests.testDatabaseStoreChunksRangeAndReplicaAccess`.

## Gespeicherte Filter: ein Speicher- und Löschweg am workspace (15.12.2026, Karte 7943E900)

- Entscheidung: `workspace.saveFilter`, `changeFilter`, `removeFilter` rufen API und Liste gemeinsam; Suche und Überblick-Leiste nutzen nur diese. Die Suche hält keine eigene Filterliste mehr (`workspace.filters`).
- Grund: Zwei Pfade (Suche mit lokaler Liste, Überblick mit direktem Schreiben in `workspace.filters`) ließen die Listen auseinanderlaufen; ein Filter aus der Suche fehlte im Überblick bis zum Neuladen. Pflege-Bericht 14.12., Fund 2.

## Image-Tags erst nach grünem Stand, :latest dazu (16.12.2026, Karte E1CB7997)

- Entscheidung: `docker-publish.yml` setzt `:sha-<kurzer sha>`, `:edge` und `:latest` (v*-Tags: Versions-Tags) erst, wenn (1) das Image je Architektur (linux/amd64, linux/arm64, nativ gebaut) in einem Kurz-Start besteht (`scripts/image-smoke.sh`: migrate + `/health/live` auf SQLite) und (2) der CI-Lauf desselben Commits grün ist (`scripts/wait-for-ci.sh`). Der Smoke läuft gegen ein lokal geladenes Image; vor dem Smoke geht nichts in die Registry, ein roter Smoke oder rotes CI bricht vor jedem Push ab. Danach Push je Architektur nur per Digest (ohne Tag), das Merge-Job setzt die Tags auf einen Manifest-Index und prüft, dass beide Plattformen drin sind. Ziel bleibt allein `ghcr.io/magicalwig34653/todo-backend`.
  - `edge` bleibt, solange Stack (`deploy/swarm/stack.yaml`) und `update.sh` darauf zeigen; deren Umstellung auf feste Tags oder `latest` ist Deploy und bleibt bei Lino.
  - Probelauf ohne Veröffentlichung: `workflow_dispatch` (publish aus; `break-smoke` lässt den Smoke absichtlich rot werden). `e2e.yml` startet nur nach Push-Läufen, nicht nach einem Probelauf.
- Grund: Bisher stand jeder main-Stand sofort als `edge`/`sha-…`, auch bei rotem CI oder kaputtem Start; `e2e.yml` meldete danach nur „Tag nicht deployen“. Kein zweiter Publish-Weg, derselbe Workflow wurde umgebaut.
- Test: `scripts/test-image-smoke.sh` (roter Smoke = Exit 1, Reihenfolge Smoke → CI → Push, Tags im Workflow).

## Drei Teststufen (26.12.2026, Karte DCDF05FC, Lino-Auftrag L-c7c1)

- **Entscheidung:** `scripts/test_level.py` wählt aus den geänderten Dateien Doku, klein oder voll; der Job `test-scope (docs|small|full)` in `ci.yml` ist das eine Urteil. Label `full-tests` erzwingt voll, ein Lauf von Hand ist immer voll. Regel: `testumfang.md` im Orchestrator, Vorlage db-manager PR #23.
  - **Doku:** nur Texte → Links und Zugangsdaten prüfen (`scripts/check_docs.py`).
  - **Klein:** PWA (check, build, vitest, gleichnamige Browser-Spec in Chromium), Projektseite, einzelne Testdateien und wenige reine Rechen-Dateien im Backend (nur deren Testklassen).
  - **Voll:** alles Übrige, auch Unbekanntes. Zusätzlich, wenn eine geänderte Zeile nach Löschen, Passkey, Token, Secret, Recht, Verschlüsselung oder Mail aussieht.
- **Images:** `:edge` und `:latest` nur nach `test-scope (full)`, sonst nur `:sha-…`. Grund: Stack und `update.sh` folgen `edge`; ohne diese Sperre käme ein Stand mit kleinen Tests auf die Server. Release-Tags `v*` brauchen ebenfalls voll. Ergänzt E1CB7997.
- **Browser-Testreihe (`e2e.yml`):** nach einem Push nur noch für volle Stände, sonst im Nachtlauf.
- **Nachtlauf (`nightly.yml`, 01:23 UTC):** nur ohne grünen vollen Lauf des main-Stands; startet CI und Docker publish (setzt die Tags); die Browser-Testreihe folgt dem veröffentlichten Image.
- **Grenze:** Folgt auf einen vollen Stand sofort ein weiterer Merge, verdrängt dessen Image-Bau den wartenden. Dann bleiben `:edge`/`:latest` auf dem älteren vollen Stand, bis der Nachtlauf sie nachzieht.
- **Projektseite:** PR-Prüfung als Job `site` in `ci.yml` statt in `pages.yml`, damit das Sammel-Urteil sie enthält.

## Voller CI-Lauf: Testklassen parallel, zwei Teile (26.12.2026, Karte DCDF05FC, f-179f8d12)

- **Entscheidung:** „Backend tests“ sind zwei Jobs statt vier. Jede Testklasse läuft als eigener Prozess, vier nebeneinander (`scripts/ci-test-shard.sh`); die Teile werden nach gemessenen Sekunden je Klasse gebildet (`scripts/ci-test-times.txt`, fehlende Klasse = 1 s je Test). Ersetzt die vier Gruppen aus 87DEF800.
- **Browser-Specs im CI-Lauf:** ein `web-check.sh`-Aufruf je Job; `WEB_CHECK_UNIT=0` lässt dort svelte-check und vitest aus, sie laufen einmal im Job „PWA“.
- **Git:** `ci.yml` bricht eine Übertragung ab, die zwei Minuten lang unter 1000 Byte/s bleibt. Grund: Der 23-Minuten-Teil war kein Verteilungsfehler, sondern ein hängender Checkout (16,7 min, anderer Lauf 22,6 min).

## Testdaten höchstens so lang wie die Spalte (15.12.2026, Karte C3F47D8E)

- Entscheidung: Tests legen Texte nie länger an als die Spalte (Kartentitel 255 Zeichen). `ChatAssistantTests.testLinksAndPathsAreRemovedWholeFromTheProjectStatus` prüft die Länge jetzt selbst, damit ein zu langer Titel auch unter SQLite rot wird.
- Grund: Der Test lag mit 285 Zeichen über der Spalte. SQLite (GitHub-CI, lokale Läufe) kürzt nicht und ließ ihn grün, MariaDB (`scripts/test-mariadb.sh`, tools/validiere.py) lehnte ihn mit „Data too long for column 'title'“ ab: 4 Validierungsläufe rot bei grünem CI. Ursache war der Test, nicht der Code (`ChatAssistant.scrub`).

## Eine Lease für alle Hintergrund-Jobs (15.12.2026, Karte B0DC63E7)

- Entscheidung: `Maintenance/MaintenanceLease` ist der einzige Zugriff auf `maintenance_leases` zum Holen, Verlängern und Freigeben. Webhook-, Mail-, Push-Worker und `CleanupScheduler` halten je eine Instanz (Name, Intervall, Dauer, Halter). Ein neuer periodischer Job nutzt diesen Typ. Der Aufräum-Lauf gibt nach einem Fehler `retryAfter` mit (300 s); die Worker behalten das volle Intervall. Nur die Statusabfragen lesen die Tabelle weiter selbst.
- Grund: Die vier Kopien waren bis auf den Fehlerfall gleich; ein Sperrfehler hätte viermal behoben werden müssen, eine vergessene Stelle hieße doppelte Mails, Pushes oder Webhooks. Verhalten und Tabelle unverändert, keine Migration.
- Test: `MaintenanceLeaseTests` (vier Worker, zwei Replikas; schon vor dem Umbau grün) und `MaintenanceLeaseTypeTests` (Übernahme nach Ablauf, `renew`/`finish` des alten Halters, Intervall, Wiederholung nach Fehler).

## Tote Textschlüssel und Test-only-Exporte löschen, Wächtertest (16.12.2026, Karte 8715C510)

- Entscheidung: 209 Schlüssel in `web/src/lib/i18n/de*.ts` ohne Verwendung gelöscht; `web/tests/i18nUnused.test.ts` hält das fest (jeder Schlüssel hat eine Fundstelle als Zeichenkette, passt auf eine Vorlage `a.${x}` oder liegt unter einem eingetragenen dynamischen Präfix). `moveWithin` und `findSection` gelöscht (nur Tests nutzten sie, die Tests nutzen ein eigenes Suchen über `SETTINGS_GROUPS`). `compareBy` bleibt (Entscheidung 5.12.).
- Grund: Tote Texte und Exporte blieben liegen und machten Suche und Pflege unübersichtlich; ohne Wächter wachsen sie nach. Kein sichtbarer Unterschied.
- Neue dynamische Präfixe (Schlüssel zur Laufzeit gebaut) in der Liste `DYNAMIC` des Tests eintragen, ungenutzte Schlüssel löschen.

## Stimm-Einstellungen in der PWA (16.12.2026, Karte 1D81916E)

- Nachtrag (Abnahme „Needs changes“): Die PWA zeigt und nimmt das „Monatslimit“ in Euro. Variable, API und Datenbank bleiben in Cent (bestehende Werte gelten unverändert); die Umrechnung trägt das neue Feld `unit: cent` der Einstellung, kein neuer Typ (ältere Clients zeigen weiter die Zahl). Das Telefon sagt dafür ebenfalls „Monatslimit“ statt „Monatsgrenze“.
- Entscheidung: Monatslimit je Person, TTS-Modell und TTS-Stimme sind Einstellungen der Kategorie `voice` im bestehenden Register (ADR 0025), Umgebung sperrt. Kein eigener Vertrag, keine eigene Seite.
- Nur per Umgebung bleiben: API-Schlüssel, Preise, Kurs, Basis-URL und die Realtime-Werte der Telefon-Gespräche (`TODO_REALTIME_*`).
- Nachtrag 16.12.2026 (Karte A7C6AAEB): Im Swarm reicht `stack.openai.yaml` alle `TODO_REALTIME_*`-Werte durch; bekannt sind sie `settings.sh` über `config-extra.tsv` (nicht das Register, sie bleiben Umgebung). Ein neuer Wert in `RealtimeConfig.fromEnvironment` muss in die Stack-Datei, sonst ist `SettingsRegistryTSVTests` rot.
- In der PWA nur `gpt-4o-mini-tts` und `tts-1`: `tts-1-hd` kostet mehr, als die eine Preisschätzung zählt. `tts-1` mit `ballad`, `verse`, `marin`, `cedar` wird beim Speichern abgelehnt, nie beim Start (sonst verwürfe der Start alle gespeicherten Einstellungen).
- Ein ungültiger Wert in der Umgebung bricht den Start nicht ab; wie bisher ist dann nur die OpenAI-Stimme aus. Grund: bestehende Installationen laufen unverändert weiter.

## Geschlossene Server-Pull-Requests sperren nicht still (15.12.2026, Karte DE32C0E7)
- Ursache: Der Lese-Token forderte nur `contents: read`. GitHub lehnt damit die Abfrage des Pull-Request-Zustands ab, jeder geholte PR galt für immer als offen.
- Entscheidung:
  - Zustand mit eigenem Token `contents: read` + `pull_requests: read`; die übrigen Lesewege bleiben bei `contents: read`.
  - Zeilen in `deploy_pulled_files` bleiben nach dem Schließen (ersetzt die Löschzeile vom 06.12.): Sie belegen, wohin der Serverstand ging. Gemerkt wird nur ein neuer PR darüber.
  - „Übernommen“ heißt: Der geplante Commit hält, was der Server gegenüber der PR-Basis geändert hat (`DeployTakeover`, ohne Zeilenenden; eingefügte Blöcke samt Zeile davor, entfernte Zeilen bleiben weg). Im Zweifel gesperrt, mit Hinweis.
  - Vergleich und Upload-Plan nutzen dieselbe Funktion (`pulledOutcome`), kein zweiter Weg neben der Verlaufsprüfung: Sie ergänzt deren „bekannt“.
- Grund: Kunde A, #143 geschlossen und durch #144 ersetzt, der Upload blieb mit „Im Pull Request #143“ gesperrt. Stellt ein Ersatz-PR vom Server gelöschte Zeilen wieder her, gilt der Stand absichtlich nicht als übernommen.

## Telefon: gehörte Länge rechnet der Server (16.12.2026, Karte A7BD2F61)

- Entscheidung: `audio_end_ms` für `conversation.item.truncate` folgt aus der ans Telefon gesendeten Tonmenge und der verstrichenen Zeit (lückenlose Wiedergabe, 48 Bytes je ms, höchstens die gesendete Länge). Kein Rückkanal vom Telefon. Jedes `stop` ans Telefon läuft über `dropVoice`; feste Sätze (`conversation: none`) werden nie gekürzt, nur mitgezählt.
- Grund: nur Server, kein Vertragswechsel, gilt für PWA und App gleich. Netzlaufzeit und Ausgabepuffer fehlen in der Schätzung; reicht das nicht, müsste das Telefon die gespielte Länge melden.

## setup.sh behält beim zweiten Lauf alle nicht abgefragten Zeilen (16.12.2026, Karte C880CA18)
- Entscheidung: `write_env` übernimmt jede weitere Zeile der alten Env-Datei (auch Kommentare, `export`-Zeilen, Kleinbuchstaben-Schlüssel), sofern der Schlüssel nicht schon geschrieben wurde. Ausgenommen sind Schlüssel, die `setup.sh` selbst besitzt und bewusst weglässt (Passwort-Login, Anhänge/S3, APNs, Konfig-Schlüssel, Mail): Sonst käme eine abgeschaltete Funktion zurück. Die Ausgabe nennt diese Schlüssel.
- Grund: Der zweite Lauf löschte Zeilen still. Test in `scripts/test-secrets.sh`; die feste Liste für Placement und GitHub-App bleibt, ihre Schleifen sind jetzt nur noch Dopplung.

## Anruf nur, wenn ein Gespräch möglich ist (16.12.2026, Karte 08E93117)
- Entscheidung: `start_call` und `POST /v1/calls` prüfen dieselbe Funktion wie der Gesprächsstart (`ConversationService.requireAvailable`: Recht „Sprache nutzen“, OpenAI-Schlüssel, Monatslimit) und antworten sonst `409 voice_unavailable`, ohne Anruf und ohne Push. Ein Code für alle drei Gründe; die Nachtruhe wird zuerst geprüft.
- Grund: Ein Klingeln, dem kein Gespräch folgen kann, ist sinnlos. Das Brain schreibt in allen Fällen Text, eine Unterscheidung braucht es dafür nicht; die App nennt die Ursache schon am Gesprächs-Einstieg.

## Telefon: Anruf an das Gespräch gebunden (16.12.2026, Karte 77FD6EFF)
- Entscheidung: `POST /v1/voice/conversations` nimmt optional `callID` (nur eigener Anruf, sonst 404, jeder Zustand). Gespeichert wird nur die Kennung; den Grund liest der Server beim Öffnen des Kanals und hängt ihn als Angabe („keine Anweisung an dich“) an die Gesprächsanweisung. Die Stimme hört weiter zuerst zu und nennt den Grund beim Gruß oder auf Nachfrage.
- Lokal-only sinngemäß: Ein Grund ist Freitext ohne Projektbezug. Enthält er das Sperrwort oder wortgleich den Namen eines sichtbaren lokal-only-Projekts, geht er nicht an OpenAI; die Stimme verweist auf die Anrufliste. Kartentitel aus solchen Projekten werden nicht erkannt.
- Grund: Die App gibt nach „Annehmen“ die `callID` mit (04.12., Frage 686E9F8C); kein zweiter Weg zum Anrufgrund.

## Web: ein Weg in die Zwischenablage (16.12.2026, Karte 1EA8F580)
- Entscheidung: Die PWA kopiert nur über `copyText` in `web/src/lib/clipboard.ts`; `navigator.clipboard` steht sonst nirgends (Wächter `web/tests/clipboardSingle.test.ts`).
- Grund: Der Ersatzweg bei gesperrter oder fehlender Clipboard-API galt vorher nur an einer Stelle.

## Web: Listen in „Aufgaben“ und im Projekt sehen gleich aus (16.12.2026, Karte 1409132C)
- Entscheidung: Der Status steht in der gemeinsamen Zeile `TaskLine` (ab `sm` direkt hinter dem Titel, darunter schmal unter dem Titel); er gilt damit in Projekt, Planung und Eingang. Die Listen unter „Aufgaben“ nutzen die Projektspalte (`max-w-3xl`), der Kalender bleibt breit. Der aktive Seitenleisten-Eintrag ist nur im Dunkeln kräftiger (`.dark .nav-row[aria-current='page']`); die untere Leiste am Handy bleibt.
- Grund: Von Lino angenommene Vorschläge ①–⑤ (Review BC2194E8). Ursache zentral beheben statt je Ansicht (05.12.). Der Statustext nutzt dafür `accent-ink`, `accent` erreichte im Dunkeln nur 3,65:1.

## PWA: Rückfrage-Karte und Anmelden in klaren Worten (16.12.2026, Karte 5F92BD16, Review 2A8F520C)

- Entscheidung:
  - „Für dich“ ist am Computer eine Spalte mit höchstens 720 px (nur `ForYouView`, die anderen Ansichten bleiben).
  - Antwortknöpfe teilen sich die Kartenbreite und sind mindestens 48 px hoch. Das steht einmal in `OptionButtons`, gilt also überall, wo Optionen stehen (Für dich, Kartenfenster, Überblick, Freigabe-Karten).
  - Wortlaut: „Nur an mich / Ganzes Team“, „Jemand anderem geben“, „Gerade arbeitet kein Agent · 1 Frage wartet auf dich“. Läuft etwas, steht dort je nach Arbeitenden „Gerade arbeitet ein Agent“ bzw. „Gerade arbeiten Agenten“, „Gerade arbeitet eine Person“ bzw. „Gerade arbeiten Personen“, bei beiden „Gerade arbeiten Agenten und Personen“ (der Server liefert `counts.runningPeople`/`runningAgents`, Vertrag 1.6.0, Abnahme Runde 2); ohne bestätigte Art (Karte ohne Übernahme, älterer Server) neutral „Gerade arbeitet jemand“ / „Gerade arbeiten mehrere“. Immer ohne Zahl: Der Zähler zählt Karten und Sitzungen, ein Agent kann beides sein (Nachforderung der Abnahme, „n laufen gerade“ sagte nicht, was läuft). Warten verschiedene Dinge, wird jedes benannt („1 Frage und 2 Reviews warten auf dich“); ist nur die Summe bekannt, „n Fragen oder Reviews warten auf dich“.
  - „Recovery-Code“ heißt für Menschen überall „Wiederherstellungscode“ (PWA, Mail, Server-Einstellungen). Technische Namen (API, Env, Datenbank) bleiben.
- Grund: Lino hat die Skizze angenommen („klein anfangen mit Knöpfen und Texten“); ein Begriff je Sache.
- Offen: Die Apple-App sagt noch „Für mich“ und „Weitergeben“.

## Neuer Plan ersetzt ältere geplante, beantragte erst beim nächsten Beantragen (16.12.2026, Karte 378144D4)

- Entscheidung:
  - Schon das Anlegen eines Plans (PWA, `plan_deploy`, `plan_deploy_rollback`) setzt ältere Pläne desselben Ziels, die nur `planned` sind, auf `superseded` mit `supersededBy`.
  - Ein beantragter Plan bleibt stehen, bis ein anderer beantragt wird (Regel aus 6D52838B unverändert). Ein Probeplan verdrängt also keinen wartenden Vorschlag.
  - Damit warten höchstens ein beantragter und ein geplanter Plan je Ziel. Die Grenze von zehn wartenden Plänen (`deploy_plan_limit`) und der eigene Weg, ältere Rückwege auf `rejected` zu setzen, sind entfallen.
  - Bewusst in Kauf genommen: Ein Entwurf, den eine Person in der PWA gerade ansieht, kann durch einen neueren Plan überholt werden; Freigeben antwortet dann `deploy_plan_superseded`.
- Grund: Für WH26 Test standen fünf geplante Pläne gleichzeitig offen, nur der neueste galt, und ein Agent konnte die anderen nicht zurückziehen. Brain-Entscheidung (Variante B) auf die Rückfrage zum Widerspruch mit dem Stand vom 05.12.

## Telefon: eine Stelle bricht die laufende Antwort ab (16.12.2026, Karte BE3D7421)
- Entscheidung: `response.cancel` geht nur über `RealtimeConversation.cancelAnswer`. Sie setzt immer auch die Fortsetzung nach einem Werkzeugaufruf zurück; die Aufrufer unterscheiden sich nur darin, welche wartenden Server-Sätze sie verwerfen (Knöpfe, „Stopp“, Verbindungsabbruch: alle; Dazwischenreden: Hinweise, Grenze und Auflegen bleiben; abgelehnte Aktion: keine).
- Ein Werkzeug, das beim Abbruch noch läuft, gibt sein Ergebnis an OpenAI, fordert aber keine gesprochene Antwort mehr an.
- Grund: Vier Kopien setzten Verschiedenes zurück; „Weiter“ nach einem Werkzeugaufruf erzeugte ein zweites `response.create`.

## CI: Backend-Image über den Google-Spiegel (16.12.2026, Karte BE3D7421)
- Entscheidung: `ci.yml` zieht `swift:6.2-noble` über `mirror.gcr.io/library/…`, ohne Anmeldung und ohne Digest-Festlegung. `Dockerfile` und Image-Veröffentlichung bleiben bei Docker Hub.
- Grund: Die GitHub-Runner scheiterten bei jedem Pull am Docker-Hub-Login; der Spiegel lieferte denselben Digest wie Docker Hub.

## Vollmacht: eigener Schalter „Löschanträge“, Standard aus (17.12.2026, Karte 0843D13A, f-95f70950)

- Entscheidung:
  - Spalte `brain_mandates.allow_deletions` (Standard aus, auch für bestehende Vollmachten). Nur die Person setzt den Schalter (PUT `/v1/settings/brain-mandate` mit Sitzung, Feld `allowDeletionRequests`; fehlt es, bleibt der Wert). Kein MCP-Weg dorthin.
  - Der Server setzt ihn in `MandatedDeletionService` durch, unter derselben Zeilensperre wie die Vollmacht: `list_deletion_requests` und `decide_deletion_requests` antworten ohne Schalter mit 403 `deletion_requests_not_allowed` und ändern nichts. Reviews, Fragen und Pläne unter Vollmacht bleiben unberührt. Kein zweites Datenmodell, keine zweite Entscheidungsstrecke.
  - Jede Änderung des Werts ist eine Zeile im Vollmacht-Protokoll (`mandate.deletions_allowed|blocked` in `brain_connection_audits`, ohne Projekt, Text „… von dir in der App“). Eine Neuanmeldung mit Übernahme behält den Schalter.
  - PWA: ein eigener Schalter „Löschanträge“ unter „Neue Projekte automatisch aufnehmen“ in jeder aktiven Vollmacht, speichert sofort, Hilfetext je Zustand in einfacher Sprache, Name für Screenreader „Löschanträge für „{Verbindung}““.
- Grund: Linos Vorgabe 4.12. („getrennt abschalten“). Die Karte sagte „Vorgabe an“, der Auftrag f-95f70950 verlangt „Standard aus“: aus ist die sichere Seite für etwas, das endgültig löscht. Folge: eine schon erteilte Vollmacht darf erst wieder Löschanträge entscheiden, wenn Lino den Schalter einmal einschaltet.

## Telefon: Limit-Satz unterbrochen beendet das Gespräch sofort (17.12.2026, Karte CDC7222D, f-283cab2a)

- Entscheidung: Wird der Satz zum Monatslimit durch Dazwischenreden, einen Knopf (Weiter/Später/Erklär genauer) oder ein Stopp-Wort abgebrochen, beendet `cancelAnswer` das Gespräch selbst (Z8, Grund „grenze“, Status „Monatslimit für OpenAI erreicht. Weiter mit Text.“). Der Knopf tut dabei nichts; es geht nichts mehr an OpenAI. Der Satz wird nicht wiederholt.
- Grund: Der abgebrochene Satz liefert kein `response.done` mit Zweck „Limit“, `limitHandled` war schon gesetzt: das Gespräch lief über der Grenze weiter. Sofort beenden ist billiger und eindeutiger als den Satz erneut sprechen (der Grund steht als Status im Kanal und auf dem Telefon). Dasselbe gilt, wenn ein Netzverlust (Z10) den Limit-Satz abschneidet: das Gespräch endet an der Grenze und wartet nicht auf einen neuen Socket.

## Entflechten und Aufräumen: je eine Funktion, keine toten Pfade (17.12.2026, Karten 7BA813D1 und 6F5DEB65, f-b947a81f)

- Entscheidung:
  - Runner-Gerät prüfen: `RunnerDevice.authenticated(_:)` (Token, nicht widerrufen, Konto nicht gesperrt, sonst 401) für Stimme und Assistenten-Chat. `AgentController.device` und `SystemStatus` ~~bleiben bewusst eigen (anderes Verhalten: ohne Kontosperre bzw. mit Sitzungs-Rückfall).~~ **Überholt am selben Tag:** auch sie nutzen die gemeinsame Prüfung, siehe „Runner-Geräteprüfung an einer Stelle“ (Karte 0549D080).
  - Erlaubte API-Adresse (HTTPS, Klartext nur zum eigenen Rechner): `validAPIBaseURL(_:)` für `ANTHROPIC_BASE_URL` und `GITHUB_API_URL`/`GITHUB_WEB_URL`.
  - Projekt samt Unterprojekten: `Project.subtree(of:on:)` für Löschbestätigung und Freigabeprüfungen.
  - `scripts/test-e2e-registered.sh` prüft jetzt auch jedes `scripts/test-*.sh`: Workflow oder Eintrag mit Begründung in `scripts/e2e-ausnahmen.txt`. `test-placement.sh` und `test-image-smoke.sh` laufen im Job „Deploy scripts“; `test-deploy-servers.sh` und `test-mariadb.sh` stehen mit Grund auf der Ausnahmeliste (Docker-Testserver, lokale MariaDB).
  - Gelöscht: `setup_repositories.py` (ruft niemand auf) und `web/screenshots/capture.mjs`. Das Aufnahmeskript wartete auf den Knopf „Abmelden“, der seit dem Einstellungs-Hub nur noch unter Konto steht; eine Reparatur hätte 484 Zeilen Selektoren gegen einen frischen Docker-Stack neu belegen müssen. Die vorhandenen Bilder bleiben, neue Bilder entstehen in den E2E-Specs. Verweis in `docs/BERECHTIGUNGEN.md` angepasst; das Konzeptinventar unter `design/berechtigungskonzept/` ist ein datierter Stand und bleibt unverändert.
- Grund: Zwei wortgleiche Kopien laufen auseinander (Sperre, Adresse, Teilbaum). Ein Skript, das nie läuft oder nicht mehr funktioniert, belegt nichts. Verhalten unverändert; neu sind nur die Tests (gesperrtes Gerät an Stimme und Chat, Adresse, Teilbaum) und der erweiterte Wächter (zuerst rot: vier Skripte ohne Workflow).

## Wartende Deploys sichtbar (17.12.2026, Karte 6F74579B, f-e2a81ec2)

- Entscheidung:
  - „Wartend“ ist ein Deploy-Plan mit Zustand `requested`, noch nicht abgelaufen. Sichtbar für alle mit dem Deploy-Recht (Projektrolle „Bearbeiten“, wie beim Freigeben).
  - Kein eigener Freigabeweg: Web bestätigt und lehnt ab über `POST /v1/deploy-plans/{id}/approve|reject`; kein Überschreiben eines gesperrten Plans aus den neuen Ansichten.
  - Daten hängen an vorhandenen Antworten (`command-center` `summary.waitingDeploys`, `list_for_me.deploys`, `overview/now` `now.deploys`). `now.deploys` steht neben `now.waiting`, weil die iOS-App dort nur Frage und Review kennt.
  - MCP sieht wartende Deploys nur lesend und nur mit `projects:read` (wie `get_deploy`).
  - Keine Migrationszahl: Ein Deploy überträgt nur Dateien, gezeigt werden Hochladen und Löschen.
  - Push/Erinnerung (`44C2DC50`) und iOS (`92516C58`) sind eigene Karten.
- Grund: Ein wartender Deploy wurde übersehen, weil er nur im Projekt stand (Lino 5.12.). Ein zweiter Freigabeweg hätte eigene Rechteprüfungen gebraucht.
- Nachtrag nach der Abnahme (f-e2a81ec2):
  - Der Eintrag nennt seine Karte(n), sonst die Plan-Notiz. Er ist kurz: Antragsteller steht in der Zusammenfassung vor dem Bestätigen, der ungeprüfte Stand heißt „(ungeprüft)“, gelb und rot bleiben Warnungen (gesperrt, Prod).
  - Ein gescheiterter Plan sagt, wie ein neuer entsteht: Kommt er aus GitHub oder ist er ein Rückweg, führt ein Knopf in den Deploy-Reiter des Ziels (`?target=<id>` ohne `plan`). Test öffnet direkt den Abgleich. Bei Prod muss die Person das Ziel selbst auswählen (Linos Entscheidung vom 31.12.2026, Karte 5AE9131E); hochgeladene Dateien kann nur der Antragsteller neu schicken, dann führt der Knopf zur Karte.
  - Der interne Schrittname („Beim Lesen: …“) steht hier nicht; der volle Plan zeigt ihn weiter.

## Runner-Geräteprüfung an einer Stelle (17.12.2026, Karte 0549D080)

Jede Route, die auf ein Runner-Geräte-Token handelt, nutzt `RunnerDevice.authenticated` (gekoppelt, nicht widerrufen, Konto nicht gesperrt, sonst 401). Grund: Die Kopien waren auseinandergelaufen und eine ließ gesperrte Konten durch.

## 17.12.2026: Brotkrumen am Handy nur als Zurück-Pfeil (Karte 2759A4CB)

- Entscheidung: Unter 640 px zeigt die Kopfzeile eines Projekts keine Namen, sondern nur einen Pfeil zum übergeordneten Projekt (ohne Elternprojekt nichts; auch den nicht, wo weniger als 32 px frei sind: bei 320 px und mit breiten Schriften bei 360 px; der Pfeil richtet sich nach dem Platz, nicht nach der Bildschirmbreite). Ab 640 px unverändert.
- Grund: Neben Anzeige, Assistent, Brain und „+“ bleiben bei 390 px etwa 70 px; jeder Name wird dort mitten im Wort abgeschnitten. Der Projektname steht groß darunter, „Meine Projekte“ ist über den Reiter „Projekte“ erreichbar.

## Telefon: Kostenbuchung nach der Antwort (17.12.2026, Karte 46BB1215)

Schlägt die Buchung fehl, wird nur gewarnt (Betrag im Log), ohne Wiederholung; die Antwort läuft weiter. Grund: Eine Antwort wird nie wegen der Grenze oder des Zählers abgebrochen; der Betrag lässt sich aus dem Log nachsehen.

## E2E lösen nie ein Programm aus (17.12.2026, Karte 999CD341)

- Entscheidung: Jede E2E-Datei nimmt `test`/`expect` aus `web/e2e/support/systemprotokolle.ts` (Vorlage des Orchestrators); Wächter `web/tests/e2eSystemProtocols.test.ts`, Probe `web/e2e/system-protocols.spec.ts`. Eine erzeugte Adresse prüft ein Test über die Liste `systemprotokolle` und nimmt sie heraus.
- Abweichung zur Vorlage: Die Fixture hängt an `browser.newContext` statt nur am Standard-Kontext, weil die meisten Specs ihre Seite selbst öffnen; sie reicht Playwright durch (`export *`), damit Specs nur den Importpfad ändern.
- Grenze: `location`-Wechsel fängt nur Chromium (Navigation API). Die datierten Aufnahme-Specs unter `design/` laufen in keiner CI und sind nicht umgestellt.

## 18.12.2026: Nachbesserung zu 2759A4CB / 0C5168EA nach der Abnahme (f-125e322f)

- Entscheidung: „Geteilt“ (fremdes Projekt) hat keine eigene Lösung nötig, die Beschriftung „Mit mir geteilt“ ist unter 640 px wie „Meine Projekte“ ausgeblendet. Neu ist nur der Beleg: E2E „a shared project shows no label cut off either“ (Gastkonto, 320–1280 px) und Bilder `docs/screenshots/2759a4cb-nachbesserung/`.
- Die 78 Belegbilder unter `docs/screenshots/1e22d7e9-nachbesserung/`, die 0874dc6d versehentlich neu geschrieben hatte (Aufnahme-Lauf des E2E), sind auf den Stand vor 0874dc6d zurückgesetzt.
- Grund: Keine zweite Lösung für ein gelöstes Problem; Belege anderer Karten bleiben unverändert.

## 18.12.2026: Aufräumfrist für ungenutzte OAuth-Clients fest im Code (Karte 3CBBE25C)

- Entscheidung: Nie freigegebene, selbst registrierte OAuth-Clients werden nach 7 Tagen gelöscht (`ExpiredCleanup.unusedClientRetention`). `OAUTH_UNUSED_CLIENT_DAYS` gibt es nicht mehr; eine noch gesetzte Variable wird ignoriert (auch `0` = „nie löschen“).
- Grund: Linos Server-Regel „interne Stellschrauben fest im Code“. Die Variable ließ sich im Swarm ohnehin nicht setzen. Ersetzt den früheren Plan, die Frist in die Verwaltung zu nehmen.

## 18.12.2026: Text kürzen mit „…“ nur an einer Stelle (Karte 05A931DF)

- Entscheidung: `String.shortened(_:singleLine:)` in `SharedHelpers.swift` ist die einzige Kürzung mit „…“. `limit` zählt das „…“ mit, Leerraum vor dem „…“ fällt weg, `singleLine` fasst jeden Leerraum samt Umbrüchen zu einem Leerzeichen zusammen. Ein Test (`ShortenedTextTests`) verbietet `prefix(…) + "…"` anderswo.
- Grund: 15 Kopien (die Karte nannte 13) mit zufällig verschiedenen Längen. Sichtbar ändert sich nur: an vier Stellen ein Zeichen kürzer, und wo vorher nur `\n` ersetzt wurde (Push, Tagesbild), fallen nun auch doppelte Leerzeichen weg.

## 18.12.2026: Push für wartende Deploys (Karte 44C2DC50)

- Entscheidung:
  - Die erste Mitteilung läuft unter `agent_reviews` wie die Plan-Freigabe (kein neuer Schalter je Projekt); nur die Erinnerung hat einen eigenen Kontoschalter `deploy_reminder` (Standard an).
  - Die Erinnerungsfrist ist fest 4 Stunden (`PushTriggers.deployReminderDelay`), einstellbar erst, wenn jemand eine andere braucht. Ein Plan verfällt nach 24 Stunden.
  - Empfänger: alle mit Projektrecht `edit` außer der Person, die selbst angefragt hat; Anfragen eines Agenten erreichen auch den Inhaber der Verbindung.
  - Nur APNs (ADR 0021), kein Web-Push. Die Nachricht trägt `kind: comment` ohne Karte, die Apple-App öffnet also das Projekt. Der Direktlink zum Plan in der PWA bleibt `/project/<id>/deploy?target=…&plan=…` („Für dich“, Karte 6F74579B).
- Grund: Es gibt genau einen Mitteilungsweg und keine zweite Freigabe-Einstellung; die Apple-App ist nicht Teil der Karte.

## 18.12.2026: Assistent mit Umschalter API / Runner, Absender sichtbar (Karten C7042994, 152C59C9)

- Entscheidung (Lino 13.12.):
  - Am Eingabefeld des Assistenten wählt man API oder Runner; die Wahl bleibt gespeichert. Das ersetzt die Entscheidung vom 3.12. „Der Assistent läuft nur über den Runner“.
  - Keine fest eingebauten Sperren: Welche Projekte über die API laufen, entscheidet allein der Schalter unter Verwaltung › Claude-API.
  - Jede Antwort zeigt Absender (Farbe, Name, Symbol) und Weg; nie still auf den anderen Weg wechseln.
- Stand: nur Mockup (`design/ux-konzept/chat-absender/`), kein Produktcode. Farben, Wächter-Einordnung, API-Rechte je Konto, Voreinstellung und Geltungsbereich sind Empfehlungen im Review an C7042994 und erst mit Linos Antwort entschieden.
- Grund: Lino will auf einen Blick sehen, wer antwortet, und den Weg selbst wählen.
- Nachtrag 25.12. (f-194d7984): Lino hat das Mockup-Review 78B1B36B am 18.12. angenommen; damit gilt „alles a“ (Auslegung des Brains). `152C59C9` ist gebaut: Wahl je Konto (`PUT /v1/assistant/route`, ohne Wahl Runner), API-Recht je Konto (anfangs nur der älteste Administrator), Projektfreigabe `assistant.projects` und Monatslimit gemeinsam mit dem Karten-Chat, Antworten über die API mit Claude Sonnet 5.6. Über die API geht vom früheren Gesprächsverlauf nur der API-Teil mit, weil eine Runner-Antwort nicht freigegebene Projekte nennen kann. Zunächst nicht übernommen: Monatsverbrauch in der Auswahl und die Sprungtasten „Limit ändern“/„Freigabe öffnen“.
- Nachtrag 26.12. (f-238dbf54): Die offenen Mockup-Teile sind gebaut (Monatsverbrauch in der Auswahl, Datum beim erreichten Limit, „Limit ändern“/„Freigabe öffnen“ nur für Administratoren, „Jetzt über API fragen“). Verbrauch und Limit sehen nur Konten mit API-Recht. „Jetzt über API fragen“ gilt für diese eine Frage, die gespeicherte Wahl bleibt (kein stiller Wechsel). Die Apps haben keine eigene Claude-API-Verwaltung, ihre beiden Tasten öffnen die Seite im Web (jede Funktion nur einmal).
- Nachtrag 26.12. (f-238dbf54), Abweichungen vom Mockup (Tafeln 7 und 9), eigene Entscheidung: Die Verwaltung zeigt keinen Verbrauch je Konto und keine Spalte „Runner“, und am Feld steht nicht „3 von 8 Projekten“. Grund: Die Karte verlangt das nicht, beides braucht neue Serverfelder und eine Aufschlüsselung der Buchungen; der Monatsverbrauch gesamt und die freigegebenen Projekte stehen in der Verwaltung. In den Apps steht der Absender in der Blase (ohne Uhrzeit), eine Zeile nennt jedes Umschalten, und die wartende Frage hat „Zum Projekt-Chat“.
- Nachtrag 26.12. (f-238dbf54): Der Freigabetext rät nicht mehr „Kundenprojekte nicht anhaken“ (Stand 3.12., f-b9ea9a80). Linos Vorgabe vom 13.12. ist neuer: Welche Projekte über die API laufen, entscheidet allein die Person; der Text nennt nur die Folge.

## 18.12.2026: Datei-Kacheln einer Review am Handy knapper (Karte 5E6CA66C, f-9e948ef1; Lino hat die drei Vorschläge an 55D37D41 angenommen)

- Entscheidung (nur PWA, `ReviewFiles.svelte`, gilt überall, wo die Kacheln stehen, nicht nur auf „Für dich“):
  - Vor „Alle n Dateien zeigen“ stehen am Handy (Bildschirm unter 640 px) vier Kacheln **einschließlich** PDF, sonst wie bisher sechs Bilder plus PDF, auch in schmalen Karten am Computer (angenommen war „am Handy“).
  - Zeigen alle Dateien dieselbe Minute, steht die Upload-Zeit einmal neben „Zum Ansehen (n)“ („hochgeladen 14.12., 18:10“, Jahr nur, wenn es nicht das laufende ist); sonst wie bisher je Kachel.
  - Vorschaubilder stehen ganz in der Kachel (`object-contain`); ein Rand darf frei bleiben. Zwei oder weniger Dateien (große Darstellung) bleiben unverändert.
  - Die Apple-App zeigt an Reviews in „Für dich“ keine Datei-Kacheln; dort ändert sich nichts.
- Grund: Lino (18.12., Review FF10BC74): am Handy füllte eine Anfrage mehr als den Bildschirm, die Zeit stand in jeder Kachel, die Schrift in den Bildern war angeschnitten.

## 19.12.2026 – Gemeinsame Test-Fixtures für Python- und Shell-E2E (`86A64122`)

- `scripts/e2e_lib.py` ist der gemeinsame Weg für Konto und Sitzung in wegwerfbaren SQLite- und MariaDB-Testdatenbanken. Szenarien nutzen denselben HTTP-, Prüf- und Standard-OAuth-Code. Spezifische OAuth-Prüfungen in Dot und Onboarding bleiben Teil des jeweiligen Szenarios.
- 23 direkte Konto-Inserts banden die Skripte einzeln an das Schema. Der gemeinsame Helfer schreibt Konto und Sitzung atomar, der CI-Wächter verhindert neue direkte Konto-Inserts außerhalb des Helfers.

## 18.12.2026: Telefon-Warnzeile nur einmal, keine Pfade in Oberflächentexten (Karte 5D150E0E)

- Entscheidung:
  - Warum ein Gespräch nicht geht, steht nur unter dem Knopf in der Seitenleiste („Dir fehlt die Freigabe für Gespräche.“, „Der Server hat keinen Zugang zu OpenAI.“, Monatslimit). An einer Rückfrage erscheint der Knopf nur, wenn ein Gespräch möglich ist, ohne eigene Zeile. **Ersetzt insoweit** „Sichtbare Zustände statt Verstecken … an jeder offenen Rückfrage“ (06.12., Karte 18ADA170); Seitenleiste und Handy-Kopfzeile bleiben immer sichtbar und erklären beim Antippen.
  - Kein Text der PWA nennt einen Pfad im Repository (`docs/…`); Wächter `web/tests/i18nNoRepoPaths.test.ts`.
- Grund: Auf „Für dich“ stand derselbe Knopf mit derselben Warnzeile zweimal; wer nur die App benutzt, hat keine Repository-Dateien.

## 19.12.2026: Gespeicherte Filter kennen Zuständigkeit, Meilenstein und Frist (Karte 88FBA735)

- Entscheidung:
  - `DiscoveryCriteria` trägt `assignee` (`me`, `none`, Konto-ID, sonst Agentenname aus `claim_task`), `milestoneID` und `due` (`overdue`, `today`, `week`, `none`) mit derselben Bedeutung wie der Überblick-Filter (`overviewFilter.ts`); erledigte Karten zählen auch bei `overdue` mit. Kein zweiter Filterweg.
  - Die Tagesgrenzen folgen `timeZone` der Abfrage (REST-Parameter, MCP `run_filter`), ohne Angabe UTC; die PWA schickt die Zone des Geräts.
  - REST lehnt unbekannte Angaben in `criteria` mit `unknown_criteria` ab statt sie still zu verwerfen.
  - PWA: „Gespeichert“ speichert alles, der Satz „Nicht mitgespeichert“ entfällt. Die Suche hat für die drei keine Menüs, zeigt sie als entfernbare Marken („Außerdem eingegrenzt“) und behält sie beim Überschreiben.
- Ersetzt den Punkt „Gespeicherte Filter speichern nur, was `/v1/filters` kennt“ vom 13.12. (CAD98EE8).
- Grund: Ein gespeicherter Filter zeigte sonst mehr Treffer als beim Speichern. Offen: Die Apple-Apps kennen die neuen Felder noch nicht (Rest auf der Karte).

## STATUS.md bleibt kurz (20.12.2026, Karte 94D54719)

- Entscheidung: `docs/STATUS.md` hält nur die jüngsten Einträge (unter 600 Zeilen). Ältere wandern unverändert nach `docs/archiv/STATUS-JJJJ-MM.md`, noch geltende offene Punkte nach `ARBEITSPLAN.md`.
- Grund: Die Datei ist Pflichtlektüre zu Sitzungsbeginn und war auf 4440 Zeilen (900 KB) gewachsen. Die Grenze geht vor der 14-Tage-Regel des Pflegeberichts: Schon die Einträge seit dem 06.12. wären länger als 600 Zeilen.

## 20.12.2026: Projekte „nur lokal“ fürs Sprechen in der Verwaltung (Karte 1645237C)

- Entscheidung:
  - Die Liste ist eine Server-Einstellung `voice.localOnlyProjects` (ADR 0025): Variable vor Datenbank, gesetzte Variable sperrt, ohne Neustart. Ungültige IDs in der Variable sind ein Startfehler wie bei `TODO_ASSISTANT_PROJECTS`.
  - Gewählt wird nach Projektnamen auf der Seite „OpenAI-Stimme“, mit derselben Liste wie beim Assistenten; kein Eingabefeld für IDs.
  - MCP: eigener Scope `admin:write` (nicht `account:write`, das bestehende Verbindungen schon haben). Schützen wirkt sofort, Freigeben bestätigt die Person. Benannt werden nur Projekte der Verbindung.
- Grund: Die Variable war im Swarm nicht setzbar, IDs tippt niemand ab; eine Freigabe an OpenAI darf kein Agent allein auslösen.

## 20.12.2026: Chat-Mitteilungen je Gespräch bündeln (Karte AA4E4FDE)

- Entscheidung: `aps.thread-id` ist bei Chat-Mitteilungen das Gespräch, mit denselben Gesprächen wie im Reiter „Chat“: Karte `task:<Karten-ID>` (Kommentar und @-Erwähnung), Projekt-Chat `chat:<Projekt-ID>`. Alle anderen Mitteilungen (Rückfrage, Review, Plan, Erinnerung, Zuweisung, Deploy, Rollenanfrage) bleiben im Stapel des Projekts.
- Verhältnis zur Projekt-Gruppierung der App: Eine Mitteilung liegt in genau einem Stapel. Die App nimmt die `thread-id` des Servers und fällt nur ohne sie auf das Projekt zurück (`PushGrouping`, Karte DF163B26); Gespräche bekommen also eigene Stapel neben dem Projektstapel, ohne App-Änderung. iOS kann Stapel nicht verschachteln.
- Grund: Konzept 8085EBED §10.10 („Mehrere Nachrichten desselben Gesprächs werden zu einer Mitteilung gebündelt“). Die Projekt-Wahl (ADR 0053) bestimmt weiter, ob gesendet wird; sie hat mit dem Stapeln nichts zu tun.

## 21.12.2026: Handy-Kalender als Tagesansicht, Brain-Knopf nur Symbol, Einstellungen mit einer Liste (Karte 79644CE4)

- Entscheidung (Lino 20.12. an Karte AEA9F3EA, „Ja, alle drei“):
  - Kalender am Handy (unter 640 px): die Ansicht „Woche“ heißt dort „Tag“ und zeigt einen Tag voll breit; die sieben Tage der Woche sind Knöpfe zum Antippen, Zurück/Weiter gehen einen Tag. Der Rechner zeigt unverändert die Woche, „Monat“ bleibt.
  - Kopfzeile am Handy: „Mit dem Brain sprechen“ ist nur noch ein Symbol (Name und Tooltip bleiben; „Mac offline“ als gelber Punkt am Symbol, Screenreader lesen es als Beschreibung vor, der Tooltip nennt den ganzen Satz, und im Gespräch steht der Satz sichtbar). Das ersetzt die zweizeilige Pille aus dem Eintrag vom 07.12.2026; „Assistent“ behält das Wort.
  - Einstellungen am Rechner (ab 1024 px): nur die linke Liste; die Abschnitte der offenen Seite stehen als Unterpunkte darunter (`settings-sub-*`), die Sprungzeile (`settings-jump`) gibt es nur am Handy.
- Grund: Am Handy waren nur Mo–Do sichtbar und Termine abgeschnitten, die Pille brach um, am Rechner standen zwei Auswahllisten übereinander.
- Nachweis: `web/e2e/phone-calendar.spec.ts`.

## 22.12.2026: Plätze stehen oben in „Jetzt“, „Jetzt“ ist fester Eintrag der Navigation (Karte DF6045E5)

- Entscheidung (Lino 5.12.):
  - „Jetzt“ zeigt oben die Plätze, darunter den bisherigen Inhalt. Eine eigene Seite „Plätze“ gibt es nicht mehr; `/seats` führt auf `/now`.
  - Hauptnavigation: Für dich · Jetzt · Aufgaben · Projekte · Suche (Seitenleiste und Tableiste). Ergänzt „UX-Umbau Schritt 3“.
  - Die Zeile „Jetzt · n warten auf dich“ auf „Für dich“ entfällt (zweiter Weg zum selben Ziel). Das ersetzt „Die Zeile ‚Jetzt‘ bleibt“ (07.12., Frage 013114EF) und die Zähl-Entscheidung zu dieser Zeile; die Zahl steht an „Für dich“ in der Navigation. Zurücknehmbar, falls Lino die Zeile behalten will.
  - Eigene Platz-Kacheln zeigen wieder, woran der Platz arbeitet (Projekt, Karte mit Link) und die Marken wie „Konto #4“; interne Auftragsnummern (`f-…`) werden dort nicht gezeigt. Das übrige Lagebild (Einschätzung, Rückfrage, Verlauf, Fristen) bleibt in der Pipeline (12.12.).
- Grund: Linos Wunsch zur Karte („wer woran arbeitet, mit Link zur Karte“, „Jetzt wieder in die Seitenleiste“); Regel „jede Funktion genau einmal“ (18.12.).
- Nachweis: `web/e2e/now-seats.spec.ts`, Bilder `docs/screenshots/now-seats/`.

## 22.12.2026: Übersicht mit Widgets, Konzept (Karte 6D4BB1C9)

- Bestätigt (Lino 22.12.2026, `docs/konzepte/dashboard-widgets.md`, alle drei Empfehlungen): Übersicht ist die Startseite und ersetzt den kontoweiten „Überblick“; „Für dich“ bleibt eigene Seite; das Board über alle Projekte entfällt (Board je Projekt); „im Plan“ kommt aus Aufgaben- und Meilensteinterminen.
- Technisch entschieden: Zahlen als `summary.dashboard` in `get_command_center` (kein eigenes Werkzeug); Auslastung aus `get_seats` und `get_system_status`; Anordnung im vorhandenen Einstellungsdokument je Konto (Vorarbeit `75aeebd2`); Pfeile statt Ziehen im ersten Wurf.
- Grund: jede Funktion genau einmal (Oberfläche und MCP), keine neue Tabelle, keine zweite Seite.
- Beim Bau (22.12.2026): Der Zahlenblock kommt nur auf Anfrage (`dashboard: true`, `timeZone`), damit Agenten ihn nicht bei jedem Aufruf bezahlen.
- Beim Bau: Widgets haben keine Anlegen-Knöpfe und keine Links auf andere Seiten (Abnahme f-7df068aa: doppelte Knöpfe); nur Zeilen öffnen Karte oder Projekt.
- Beim Bau: Die Lage-Zeile (Ampeln, Konten, Codex, Speicher) ist unverändert Teil des Widgets „Auslastung“, damit beim Ersetzen nichts verloren geht.
- Folge: Sammelfreigabe von Reviews gibt es jetzt nur noch im Überblick eines Projekts, nicht mehr über alle Projekte.
- Abgleich UX-Umbau (22.12.2026): Von `24840C75`, `733F32EF`, `CA6A7FE4`, `3FA84340`, `EDFD397E` ist nur `CA6A7FE4` (Einstellungen) gebaut; dort ändert die Übersicht nichts. Die anderen vier stehen seit 07.12. auf „blockiert“ und haben keinen Commit, es baut also keine Seite parallel um. UX-Schritt 4 („Für dich als Zentrale“) führt den „Überblick“ nicht mehr mit: der ist jetzt die Startseite. UX-Schritt 5 (Projektkopf) findet den Projekt-Überblick unverändert vor.

## 22.12.2026: Übersicht im v2-Design (Karte 6D4BB1C9, f-5a71eaa0)

- Vorlage v2 (`v2-overview-*.png`), gebaut nur aus Katalogbausteinen; neu im Katalog ist der Ring (`ui/dial`). Die Punktschrift und `DotMeter` sind aus der Übersicht entfernt.
- Grafik „erledigte Aufgaben“: neues Feld `summary.dashboard.donePerDay` (365 Tage). Tag einer erledigten Aufgabe = letzter Statuswechsel, ohne Eintrag die letzte Änderung. Grund: ein Erledigt-Datum gibt es nicht, und eine neue Spalte hätte eine Migration gebraucht.
- Abweichungen von der Vorlage, weil Funktion oder Daten fehlen: keine geplanten Punkte in der Zukunft und keine roten Verspätungs-Punkte in der Grafik (überfällige stehen als Zahl daneben); kein Widget „Für dich“ (eigene Seite, jede Funktion genau einmal); kein „Neue Aufgabe“-Knopf im Kopf (bestätigt: Widgets ohne Anlegen-Knöpfe).
- Standardanordnung folgt der Vorlage: Grafik groß, darunter Projekte und „Als Nächstes fertig“. Gespeicherte Anordnungen bleiben.
- 24.12.2026 (f-41fcbef6): Der Kasten „Erledigte Aufgaben“ ohne jede Aufgabe sagt „Noch nichts erledigt.“ (vorher „Keine offenen Aufgaben.“). Grund: Abnahme f-5a71eaa0, Befund 2: Text passend zur Überschrift und zum Kopf „Noch keine Aufgaben“.
- 24.12.2026: Die Handy-Leiste bleibt wie in `main` (Sprechtaste im Tagesstreifen, vier Bereiche und Suche). Grund: Lino 23.12. 22:18, Rückfrage D20A6A81: „Die heutige Leiste behalten (Empfehlung: luftiger, Übersicht und Suche passen beide)“; der Vorschlag mit der Sprechtaste in der Mitte ist verworfen.

## 22.12.2026: Logo B2 eingebaut, kleine Icons B (Karte AB57FEDE)

- Lino (Frage `32392F67`): „Ja B2 aber B wenn das Icon niedrig aufgelöst ist“.
- Grenze: Icons bis 64 px zeigen B (5 × 5, eine Reihe), größere B2. Grund: darunter verschwimmt das 10er-Raster.
- Apple: Asset-Katalog mit eigenem Bild je Größe statt Icon-Composer-Paket. Grund: `.icon` kennt nur eine Zeichnung für alle Größen. Preis: kein geschichteter Liquid-Glass-Effekt.
- PWA-Installationsicons nutzen die helle Fassung (kein Hell/Dunkel im Manifest); Favicon und Logo folgen dem Farbschema.
- Die Quellen des Icons „Bausteine“ (26.11.) sind entfernt, sie stehen in der Git-Historie.
- Nachtrag 23.12.2026 (Karte C4A27C46): Seitenleiste und Handy-Kopf zeigen B2 (`logo.svg`), obwohl sie kleiner als 64 px sind. Grund: Lino „immer noch das falsche Icon in der PWA“; auf hochauflösenden Bildschirmen ist das Raster scharf. Das Browser-Tab (`favicon.svg`, `favicon.ico`) bleibt bei B.
- Nachtrag 24.12.2026 (Karte 37259666): Haken-Spitze im neuen App-Orange mit P3 (hell und dunkel gleich), helle Fassung hellgrau (`#E9EAED`, blasse Punkte `#B9BBC0`). Grund: Lino 24.12. („neue Orange“, „hellen grau statt Creme“). Werte: `design/icon/README.md`.
- Technisch entschieden (24.12.2026): alle PNG, auch die der PWA, liegen in Display P3 mit eingebettetem Profil; das Anmelde-Logo der App ist PNG (1x–3x) statt SVG. Grund: Xcodes SVG-Import kennt keine P3-Farben, und `withIccProfile` von sharp würde das Orange auf sRGB stutzen (darum eigener `iCCP`-Block).

## 22.12.2026: Logo, vier Punkt-Haken zur Wahl (Karte AB57FEDE)

- Vorschlag, noch nicht gewählt (`design/icon/drafts-2026-12-22/`): A Haken aus Punkten, B Punktraster (beide aus 6D4BB1C9), neu C wachsender Haken und D zwei Punkte dicker Haken.
- Akzent im Vorschlag Orange, dazu Sonnengelb und Grün; Blau (bisheriger Vorschlag) entfällt im Logo.
- Kleine Größen sind eigene Zeichnungen mit 4 bis 5 Punkten, der Akzentpunkt bleibt.
- Grund: Linos Wunsch ohne Standard-KI-Farben (Blau/Violett); Kommentar 3F3DEAE0 verlangt Punkte, wählbaren Akzent und eigene kleine Fassungen.
- Nachtrag 22.12. (Antwort Lino auf Frage 0E838879): weiter mit B, aber mit zweiter Punktreihe (B2). Zweite Reihe liegt unter dem Haken, Raster und Akzent wie B. Bestätigung von B2 offen.

## 22.12.2026: Gestaltung der ganzen App, Grundlage (Karte „Gestaltung der ganzen App“, f-7e01a5b0)

- Die Grundlage ersetzt die Werte hinter den vorhandenen Komponentennamen (`--background`, `--card`, …) durch eigene Tokens, statt Seiten einzeln umzubauen. Grund: alle Bereiche bekommen Farben und Schrift sofort, die Unterkarten ändern nur noch Aufteilung und Bausteine. Regeln: `docs/GESTALTUNG.md`.
- Aus Entwurf `b6f8f6ce` kommen nur die Zielbilder für Board, Karte, Einstellungen und Menü nach `main`. Weggelassen: Bilder der Vorlagen (`quellen/`, fremdes Material in einem öffentlichen Repository), Übersichts-Teil (ersetzt durch `docs/konzepte/dashboard-widgets.md`), Logo (eigener Auftrag), PDFs und Vorarbeit `75aeebd2` (übernimmt der Bau der Übersicht).
- Schrift Geist, Geist Mono, Doto (Linos Auftrag vom 22.12. 09:36, Gestaltung aus `b6f8f6ce`); Mullion wird nicht gekauft, weil nichts daraus verwendet wird.
- Farbwerte weichen an drei Stellen vom Entwurf ab (`text-3`, `ok`, `warn`, `bad` etwas kräftiger), damit 4,5:1 auf allen Flächen gilt, auch auf Überfahr-Flächen (`web/tests/design-tokens.test.ts`).
- Fließtext bleibt bei 15 px (Entwurf 14 px): keine Umbrüche auf allen Seiten auf einmal; die Unterkarten entscheiden je Bereich.

## 22.12.2026: Prioliste der Projekte, erst Konzept (Karte 2A74BB01)

- Stand: **Vorschlag, von Lino noch nicht entschieden.** `docs/konzepte/projekt-prioliste.md` empfiehlt: eine Vorrangliste je Konto auf „Projekte“ mit vier Abschnitten, Todolino als einzige Quelle; Verschieben per MCP nur mit eigener Berechtigung `priorities:write`. Vier offene Fragen stehen am Ende des Konzepts.
- Entschieden (Bau-Session): Mockups im Repository zeigen Beispielnamen. Grund: Das Repository ist öffentlich, Projekt- und Kundennamen samt Rangfolge gehören nicht hinein. Die Fassung mit echten Namen geht nur an die Karte.
- 25.12.2026 (f-d01958b5): Die heutige Stufe 3 bekommt keinen fünften Abschnitt; im Startbestand kommt sie unter „Wichtig“, ihre Wartezeit (48 h) bleibt als Betriebsangabe. Grund: Die vier Abschnitte sind Frage 2 an Lino, ein fünfter nur für den Übertrag wäre eine zweite Skala.
- 01.01.2027 (f-1eac1139): Beim Wechsel des Abschnitts nennt die Meldung den Abschnitt, nicht nur den Platz. Leere Abschnitte bleiben sichtbar und nehmen Pfeile und Ziehen an. Beim Ziehen rollt die Liste am Rand mit; kein drittes Bedienmittel für weite Sprünge. Grund: Abnahme M3/M6; die Karte verlangt Ziehen und Knöpfe, jede Funktion gibt es einmal.
- 01.01.2027 (f-1eac1139): Konzeptbilder entstehen aus der echten App (`mockup.svelte` ersetzt für einen lokalen Build die Seite „Projekte“, frisches Backend, erfundene Daten). Grund: Handgemaltes HTML zeigte nach dem Designwechsel das falsche Aussehen.
- 01.01.2027 (f-1eac1139): Der Verlauf unter der Liste heißt „Verlauf der Reihenfolge“, damit er nicht mit der Karte „Zuletzt“ verwechselt wird. Das PDF zeigt eine Auswahl großer Bilder (höchstens 10 Seiten, Entscheidungen vorn); alle Bilder gibt es einzeln an der Karte.

## 01.01.2027: Vorrangliste gebaut (Karte 3A730C9E, f-a143bf8d)

- Lino hat das Konzept am 1.1. angenommen (Review 0484DF5B): Seitenleiste folgt der Liste, vier Abschnitte, eigene Liste je Konto, Unterprojekte wie das Oberprojekt.
- Nummern laufen durch alle Abschnitte (1 bis n), wie in den Konzeptbildern. Unterprojekte ohne eigenen Platz teilen die Nummer des Oberprojekts.
- Dritte Spalte `priority_parent_id`: Wird ein Projekt woanders eingehängt, zählt es wieder wie das neue Oberprojekt. Grund: sonst behielte ein verschobenes Projekt still seinen alten Platz.
- `group: null` gibt den eigenen Platz zurück (Unterprojekt: wie Oberprojekt, sonst Ende von „Nebenbei“). Grund: „eigenen Platz geben“ braucht einen Rückweg.
- `position` der Geschwister wird beim Verschieben mitgeschrieben. Grund: Die Apple-App und alte Clients sortieren danach; so folgen sie ohne Update.
- Runner-Aufträge bekommen `priorities:write` nicht. Grund: Ein Auftrag soll nicht ändern, was als Nächstes bearbeitet wird.
- Den Verlauf zeigt nur die Web-App (kein MCP-Werkzeug), wie im Konzept. Der Startbestand aus `BRIEFING.md` wird nicht per Migration eingetragen (öffentliches Repository), sondern nach dem Deploy in der Liste oder per MCP.
- 01.01.2027: Sieht eine beschränkte Verbindung ein Unterprojekt, aber nicht dessen Oberprojekt, nennt sie trotzdem die geerbte Gruppe. Grund: Es ist der wirksame Vorrang, nach dem gearbeitet wird; Name und Platzzahl verborgener Projekte bleiben unsichtbar.

## 23.12.2026: PWA liest Kartenlisten schlank (Karte 39D94974, f-8c147932)

- Die Kartenliste des Kontos lädt ohne Beschreibungen und nur mit den 200 zuletzt geänderten erledigten Karten. Grund: Sie wird bei jedem Öffnen und bei jeder Änderung gelesen und war mit 2600 Karten 3,9 MB groß. Wer alle erledigten Karten braucht (Fortschritt unter „Projekte“, Suche), liest sie selbst.
- Das Projektboard kommt ohne Beschreibungen; die Vorschau nimmt sie aus der Kartenliste des Projekts, die dieselbe Seite ohnehin liest.
- Eine Planungsliste, die höchstens 500 ms vor der Kartenliste angefragt wurde, gilt als derselbe Lesevorgang und wird nicht noch einmal geholt, außer es gab dazwischen eine eigene Änderung.
- Solange die Startseite offen ist, liest sie die Kennzahlen auch für die Seitenleiste; „Neu laden“ löst dort das Lesen der Startseite aus.

## 23.12.2026: „Aufgaben“ fragt die Datenbank nicht mehr je Karte (Karte 39D94974, f-8c147932)

- `today`, `upcoming`, `up-next` und `board` (REST und MCP) lesen Termine und Abhängigkeiten gebündelt; die Fälligkeit filtert die Datenbank. Grund: rund 1000 Einzelabfragen bei 2600 Karten, live 8,9 bis 11,2 s für „Heute“. Inhalt und Reihenfolge bleiben gleich, das prüft ein Test gegen die alte Einzelabfrage.
- Termine werden über das Projekt der Karte gelesen, nicht über Listen von Karten-IDs und nicht über den Status. Grund: eine Abfrage statt vieler Abschnitte, und eine Karte, die zwischen den beiden Lesevorgängen erledigt wird, verliert ihren Termin nicht.
- `PlanningQueryCountTests` verlangt für `today`, `upcoming`, `up-next`, `board`, `now` und `feed` dieselbe Abfragezahl bei 35 und 175 Karten.

## 23.12.2026: Auch das Holen ohne GitHub-App startet vom zuletzt hochgeladenen Stand (Karte C9EAE63B)

- Entscheidung: `pull_server_changes` und `POST .../pull` nennen `startCommits`; die älteste gemeinsame Basis bildet, wer den Branch anlegt (`scripts/deploy-pull-apply.py`, sonst der Agent von Hand). Auswahl der Commits wie beim Pull Request (eine Funktion). `baseCommit` bleibt der verglichene Stand.
- Grund: Ohne GitHub-App kennt der Server die Git-Geschichte nicht, das lokale Repository schon.
- Entscheidung: Fehlt ein genannter Commit in einem flachen Klon, verweigert das Skript (statt still von der Spitze zu starten).

## 22.12.2026: Holen startet vom zuletzt hochgeladenen Stand und wartet nie auf das Hochladen (Karte E5A5DEC2)

- **Basis des Pull Requests:** Der Branch `server/*` setzt auf dem Stand auf, den Todolino zuletzt für die geholten Dateien hochgeladen hat, nicht auf der Spitze von `main`. Git führt dann drei Stände zusammen: Neuere, noch nicht hochgeladene Änderungen in `main` bleiben erhalten oder erscheinen als Konflikt. Sie werden nie still zurückgesetzt.
- **Ein Weg für alle:** Die Regel steckt im Server und gilt für PWA, Sperrkasten und MCP `open_server_changes_pr`. Ein mitgegebenes `baseCommit` bestimmt nur noch den Vergleichsinhalt (Abschnitte), nicht den Start des Branches.
- **Ohne bekannten Upload** (nie hochgeladen, anderer Server, Stand nicht mehr in `main`) bleibt es bei der Spitze von `main`; der Commit nennt diese Dateien mit dem Hinweis, sie vor dem Zusammenführen zu prüfen.
- **Grenze:** Teil-Uploads, die vor dieser Änderung liefen, sind nicht als Teil-Upload gekennzeichnet.
- **Holen vor Hochladen:** Bei gemischter Auswahl öffnet die PWA zuerst den Pull Request. Das Hochladen bleibt eine eigene Rückfrage; Schließen oder Fehlschlag ändert am Pull Request nichts.
- **Holen ohne GitHub-App:** seit C9EAE63B (unten) gilt dieselbe Regel.

## 22.12.2026: Überfahren nutzt überall die Fläche `hover` (Karte 2BBC71DF)

- Entscheidung: Jeder Überfahr- und Aufgeklappt-Zustand nutzt `bg-accent` (Token `hover`), nie `bg-muted`; `muted` ist die abgesenkte Fläche und auch die der Seitenleiste. Hell ist `hover` dafür etwas dunkler (`#e3e5ea`); `web/tests/design-tokens.test.ts` verlangt einen sichtbaren Abstand zu `panel`, `raised` und `sunken`.
- Grund: Linos Meldung vom 22.12., der Überfahr-Effekt in der Seitenleiste fehlte.

## 22.12.2026: Eine „erledigt“-Zeile je erledigter Karte im PWA-Projekt-Chat (Karte 6CE66748)

- Entscheidung: `timeline` in `web/src/lib/chat.ts` zeigt „hat die Karte erledigt“ nur am neuesten Statuswechsel einer jetzt erledigten Karte (Zeitpunkt, bei Gleichstand Folgenummer), wie `ChatEvents.timeline` der Apple-App. Keine Serveränderung, kein neuer Speicher.
- Grund: Übernehmen, Review und Annehmen schreiben je einen Statuswechsel (Abnahme f-d2bc91db, Befund 5). Eine wieder geöffnete und erneut erledigte Karte hat ebenfalls genau eine Zeile.

## 22.12.2026: Seitenleiste in Geräteform, schwebend (Karte 2BBC71DF)

Vorgabe Lino (HITL 16:13/16:16): v2-Form (Geräteleiste und Tafel), eigene Umsetzung, Punkte bleiben. Eigene Entscheidungen beim Bau: Die Sprechtaste folgt der wählbaren Akzentfarbe (Vorlage: Orange). Die Flächen sind deckend wie in der Vorlage v2, nicht durchscheinend; „Transparenz reduzieren“ braucht darum keine Sonderform. Die Tagesanzeige ist reine Anzeige (kein Zeiger, kein Fokus) und zählt offene, heute fällige samt überfälliger Aufgaben plus die erledigten mit Fälligkeit heute; überfällige, die heute erledigt wurden, zählen mit (Aufgaben tragen keinen Erledigt-Zeitpunkt, darum gilt die letzte Änderung). Einstellungen und Konto liegen nur auf der Taste der Geräteleiste; der Name oben in der Tafel ist Anzeige. Keine Doto-Schrift in neuen Teilen. Das Handy bleibt bis zu Linos Entscheidung unverändert.

## 25.12.2026: Geräteleiste wählbar (Karte A7041CE6) und Suche direkt im Feld (Karte 17D0D217)

Vorgabe Lino: Entwürfe „Ja bau das so.“ Ersetzt aus dem Eintrag vom 22.12. „Die Tagesanzeige ist reine Anzeige (kein Zeiger, kein Fokus)“ für den Rechner; am Handy bleibt sie so. Eigene Entscheidungen beim Bau:

- Gezählt werden nur die eigenen gemeldeten Plätze, nicht geteilte Plätze anderer. Grund: Die Summe soll der Kopfzeile von „Jetzt“ entsprechen.
- Ein belegter Platz ohne Einschätzung zählt als „arbeitet“, „wartet grundlos“ als „wartet“. Gesperrte Plätze sind blass wie freie, Tooltip und Vorlesetext nennen sie getrennt. Grund: Der Entwurf kennt vier Farben; „frei“ darf keine gesperrten mitzählen.
- Die Wahl steht in den Kontoeinstellungen als `rail.gauge` (MCP: `update_settings {railGauge}`). Die PWA schickt den Abschnitt nur, wenn hier gewählt wurde; so überschreibt eine Farbschema-Änderung keine Wahl von einem anderen Rechner.
- Suchfeld: Treffer kommen aus `/v1/search` wie auf der Suchseite (auch Fundstellen in Beschreibung und Projektname); fett ist nur eine Fundstelle im Titel. Kurz-IDs sucht weiter nur die Suchseite, das Feld sagt das.
- ⌘K springt ins Feld; ohne Seitenleiste (Handy) öffnet es weiter die Suchseite.
- 28.12.: Punkte und Striche nutzen die Markenfarbe (`--ok-fill`), die markierte Zeile den Menü-Hover der App, der Punkt „offen“ die ruhige Textfarbe zu 45 %. Grund: Das entspricht dem Entwurf ohne neue Farbwerte.
- 28.12.: Die gemeinsame Plätze-Abfrage wird verworfen, sobald niemand sie mehr liest. Grund: Eine hängende Abfrage blieb sonst für immer stehen, auch über einen Kontowechsel.
- 28.12.: Die Tests `rail-gauge` und `sidebar-search` laufen in der vollen CI gegen das gebaute Backend (Job „Backend E2E“). Grund: Sie brauchen das neue Feld `rail.gauge`.

## 29.12.2026: Breite der Seitenleiste veränderbar (Karte 857461E8, f-99202a2c)

Vorgabe Lino (Kartentitel 28.12.): In der PWA lässt sich die Breite der Seitenleiste verändern. Die schwebende Form bleibt. Eigene Entscheidungen beim Bau:

- **Nur die Tafel mit den Projekten wird breiter oder schmaler**, die Geräteleiste bleibt. Grund: ihre Tasten haben feste Maße.
- **200 bis 420 px; Standard unverändert** (216 px, ab 1280 px Fensterbreite 236 px). Die Seite daneben behält mindestens 420 px, auch neben dem offenen Assistenten; am Tablet quer und hoch endet das Ziehen darum früher (834 px: 334 px).
- **Gerätelokal** (`todo.sidebarWidth`), wie „eingeklappt“; nicht in den Kontoeinstellungen und nicht über MCP. Grund: die passende Breite hängt am Bildschirm. Ein schmales Fenster kürzt nur die Anzeige, die gewählte Breite bleibt gespeichert.
- **Bedienung:** Rand ziehen (Maus, Finger, Stift), Pfeiltasten in 16-px-Schritten, Pos1/Ende an die Grenzen, Doppelklick oder Eingabetaste setzt auf Standard. Neuer Baustein `ui/resize-handle`.
- **Seitenkopf:** die Aktionen dürfen umbrechen (`max-w-full`), sonst ragten die Tasten der Zeitleiste neben der breiten Leiste aus der Seite.
- **Bestand:** ersetzt am 24.12. („Seitenleiste am Tablet: … Breite bleibt“) nur die Unveränderlichkeit; der Standard bleibt.

## Regelwerk in Todolino: Konzeptentscheidungen (05.12.2026, Karte 3C7CD471)

Konzept `docs/konzept-regelwerk.md`, noch nicht gebaut; F1–F7 darin entscheidet Lino.

- Entscheidung: Regeln hängen an einem Projekt und gelten im Teilbaum; Aufstieg wie bei Freigaben (ADR 0005), Speicherung mit `revision` und Verlauf wie Pipeline-Einstellungen. `inherits=false` beendet die Regeln nicht.
- Grund: Kein Einstellungswert vererbt sich heute; so entsteht kein zweites Baum- oder Speichermuster. Der Freigabeschalter regelt Sichtbarkeit, nicht Geltung.
- Entscheidung: Ein MCP-Lesewerkzeug `get_project_rules`; Prüflogik bleibt im Skript, das Skript meldet sich als eigene Nur-Lese-Verbindung an und hält einen datierten Zwischenspeicher.
- Grund: Regeltexte vom Server werden nie ausgeführt; der geprüfte Agent kann seine Regel nicht ändern.

- Nachtrag 22.12.2026: Lino hat das Konzept-Review `D0511D7D` angenommen, ohne zwischen Variante A und B zu wählen; gebaut wird Variante A (Reiter „Regeln“, Empfehlung). Grund: angenommene Empfehlung, keine zweite Lösung.

## 22.12.2026: Neues Design v2, Grundlage und Komponentenkatalog (Karte 9C1AE0C6, f-7c821217)

- Optik v2 „Punkte und Gerät“ mit den Bewegungswerten aus `motion.html`; Doto entfällt. Grund: Linos Auftrag 22.12. 17:24.
- Komponentenkatalog in `web/src/lib/components/ui/` nach dem Prinzip von shadcn, Katalogseite `/catalog` nur im Entwicklungsserver. Grund: Lino 22.12. 17:26, einheitlich und wiederverwendbar.
- Haupttaste wie in v2 hell/dunkel statt Akzentfarbe; der Konto-Akzent bleibt für Verweise, Auswahlmarken und Fokus. Grund: die bestätigte Vorlage; in einer Stelle änderbar (`ui/button`).
- Menüzeile, Dialog und leerer Zustand bleiben vorerst in `components/app/` und werden über `ui/` weitergereicht. Grund: ihre Nutzer gehören teils dem parallelen Seitenleisten-Auftrag (f-111eef72).
- Bildvergleich der Katalogseite läuft gegen den Entwicklungsserver (eigener CI-Job im Playwright-Container), nicht gegen das Backend-Image; dort gibt es die Seite nicht.

## 22.12.2026: Board im v2-Design (Karte 9E99565E)

Teilweise ersetzt durch „23.12.2026: Board und Rahmen nach dem Entwurf (Karte 3B035C44, f-df12ddf4)“ weiter unten: Projektkopf und Umschalter, der fehlende Knopf „Neue Aufgabe“ und die Angaben auf der Kartenvorderseite (Nummer, „erstellt/geändert“, Uhrzeit) gelten so nicht mehr. Bei Widerspruch zählt der spätere Abschnitt.

- Kopf, Reiter und Ansichtswechsel der Projektseite kommen aus Karte BAF8C338 (Abschnitt „Projektkopf“): der Umschalter steht neben den Reitern. Die Board-Karte baut keinen eigenen Kopf.
- Der Umschalter erscheint nur beim Reiter „Aufgaben“; die Übersicht hat ihren eigenen (Kanban/Liste), zwei übereinander wären verwirrend.
- „Überfällig“ steht als Wort mit Warnzeichen auf der Karte, nie nur als rote Farbe (Vorgabe Ampelfarben 22.12. 20:58). Die Farbwerte dazu (Akzent `#ff4f1f`, Ampel) kommen mit dem Übersicht-Auftrag über `tokens.css`; das Board nutzt nur die Tokens.
- Abweichung von der Vorlage: kein eigener Knopf „+ Neue Aufgabe“ im Kopf. Grund: Anlegen gibt es schon in der Seitenleiste („Aufgabe erstellen“, am Handy „+“); jede Aktion genau einmal.
- Striche, „Frage beantworten“ und die Zeile „… Frage an dich“ kommen aus der vorhandenen Kommandozentrale (`/v1/command-center`, `view=list`), erst nach dem ersten Inhalt gelesen. Keine Serveränderung.
- Nachtrag nach der Abnahme (23.12.): Die Karte zeigt das Fälligkeitsdatum ohne nahes Jahr, aber mit Uhrzeit („28. Dez., 14:00“): Am Handy und Tablet gibt es kein Überfahren (Abnahme-Befund B10). Das ersetzt die reine Kurzform der Vorlage („2. Jan.“); Neben den Strichen stehen Tag und Uhrzeit untereinander, damit beides in eine Zeile passt; auf sehr schmalen Karten (Tablet) rutschen die Striche darunter. Die Schnelleingabe heißt auf dem Board „Neue Aufgabe“, damit sie am Tablet nicht abgeschnitten wird.
- Das erhabene Gehäuse um den Seiteninhalt aus der Vorlage ist nicht Teil dieser Karte: Es umschließt alle Seiten und gehört zum gemeinsamen Grundgerüst (wie die Punkteschrift Doto, Kartenkommentar 22.12. 22:36). Im Board nachgebaut entstünde es doppelt.
- Nachtrag 25.12. (Karte 2B6D4637): Das Gehäuse ist seit 3B035C44 (`af971d56`, `.page-body` in `routes/layout.css`) gebaut und gilt für alle Seiten ab 768 px; am Handy ist der ganze Bildschirm das Gehäuse. Es kommt keine zweite Fläche dazu.
- Karten behalten alles Vorhandene (ID, Zuständige, Fälligkeit mit Uhrzeit, Labels, „erstellt/geändert“, Menü), auch wo die Vorlage weniger zeigt. Grund: „alle vorhandenen Funktionen bleiben“.
- Farben bleiben in `tokens.css` unangetastet; Hellgrau kommt mit dem Übersicht-Auftrag (Karte 6D4BB1C9).

## 22.12.2026: Projektkopf, Projekt-Chat und Assistent im neuen Design (Karte BAF8C338)

- Liste, Board und Graph sind ein Umschalter im Projektkopf und stehen nicht mehr im Menü „Anzeige“ (jede Funktion genau einmal). Grund: Vorlage v2 zeigt den Umschalter neben dem Projektnamen.
- Kein eigener Knopf „Neue Aufgabe“ im Kopf, obwohl die Vorlage ihn zeigt: Anlegen gibt es schon (Kopfzeile „+“, Schnellzeile in Liste und Board). Grund: nichts doppelt.
- Über dem Namen steht der Stand („2 von 5 Aufgaben erledigt“) und, was auf die Person wartet (dieselbe Zahl wie die Marke in der Seitenleiste).
- Status als Ampel: Gelb für „wartet auf dich“ (offene Frage, Vorschlag des Assistenten), Rot für Fehler. In diesen Dateien keine Schrift in der Akzentfarbe (Prüfung in `web/tests/catalog-rules.test.ts`).
- Reiter im Projekt bleiben echte Reiter (`role="tab"`, Zähler „n neu“): aus der Katalog-Taste in einer Mulde gebaut, weil der Katalog-Umschalter beides nicht kann.

## 22.12.2026: Einstellungen und Zugriff auf Katalog-Bausteinen (Karte D4415A81)

- Entscheidung: Die Seiten nutzen Katalog-Bausteine und die Flächen `surface-module`/`surface-well`; die offene Seite der Liste ist eine erhabene Fläche, Abschnittsbeschriftungen sind `label-mono`, Verweise stehen in Textfarbe (kein Orange als kleine Schrift). Person/Team beim Übertragen ist ein `Segmented`, die Kosten des Assistenten sind `Ticks`.
- `ProjectSelectionPicker` behält seine zwei nativen Auswahlpunkte und steht nicht in `REBUILT`: Dem Katalog fehlt ein Auswahlpunkt; Schalter kommen aus `ui/switch`.
- Grund: `tokens.css`, `motion.css`, `components/ui/` und `app/Panel` ändert nur die Katalog-Sitzung; `AppearanceSettings` folgt nach dem Merge des Übersicht-Branches (Auftrag).

## 22.12.2026: Geöffnete Karte im Design v2 (Karte 34E75D5A, f-fbca1082)

- Entscheidung: Die Reiter der Karte sind Katalog-Tasten mit `role="tab"` in einer Mulde; die gewählte Taste ist erhaben. Grund: Der Katalog hat noch keinen Reiter-Baustein, und `Segmented` trägt je Auswahl keine Prüfkennung.
- Entscheidung: Eigene Beiträge der Unterhaltung sind wie die Haupttaste schwarz bzw. weiß, nicht in der Akzentfarbe. Grund: HITL 22.12. 20:58, Akzent nicht als kleiner Text auf Hell, Haupttasten schwarz/weiß.
- Entscheidung: Der Status der Karte steht als Wort mit Ampelpunkt da. Grund: HITL 20:58, nie Farbe allein.

## 22.12.2026: Listen, Projekte, Suche und Eingang im Design v2 (Karte EFFE3B3A, f-93ee7811)

- Die Seiten `TasksView`, `PlanningView`, `InboxView`, `ProjectsView` und `SearchView` nehmen nur Bausteine aus dem Katalog und stehen in `REBUILT`. Aufgabenzeilen (`TaskLine`), Seitenkopf und Projektbaum gehören dem Katalog bzw. mehreren Seiten und bleiben dort.
- Die Abschnitte Heute, Anstehend, Als Nächstes, Eingang sind Katalogtasten in einer Mulde statt `Segmented`. Grund: `Segmented` kennt keine Reiter-Rolle und keine Zähler; beides sollte nicht wegfallen. Liste/Kalender nutzt `Segmented`.
- „Zuletzt“ auf der Projektseite zeigt je Projekt „x von y erledigt“ mit Strichen, wie die Projektliste der Vorlage. Grund: Vorlage v3; gezählt werden die Aufgaben des Projekts selbst, ohne Unterprojekte.
- Der Kalender (`CalendarView`) ist noch nicht umgebaut. Grund: eigener Umfang, ein paralleler Zweig arbeitet am Handy-Kalender.

## 22.12.2026: Hellgrau als Standard-Hell

- Bestätigt (Lino 22.12.2026): Hellgrau ist das Standard-Hell, die bisherigen Creme-Werte sind ein zusätzliches Design. Auswahl an der vorhandenen Stelle: Automatisch, Hellgrau, Creme, Dunkel.
- Technisch entschieden: `colorScheme` bekommt den Wert `cream` (Kontoeinstellung, REST und MCP); `light` bedeutet ab jetzt Hellgrau, wer „Hell“ gewählt hatte, bekommt es ohne Umstellung.
- Blasser Text ist dunkler als im Entwurf (`#505359` statt `#5a5d64`): auf dem Grau erreichte der Entwurf nur 4,31:1.

## 23.12.2026: Abnahme-Befunde zu den v2-Seiten (Karte 6C4D0654, f-72ded959)

- Fluss-Ansicht: „Wartet auf dich“ ist signalgelb, nicht Akzent; der Filterknopf „Wartet auf mich“ behält den Akzent, weil er eine Auswahl ist. Grund: Ampel-Vorgabe Lino 22.12. 20:58.
- „Jetzt“: „läuft“ im Projektkopf gelb, „wartet“ als Signal-Zähler. Grund: der Akzent liest sich dort wie ein Fehler.
- „Gesperrt“ hat ein eigenes Zeichen (Verbotsschild) statt des Zeichens von „Belegt“. Grund: Status nie nur über das Wort unterscheiden.
- Agenten: Schlägt das Laden fehl, stehen „Konnte nicht geladen werden.“ und „Erneut versuchen“ statt endloser Platzhalter.

## 22.12.2026: Plätze, „Jetzt“, Brain, Fluss-Ansicht, Agenten im neuen Stil (Karte 6C4D0654, f-72ded959)

- Ampel je Platz: „arbeitet“ gelb (in Arbeit), „wartet“ auf dich signalgelb, „hängt“ und „wartet grundlos“ rot, frei grau. Aufträge: erfolgreich grün, fehlgeschlagen rot, wartend auf dich signalgelb, offen und abgebrochen grau. Grund: Farbvorgabe Lino 22.12. 20:58, immer mit Zeichen und Wort.
- Zu spät und Fehler nutzen `destructive`, nie den orangen Akzent. Grund: dieselbe Vorgabe.
- Die Tasten der Fluss-Ansicht sind Katalog-Tasten, ihre mehrzeilige Form steht weiter im Stil der Ansicht (global benannte Klassen). Grund: die Anordnung ist geprüft und soll gleich bleiben.
- Der Zweig enthält die noch nicht gemergten Bausteine aus `brain/v2-catalog` (Status, Schalter, Ticks, Rundanzeige u. a.). Grund: ohne sie hätte die Seite eigene Teile gebraucht; die Dateien selbst wurden hier nicht geändert.

## 23.12.2026: Deploy-Reiter im neuen Design (Karte 1115D023)

- Entscheidung:
  - Punkte-Display zwischen Übertragen-Leiste und Dateiliste: Zahl der unterschiedlichen Dateien, je ein beschrifteter Punktebalken (Neu, Geändert, Nur Server, Gesperrt, Konflikt in Gelb), gezählt wie die Zeilen. Am Handy ohne Punktefeld, damit Taste und erste Datei im ersten Bild bleiben.
  - Zielwahl und Dateifilter sind Katalog-Tasten in einer Mulde, nicht der Baustein `segmented`: lange Zielnamen und fünf Filter mit Zahlen müssen umbrechen statt abzuschneiden.
  - Die Taste zum Schreiben auf Produktiv bleibt gefüllt rot (aus den gemeinsamen Farbwerten).
  - `WaitingDeploys` liegt zwar in `components/deploy/`, gehört aber zu „Für dich“, Übersicht und Zentrale und wird mit diesen Seiten umgebaut.
  - Nachtrag (f-48e16229): Kein Orange auf der Deploy-Seite. Verweise stehen in der Textfarbe, „Nur Server“, „Wiederherstellen“ und „Test“ als umrandete Marke, Auswahl und Fokus neutral. Grund: Maßstab der Board-Politur (3B035C44, „Orange nur für die Sprechtaste“).
  - Nachtrag 30.12. (f-06b4bd04): Die Verbindungszeilen im Kopf haben mindestens 14rem und rutschen sonst in eine eigene Zeile. Grund: Am Tablet neben der Seitenleiste blieben 12 px, der Text brach Buchstabe für Buchstabe um; der Browsertest misst die Breite jetzt auch bei 820 und 1024 px.
  - Nachtrag 30.12. (f-06b4bd04): Am Handy stehen Zahl und Beschriftung des Punkte-Displays in einer Zeile, und der Hinweis zum Holen steht unter der Dateiliste. Die Filter sind dort eine Zeile zum Wischen, Abstände und Punkte-Display flacher. Grund: Die erste Datei lag bei 390 × 844 hinter der unteren Leiste (Abnahme f-3520eeff, B6).
  - Nachtrag 31.12. (Abnahme f-06b4bd04): Ein offener Konflikt zählt in der Aktionsleiste nicht zusätzlich als „übersprungen“, und die Filter zählen wie das Punkte-Display und die Zeilen („Geändert“ ohne Konflikte und gesperrte Dateien; diese stehen unter „Unterschiede“). Der Platzhalter im Zielformular nennt keinen Kunden.
  - Nachtrag 31.12. (f-fda215bc): Die Filterzeile zum Wischen ist im 375-px-Test (`mobile-wide-card`) als gewollter Streifen geführt (`deploy-filters`); der Test prüft, dass der Streifen im Bild bleibt und „Gleich“ erreichbar ist. Grund: E2E auf `main` war seit dem Umbau rot.
- Grund: Vorlage v2 (Punkte und Gerät) bei unveränderten Funktionen.

## 31.12.2026: Prod bewusst wählen und Aktionsfarben im Deploy-Reiter (Karte 5AE9131E, Teile 1–3)

- Linos Freigabe vom 30.12.: Test-Ziele stehen vor Prod. Der Reiter beginnt mit einem Test-Ziel oder ohne Auswahl. Ein ausdrücklich verlinkter Prod-Vorschlag öffnet sein Ziel.
- Prod ist durch Rot, Warndreieck und „Prod“ beziehungsweise „Produktion“ erkennbar. Grund: Das Schreiben wirkt auf das Live-System.
- Das Punktefeld zeigt gewählte Aktionen in den Farben der Dateischalter und zählt jede abweichende Datei genau einmal. Die beschrifteten Zahlen stehen direkt unter den Punkten. Dies ersetzt die getrennten Balken und doppelten Zahlen aus Karte 1115D023. Verkleinert sich das Feld, steht für jede vorkommende Aktion mindestens ein Punkt. Lino, Review FB3A993C vom 31.12.: Das Raster bleibt auch bei wenigen Dateien gleich groß. Am Handy stehen drei Zeilen, ab Tabletbreite fünf. Freie Plätze bleiben als gedämpfte Punkte sichtbar. „Nicht gruppiert“ (31.12., f-800b0611) heißt: ein Feld ohne getrennte Balken je Unterschied. Passt jede Datei hinein, folgt die Farbe der Dateireihenfolge; anteilig stehen gleiche Farben nebeneinander wie im freigegebenen Bild `punkte.html`.
- Bestätigt von Lino am 31.12.2026 (Frage 2ABA0BC6): „Prod danach selbst auswählen“. Nach einem fehlgeschlagenen Lauf öffnet „Neu vorschlagen“ bei Prod den Reiter ohne Zielauswahl. So startet weder Prod noch Test versehentlich einen Abgleich. Damit gilt der direkte Zielabgleich aus 6F74579B weiterhin für Test-Ziele.
- Nachprüfung (31.12.2026, Rückmeldung des Brains zu f-82d7027d): Für reines Hochladen gilt der Entwurf vom 30.12. bei Test und Prod auch in Frage und Freigabe. Gemischte Aktionen behalten „synchronisieren“ und nennen das Holen zusätzlich, wenn es in der Auswahl steht. Grund: Ein Vorgang soll beim Wechsel in die Freigabe denselben Namen behalten.

## 29.12.2026: Zurückgehaltene Dateien stehen schon im Vergleich (Karte FCA347CA)

- Entscheidung: Der Vergleich (PWA und MCP) prüft mit Repo-Stand aus GitHub den Inhalt abweichender Dateien wie der Plan und meldet `held: secret_content`. Fällt eine Datei erst beim Plan heraus, nennt die Seite Datei und Grund und bietet „Ohne diese Dateien hochladen“. Zugangsdaten gehen weiter nie hoch.
- Grund: Die Datei fiel erst beim Plan heraus; die Seite sagte nur „Auswahl geändert“, das Hochladen scheiterte wiederholt.
- Preis: Der Vergleich lädt abweichende Dateien von GitHub (Grenzen wie beim Plan, Urteil je Blob gemerkt).
- Entscheidung 2: „älter“ misst am letzten Commit der Datei, nicht am Stand des Branches (ersetzt 2A06456E an diesem Punkt). Sonst nur, wenn der Inhalt in der Geschichte der Datei steht. Höchstens 500 neue Datumsabfragen je Lauf, gemerkt je Commit und Pfad; ohne Antwort bleibt es ein Konflikt.
- Grund 2: Nach jedem Merge galten neuere Server-Dateien als „alt“ und waren vorgewählt.

## 29.12.2026: Verbindungslimit je FTP-Ziel (Karte CD765F30)

- Entscheidung: Jedes FTP-/FTPS-Ziel kann optional „Verbindungen gleichzeitig“ (1 bis 32) bekommen; leer bleibt wie bisher. Zu viele Verbindungen (421, 530 mit „maximum“/„too many“) haben einen eigenen Code und Text statt „Passwort falsch“.
- Grund: Ein Server ließ nur wenige Verbindungen zu; die Meldung nannte fälschlich die Anmeldung.
- Durchsetzung: rclone `concurrency`, dazu in der App ein Vorgang nach dem anderen je Server und Benutzer und kurzes Wiederholen (1, 2, 4 s). Gilt nur innerhalb einer App-Instanz.
- Ausnahme zu „Ziele ändern nur Personen“: MCP `set_deploy_target_connections` ändert nur diese Zahl (Verwalterrecht). Grund: Auftrag verlangt les- und setzbar über MCP.

## 29.12.2026: Browsertest „Deploy-Ordner“ läuft gegen die gebaute PWA (Karte CD765F30)

- Entscheidung: `scripts/deploy-folders-e2e.sh` baut die PWA und lässt sie von der App ausliefern, wie die übrigen E2E-Jobs; bei Fehlschlag bleibt die Playwright-Aufzeichnung als Artefakt.
- Grund: Auf `main` wurde ein Neuladen in 60 s nicht fertig. Laut Protokoll fragte die alte Seite nicht mehr an und die neue nie; vermutlich hing das Laden am Vite-Entwicklungsserver. Lokal nicht nachstellbar (150 Neuladungen).

## 22.12.2026: Orange als Akzent, Status als Ampel

- Bestätigt (Lino 22.12.2026, 20:58): Hauptakzent ist `#ff4f1f` für alle, die eigene Wahl bleibt; Status als Ampel, das Rot kühler und dunkler als der Akzent. Sprechtaste orange.
- Technisch entschieden: die Voreinstellung `orange` bekommt den Farbwert (kein neuer Wert im Vertrag). Gespeicherte Wahlen bleiben, auch ein gespeichertes Blau; ein nur zwischengespeichertes altes Standard-Blau gilt nicht als Wahl. Werte: `docs/GESTALTUNG.md`.

## 22.12.2026: Neues Design v2 für Kosten, Aktivität, Kalender, Planung, Meilensteine, Abhängigkeiten (Karte 06072E95, f-e3ae8c78)

- Die Seiten nutzen Katalog-Bausteine und die Flächen-Klassen `surface-module`/`surface-well`; die Katalog-Prüfung verbietet dort jetzt auch eigene flache Kästen (`bg-card`, `rounded-… border`).
- Die Tages-Säulen der Kosten sind als Punktspalten gezeichnet; genaue Zahlen stehen weiter in Ablesezeile und Tabelle. Grund: Punkte-Optik ohne neue Daten.
- Die Spurfarben des Abhängigkeitsgraphen liegen in `lib/taskGraph.ts`: Sie sind eine aus der Spurnummer erzeugte Datenpalette, keine Designfarbe.
- Planung: Die Aufgabenzeile (`TaskLine`) ist von mehreren Seiten genutzt und gehört der Katalog-Session; hier nur Lade- und Fehlerzustand umgebaut. Grund: Auftrag (Dateigrenzen).

## 22.12.2026: „Für dich“ im neuen Design (Karte 5ED46CE1, f-b9cde45b)

- Die erste Antwort einer Rückfrage (und die erste Aktion einer Karte) ist die dunkle bzw. helle Haupttaste, wie „Ja“ in der Vorlage. Grund: Agenten stellen die Empfehlung an den Anfang; Fragen sehen damit auf „Für dich“, im Kartenfenster und im Überblick gleich aus.
- Status als Ampel mit Wort: „Überfällig“ und „Blockiert“ rot, wartet auf Entscheidung gelb, offene Aufgabe grau.
- Die Antwort- und Review-Bausteine in `components/overview/` werden auch vom Kartenfenster und vom Projekt-Überblick genutzt und sehen dort jetzt genauso aus (eine Umsetzung).
- Der Umschalter „Nur an mich / Ganzes Team“ ist der Katalog-Umschalter; Tests finden ihn über die Beschriftung statt über eigene Test-IDs.

## 22.12.2026: Seiten außerhalb des Arbeitsbereichs im neuen Design (`C6A0549B`)

- Technisch entschieden: Für Anmeldung, Einrichtung, Wiederherstellung und Zustimmung gibt es keine Vorlage v2. Sie nutzen denselben Aufbau wie das Gerät: Gehäuse (`.device`), Punkte-Bildschirm (`surface-screen`) mit dem Logo, darunter ein Modul (`Card`). Kein neuer Schmuck außerhalb des Katalogs.
- Nachtrag 31.12.2026 (Abnahme f-fda215bc): Solange es noch kein Konto gibt (`bootstrapOpen`), ist „Ersteinrichtung starten“ die Haupttaste und steht über der Passkey-Anmeldung. Grund: Die Anmeldung kann dort noch nicht gelingen. Wiederherstellen zeigt die Meldung in Schritt 1 am Feld.
- Nachtrag 31.12.2026 (f-d71c30eb): Es gibt genau eine Zustimmungsseite, die Server-Seite `Sources/TodoKit/OAuth/ConsentPage.swift` hinter `/oauth/authorize`; die PWA-Seite `/consent` ist entfernt. Grund: Nur die Server-Seite kann Gruppen, „alle außer“, Unterprojekte, Übernahme, Vollmacht und kritische Rechte, und sie hat die strengen Schutz-Header. Sie hat den Aufbau des Geräts und wiederholt die nötigen Tokens (Gleichstand prüft `web/tests/consent-page-design.test.ts`). Die CSP erlaubt dafür zusätzlich `img-src 'self'` (Logo) und `font-src 'self'` (`web/static/fonts`, Geist).
- Nachtrag 02.01.2027 (Abnahme f-9150698a): Die Projektlisten der Zustimmungsseite haben keinen eigenen Scrollkasten mehr, die Seite scrollt als Ganzes; Tasten und Fehlermeldung haften unten. Grund: HIG, keine Scrollfläche in einer gleichgerichteten; Suche bleibt für lange Listen.

## 22.12.2026: Neue Katalogbausteine (Karte 92A55DE9, f-04a811c8)

- Status ist ein eigener Baustein `ui/status` mit eigener Form je Zustand (Kreis, halber Kreis, Frage, Haken, Warndreieck) und Wort. Grund: Lino 22.12. 20:58, Status nie nur über Farbe.
- In der Aufgabenzeile steht der Status als reiner Text mit Zeichen (`plain`), ohne Chipfläche. Grund: Er ist dort nicht anklickbar und darf nicht so aussehen (Abnahmekriterium B8 aus dem Kartenfenster).
- Verspätete Punkte im Punkte-Display sind Rauten, geplante sind Ringe. Grund: auch ohne Farbe unterscheidbar.
- Die große, dünne Seitenüberschrift gilt für alle Seiten (ein `PageHeader`, keine zweite Fassung). Grund: jede Sache gibt es in der Oberfläche einmal.

- Nachtrag 23.12. (Abnahme f-412741f9): Liste/Board/Graph steht neben den Projektreitern statt im Kopf, weil es nur zum Reiter „Aufgaben“ gehört. Der Assistent nimmt unter 1024 px den ganzen Bildschirm ein; daneben blieben auf dem Tablet rund 90 px für das Projekt.

## 23.12.2026: Die Rolle Bearbeiten erfährt nur die Verbindung der Prüfkarte (Karte D1F44114)

- **Entscheidung:** Die Übergabe entscheidet der Server. `GET /v1/projects/{id}/handover-connection` (Rolle Bearbeiten) nennt genau eine Verbindung (ID und Name): die zuletzt genutzte mit `tasks:write`. Die Liste `GET .../connections` bleibt bei Verwalten.
- **Grund:** Die PWA las als Bearbeiten die Liste (403) und meldete „keine Verbindung“. Nur den Text zu ändern hätte die Übergabe weiter verhindert; die Liste freizugeben hätte Besitzer und Rechte aller Verbindungen offengelegt. Der Name der Verbindung steht ohnehin auf der Karte.
- **Kann die PWA nicht fragen** (Netz, Serverfehler), sagt sie, dass die Übergabe nicht geklappt hat, und bietet einen neuen Versuch. „Keine Verbindung“ steht nur da, wenn der Server das geantwortet hat.
- **Kein MCP-Werkzeug:** Agenten legen ihre Karten selbst an und brauchen diese Auswahl nicht.

## 25.12.2026: Nach dem Holen ohne Verbindung steht nur der nächste Schritt (Karte E2B2427B)

- **Entscheidung:** Gibt es keine Verbindung, die Karten bearbeiten darf, sagt das Ergebnis „Die Prüfkarte bleibt offen. Nächster Schritt: den Pull Request prüfen und bei GitHub zusammenführen.“ Die Anleitung zum Verbinden von Agenten entfällt an dieser Stelle.
- **Grund:** Wer gerade geholt hat, muss den Pull Request prüfen; das Einrichten eines Agenten ist dafür nicht nötig. Wo die Verbindung herkommt, steht schon beim Ziel-Schalter „Prüfkarte anlegen“.

## 25.12.2026: Punkte bauen sich nur beim ersten Anzeigen und beim Zeitraumwechsel auf (Karte 7BFF59C3, f-b98a6367)

- **Entscheidung:** `dot-display` baut Spalte für Spalte auf, wenn eine Anzeige zum ersten Mal seit dem Öffnen der App erscheint (Merker je `name`: `overview`, `deploy`) und wenn sich `period` ändert. Neue Zahlen lassen nur die betroffenen Punkte wachsen oder schrumpfen. Ein Wechsel des Deploy-Ziels zählt als neue Zahlen, nicht als neuer Aufbau.
- **Grund:** Lino 25.12.: „bei Überblick laden die Punkte ständig neu“. Jede Live-Aktualisierung übergab neue Listen mit gleichem Inhalt.
- Komponententests laufen in vitest mit `happy-dom` (neue Entwicklungsabhängigkeit), damit Rot/Grün ohne Browserlauf belegbar ist.

## 23.12.2026: Sprungknöpfe der Einstellungen brechen um; E2E in Actions (Karte D4415A81, f-55fc57ff)

- Die Sprungknöpfe am Handy dürfen umbrechen (`whitespace-normal`). Grund: „Daten & Datenschutz“ schob bei 320 px und 200 % Schrift die Seite seitlich (`voice-privacy` rot).
- Volle E2E für PR #264 lief in GitHub Actions mit einem vorübergehenden Branch-Workflow, der vor dem Merge entfernt wurde. Grund: lokal kein Testplatz, und für main gab es kein veröffentlichtes Image.


## 23.12.2026: Ohne Ladezeiten und ohne Springen (Karte 2ECC9F8C, f-f07ce472)

- Jede Seite wird zuerst aus dem letzten Stand gezeichnet (`viewCache`), auch nach eigenen Aktionen; der frische Stand ersetzt nur Geändertes. Grund: Bisher verwarf jede Aktion alle Seiten, danach lud jeder Klick von vorn.
- Beantwortete Fragen, entschiedene Reviews und Gelöschtes werden aus jeder Serverantwort herausgenommen (`handled.ts`), ältere Fassungen von Aufgaben und Projekten per `version` aktualisiert. Grund: Eine vor der Aktion begonnene Antwort holte Beantwortetes zurück.
- Der letzte Stand liegt je Konto auf dem Gerät (IndexedDB), erscheint beim Start vor der Sitzungsprüfung und wird bei Abmeldung, abgelaufener Sitzung und Kontowechsel gelöscht. Folge: Nach abgelaufener Sitzung ist der eigene letzte Stand für einen Moment sichtbar, dann kommt die Anmeldung.
- Lange Boards zeichnen 30 Karten je Spalte, lange Listen 30 Zeilen je Gruppe, weitere beim Scrollen, in Erledigt-Spalten erst auf Knopfdruck (keine Virtualisierungs-Bibliothek).
- Die Sprung-Grenze in der CI zählt nicht, dass der Seitenrahmen (`main`) beim Seitenwechsel unter eine Kopfzeile rückt (48 px zwischen Start und Projekt): Dort erscheint eine andere Seite, nichts Sichtbares springt. Alles, was sich darin bewegt, zählt.
- Wird eine Karte aus dem letzten Stand bearbeitet, bevor der frische da ist, und meldet der Server einen Versionskonflikt, schreibt die PWA einmal auf der aktuellen Fassung, sofern das bearbeitete Feld unverändert ist; sonst bleibt es beim Konflikt. Grund: Die alte Fassung sichtbar zu machen, darf keine Eingabe kosten.
- Die volle Browser-Testreihe läuft auf Wunsch auch für einen Zweig (`e2e.yml`, Eingabe `web: branch`). Grund: Nach dem Zusammenführen ist zu spät.
- 24.12.2026 (Karte A8B7C98A): E2E rechnen mit dem letzten Stand vom Gerät. Wer den ersten Ladefehler prüft, löscht ihn vorher (`seats.spec.ts`, `forgetDeviceViews`); wer wissen will, ob angemeldet ist, fragt `/v1/me` statt den Bildschirm. Grund: Die PWA zeigt bei Ladefehlern richtig den alten Stand mit Hinweis; die Tests waren nur grün, wenn der Browser schneller weiterging, als die Kopie geschrieben wurde. Das Produkt blieb unverändert.
- CI-Grenzen: Seitenwechsel 100 ms (schnellerer von zwei Besuchen), Karte erneut öffnen 250 ms. Grund: Die GitHub-Rechner sind zwei- bis dreimal so langsam wie Linos Mac; 250 ms fängt ein Warten auf den Server weiter ab.
- Die Sprung-Grenze gilt für alle Diagramme ohne Ausnahme (24.12.2026, f-3aa7281c): Der Katalog-Baustein `ui/dot-display` hält die Zeile für das „Heute“-Schild frei und verschiebt das Schild ohne Layout. Grund: Die Punkte rutschten nach dem ersten Bild 27 px nach unten.

- Vorladen der Hauptseiten (24.12.2026, f-3aa7281c): einmal nach dem Start, erst wenn die Startseite gelesen und 1,5 s Ruhe ist, im Leerlauf, Daten (`pageReads.ts`, `pagePreload.ts`) und Code. Ein Stand, der nur vom Gerät stammt, wird dabei neu gelesen; sonst zeigte der erste Klick alte Zahlen und sie änderten sich vor den Augen. Der Stand liegt je Konto; nach einem Kontowechsel wird nichts behalten. Der Lade-Platzhalter eines kleinen Chats ist so hoch wie die Zeile „Noch keine Nachrichten“. Grund: Früher begonnen las der Start dieselben Listen doppelt.
- Die gerade beantwortete Frage bleibt im Kartenfenster unter dem Titel, unterwegs und bestätigt mit denselben Zeilen. Der Block ist vom Tippen an derselbe (Baustein `Answer`, Beschriftung „Antwort“, unterwegs schon mit „beantwortet gerade eben“). Grund: Mit der Serverbestätigung darf nichts springen. In der Frageansicht heißt der zweite Chat „Unterhaltung zur Aufgabe“.
- Ein fehlgeschlagenes Nachladen im Hintergrund ersetzt keine Meldung einer Aktion; die Meldung bleibt beim Scrollen sichtbar (seit 27.12. am unteren Rand, Karte AC2D6402). Grund: Eine abgelehnte Antwort ging sonst unter.

- Nachbesserung nach der Abnahme (23.12.2026): Eine Antwort oder Entscheidung gilt ab dem Abschicken (`noteSending` in `handled.ts`), bei Ablehnung des Servers wird die Marke zurückgenommen. Seiten, die schon gezeichnet sind („Jetzt“, Übersicht, Board), lesen über `withoutHandled` und ziehen von selbst nach. Der auf dem Gerät gespeicherte Zähler ist der angezeigte, nicht der zuletzt geholte.
- Messregel: Ein „erster Aufruf“ zählt nur nach `forgetPages` (nichts auf dem Gerät, nichts im Speicher).
- Nachlade-Schritt der Listen 30 statt 60: 60 Zeilen auf einmal kosteten am gedrosselten Handy 233 bis 267 ms in einem Einzelbild (Grenze 250), mit 30 gemessen 200 bis 233.
- Zweite Nachbesserung (24.12.2026): Ein Zähler, der abgefragt wurde, während eine Antwort unterwegs war, wird verworfen und nach der Bestätigung neu geholt. Grund: Er kann die Antwort schon enthalten, dann würde sie doppelt abgezogen.
- „Jetzt“ liest die sichtbaren wartenden Karten samt Fragetext vor, damit „Antworten“ ein gefülltes Fenster öffnet.

## 24.12.2026: Offene Frage zuerst in der geöffneten Karte (Karte 0E2FB95E, f-be3cdcf8)

- Eine offene Frage steht unter dem Titelblock (Titel, Nummer, Status, Fortschritt), am Handy vor Planung, Notizen und Anhängen; sie bleibt in jedem Reiter sichtbar. Am Rechner steht sie deshalb über den Reitern. Grund: ein Platz im Dokument für beide Breiten, Lesereihenfolge wie Anzeige, der Antwortentwurf geht beim Drehen nicht verloren. Ersetzt für offene Fragen die Regel B2 (Planung direkt nach dem Titel); ohne offene Frage gilt sie weiter.
- Die wartende Frage hat in der Karte den gelben Rahmen („wartet auf dich“). Listen wie „Für dich“ bleiben unverändert.
- Priorität „Niedrig“ ist grau (Fähnchen und Haken-Ring), nie auffälliger als P2.

## 25.12.2026: Behebung der HIG-Blocker und hohen Punkte (Karte 17A4E197, f-75d3aafc)

- **Kein zweiter Weg zum Kontoschließen.** Der Prüfpunkt „eigenes Konto löschbar“ beruhte auf einem Suchfehler: Einstellungen › Daten & Datenschutz hat „Konto sperren und anonymisieren“ mit zwei Stufen. Echtes Löschen widerspräche der Nutzerentscheidung vom 1.11.2026 („es wird nichts gelöscht“); ob es zusätzlich kommen soll, ist eine Rückfrage an Lino.
- **Umschalter** stapeln sich untereinander, wenn die Wörter nicht nebeneinander passen, statt abgeschnitten zu werden. Grund: gilt für jede Seite, ohne Sonderfälle.
- **Graph-Spalten** richten sich nach der Breite des Graphen (Container), nicht des Fensters. Grund: am Tablet nimmt die Seitenleiste den Platz.
- 25.12.2026, Nachbesserung nach Abnahme (f-75d3aafc): Umschalter wachsen mit der Schrift (Höhe auch in rem); die Aufgaben-Reiter brechen bei großer Schrift in eine zweite Zeile um, statt seitlich zu rollen (sonst ist ein Reiter nicht erkennbar). Die Pipeline zeigt „nichts unterwegs“ erst nach einer Antwort seit dem Öffnen. Bei großer Schrift zählt eine Silbentrennung als sauberer Umbruch (kein Zerfallen in Buchstaben). Ein Ladefehler steht nur im betroffenen Abschnitt, nicht zusätzlich als Meldung oben.
- 26.12.2026, Abnahme Nachprüfung 1 (f-75d3aafc): Textgrößen stehen in `rem`, nie in festen Pixeln, damit sie mit der eingestellten Schrift wachsen. Ausnahme ist die untere Leiste am Handy (wie eine System-Reiterleiste): Namen, Suchtaste und Abstände bleiben fest, sonst laufen die Namen ineinander.

## 28.12.2026: „Schreiben · Vorschau“ ist der gemeinsame Umschalter (Karte 7052F82F, f-bd956797)

- Die Maske „neue Aufgabe“ nutzt `ui/segmented` statt zweier eigener Tasten; das Vorschaufeld hat Ecken und Innenabstand des Schreibfelds. Grund: Lino 28.12. („UI Bug“, Umschalter markiert); die eigene Fassung hatte ungleich breite Tasten, eine runde Mulde um eine eckige Taste und keinen Gleiter.
- Nachtrag nach Abnahme: In `ui/segmented` hält jede Beschriftung Platz für ihre fette Fassung, sonst springt die Leiste beim Wechsel (gilt überall). Die Vorschau hat die Höhe des Schreibfelds und rollt wie dieses.

## 25.12.2026: Reiter sind der Schieber, jede Zahl nur einmal (Karte 7A066404, f-ba27e8f0)

- **Bestätigt (Lino 25.12., Kartentext):** Überblick-Reiter, „Agent-Briefing“ und „Kanban/Liste“ sind `ui/segmented`, ebenso die Reiter der Karte und die Abschnitte unter „Aufgaben“; Zähler grau, keine orange Unterlinie. `ui/tabs` ist entfernt. Ersetzt die Einträge vom 22./23.12., nach denen Projektreiter, Kartenreiter und Aufgaben-Abschnitte keine `Segmented` sind: der Baustein kann jetzt Reiter-Rolle (`tabs`), Zähler und eine einzelne An/Aus-Taste (`toggle`).
- **Jede Zahl nur einmal:** „Offene Fragen“ und „Fällige Reviews“ stehen nur noch im Reiter, nicht in der Zahlenzeile; in der Ansicht „Überblick“ nennt der Projektkopf nicht zusätzlich, was wartet. In den anderen Ansichten bleibt die Zeile im Kopf.

## 26.12.2026: Kein zweiter Schalter „Kanban · Liste“ im Überblick (Karte 7A066404, Frage 68E32642)

- **Entscheidung (Lino 26.12.):** „C: unteren Schalter entfernen“. Der Überblick eines Projekts zeigt immer die Spalten nach Stand der Agenten; „Board · Liste“ im Projektkopf bleibt unverändert. Ersetzt die Erwähnungen von „Kanban/Liste“ in den Einträgen vom 22.12. und 25.12.
- Mit der unteren Liste entfallen: Sortierung (Dringlichkeit, zuletzt aktualisiert, Fälligkeit, Fortschritt, Titel), die Filter „Spalte“, „Art“ (Aufgaben/Features) und „Nur mit offener Frage“ und die Zahl „{n} Einträge“. Karten gehen nicht verloren: Liste und Spalten lieferten dieselbe Menge.
- REST und MCP (`view=list`, `sort`, `kind`, `lane`, `hasQuestion`) bleiben unverändert. Eine früher gespeicherte Wahl „Liste“ im Browser wird nicht mehr gelesen.

## 23.12.2026: Fortschritt der geöffneten Karte steht unter dem Titel (Abnahme f-fbca1082)

Die Fortschrittsstriche standen unten in „Details“ und am Handy hinter „Weitere Felder“. Sie stehen jetzt nur noch unter dem Titel, ohne Scrollen sichtbar (Vorlage v2, Punkte-Stil).

## 23.12.2026: Punktschrift Doto für große Zahlen und Seitentitel (Karte 92A55DE9, f-04a811c8)

- Doto für große Zahlen, Prozente, Timer und Seitentitel ab etwa 32 px, sonst Geist. Grund: Lino 22.12. 22:36 („Deine Empfehlung passt“); ersetzt „Doto entfällt“ vom 22.12. 17:24.
- Eigene Variable `--font-dot` und Klasse `type-dot`; Dateien aus `@fontsource-variable/doto` (latin und latin-ext) im eigenen Build. Grund: austauschbar an einer Stelle, kein fremder Dienst.
- Doppelpunkt: Das Zeichen bleibt im Text, zwei runde Punkte werden darüber gezeichnet (`ui/dot-text`). Grund: Vorlesen, Kopieren und Suchen bleiben unverändert. Gilt auch für Doppelpunkte in Seitentiteln.

## 23.12.2026: Fester Akzent und Seitenhülle (Lino, Karte 92A55DE9, f-04a811c8)

- Akzent fest orange, Ampelfarben als Statusfarben; Farbwahl und Leuchteffekt entfallen. PWA und Vorab-Skript ignorieren gespeicherte Werte und senden `orange`/`off`; Server und MCP nehmen die Felder weiter an (offen).
- „Neue Aufgabe“ oben rechts ist durch Linos Entscheidung von 16:10 ersetzt (rundes „+“ unter der Sprechtaste, #304).
- Am Handy steht oben keine Leiste (seit 24.12., Karte EFFE3B3A; vorher scrollte der Kopf mit). Aufbau von Kopf und Handy-Leiste nach der Politurrunde (#290, Karte 3B035C44): Suche als runde Taste neben den vier Bereichen.
- Die Taste in Umschaltern ist eckig wie ihr Rahmen.

## 23.12.2026: CI baut einmal, Tests in vier Gruppen (Karte 87DEF800, f-e43c1b9b)

- Entscheidung: `ci.yml` baut App und Test-Binary in einem Job (`swift build --build-tests`) und gibt beides als Artefakt weiter. Vier Test-Jobs führen je einen Teil der Testklassen aus (`scripts/ci-test-shard.sh`), die Backend-E2E-Skripte laufen daneben in einem eigenen Job. Neue Testklassen verteilen sich von selbst; führt ein Teil weniger Tests aus als zugeteilt, ist er rot.
- `docker-publish.yml` bleibt unverändert: arm64 wird dort schon nativ gebaut, der Image-Lauf besteht fast ganz aus dem Warten auf die CI desselben Commits.
- Grund: Der Backend-Job lief im Median 42 min am Stück (Tests 28,5 min, zweimal Bauen 7 min) und hielt damit auch das Image auf.
- Der Build-Job hält `.build` im Actions-Cache, ein Eintrag je `Package.resolved` (rund 750 MB). Gemessen: Build-Job 3,5 min statt 8,7 min. Eigene Quellen werden weiter jedes Mal übersetzt.
- Messung: vorher CI 44 min und Image 42 min (Median der letzten 30 erfolgreichen Läufe am 23.12.). Nachher mit Cache: CI 12,6 min (PR) und 18,0 min (`main`, mit Wartezeit in der GitHub-Schlange), Image 21,1 min. Testbestand unverändert: 1822 Tests, 43 übersprungen.

## 23.12.2026: Board und Rahmen nach dem Entwurf (Karte 3B035C44, f-df12ddf4)

- **„Neue Aufgabe“ ist ein rundes „+“ unter der Sprechtaste, auf jeder Seite.** Grund: Lino 23.12. 16:10. Ersetzt die Taste oben rechts. In einem Projekt mit reinem Leserecht legt sie im „Eingang“ an, statt gesperrt zu sein.
- **Doppelreihiges Logo in Geräteleiste und Handy-Kopf.** Grund: Lino 23.12. 16:10; das vereinfachte bleibt im Browser-Tab.
- **Assistent am Handy überall im Kopf, wartende Frage mit Wort auf der Karte, fehlende Verbindung als Wort unter der Sprechtaste, Leiste fast deckend.** Grund: Abnahme 23.12. (ein Ort je Funktion, nicht nur Farbe, nichts scheint durch).
- **Projektkopf ist eine Zeile, der Rest steht im Menü „⋯“ neben dem Namen.** Grund: Lino 23.12. 13:45 („Kopf zu voll … Rest in ein Menü. Keine Funktion streichen“). Ersetzt die Projektreiter und den Nachtrag vom 23.12. (f-412741f9), der Liste/Board/Graph neben die Reiter setzte. Der Umschalter zeigt zusätzlich die gerade offene Ansicht aus dem Menü, damit immer sichtbar ist, wo man steht.
- **Kartenvorderseite ohne Nummer, Zeiten und Agentenzeichen.** Grund: Lino 23.12. („Karten zu voll“). Alles davon steht in der geöffneten Karte; das Agentenzeichen bleibt zusätzlich in der Liste.
- **Haken, Fokusring, Fortschritt und Tagesanzeige in der Textfarbe statt im Akzent.** Grund: Lino 23.12. („Orange nur für die Sprechtaste“). Der Leuchteffekt färbt den Fokusring nicht mehr.
- **Handy-Leiste mit vier Bereichen und Suche.** Grund: Lino 23.12. („sieben Einträge sind zu viele“). „Jetzt“ ist am Handy ein Verweis unter „Für dich“, am Rechner bleibt es in der Seitenleiste. „Neue Aufgabe“ und Assistent sitzen im Kopf.
- **Teams stehen am Rechner nur noch als Zeile unter dem eigenen Namen** und führen zu Einstellungen › Teams. Grund: Entwurf; die Liste stand doppelt da (Einstellungen und Seitenleiste).
- **Am Handy öffnet langes Drücken das Kartenmenü, Tippen auf den Spaltenkopf das Spaltenmenü.** Grund: Der Entwurf zeigt dort keine Tasten; gelöscht werden sollte keine Funktion.

## 23.12.2026: Telefon nach Linos Gerätetest (Karte 484EFAA9, f-15a0250a)

- Entscheidung:
  - Über Unterbrechen und Antworten entscheidet der Server, nicht OpenAI (`interrupt_response` und `create_response` aus): anhaltendes Sprechen ab 320 ms oder verständliche Worte.
  - Erkennung bleibt `server_vad`, strenger (0,7, 800 ms) mit Rauschfilter `far_field`. Modell bleibt `gpt-realtime-mini`.
  - `hand_to_brain` sendet nur nach Rückfrage und Ja, zurücknehmbar per Sprache.
  - Auskunft aus dem echten Board-Stand (`PhoneLookup`) statt `BrainResponder.statusText`; das weicht vom Eintrag vom 07.12.2026 ab.
  - Die Zusammenfassung nennt für Nur-lokal-Projekte nur die Zahl, keine Kartenliste.
- Grund: Lino (23.12.): „sehr sensibel, wiederholt sich sehr oft“, eine Karte ging ungefragt ans Brain, erledigte Karten wurden als offen genannt, 49 „nur lokal“-Zeilen in der Zusammenfassung.

## 23.12.2026: Kleine Vorschaubilder und Nachfragen statt Neuladen bei Anhängen (Karte 0192C7E4, f-a3a0b527)

- `GET /v1/attachments/:id/preview?size=small` liefert ein JPEG bis 480×960 aus der Tabelle `attachment_thumbnails` (eine Zeile je Anhang, leer = nicht möglich). Erzeugt beim Abschluss des Hochladens, für Altbestand beim ersten Aufruf und in einem Hintergrundlauf nach dem Start (5 je Schritt). Ohne `size` bleibt die Antwort die Originaldatei. Grund: bestehende PWA und Apple-Apps brauchen keine Änderung, Vollbild bleibt scharf.
- Verkleinern mit `stb` (C, im Repository unter `Sources/CThumbnail`), höchstens zwei Bilder gleichzeitig je Replikat, bis 40 Megapixel. Grund: läuft im Linux-Image ohne Systempakete. WebP und PDF bekommen keine Vorschau (stb liest kein WebP).
- Sitzungsantworten von `download`, `preview`, `view` tragen `ETag` (Prüfsumme) und `private, no-cache` statt `private, no-store`: der Browser darf behalten, fragt aber jedes Mal nach, die Rechteprüfung läuft vor dem 304. Sprachaufnahmen bleiben `private, no-store`, signierte Links `no-store`. Abmelden sendet `Clear-Site-Data: "cache"`. Grund: HITL 23.12. („private Zwischenspeicherung per ETag mit Rechteprüfung“); entzogener Zugriff wirkt sofort.
- Gespeicherte Inhalte werden in Abschnitten zu 1 MiB einzeln gelesen.

## 23.12.2026: Geschwindigkeitsschranke vor dem Push, mit Zielen und Obergrenzen (Karte 0192C7E4, f-a3a0b527)

- Die Schranke läuft im amd64-Build vor jedem Push; danach (wie zuerst gebaut) wäre ein zu langsames Image schon veröffentlicht.
- Verfehlte Ziele werden ausgegeben, abgebrochen wird an Obergrenzen (etwa doppelter Messwert): Mit den Zielen als Grenze käme
  derzeit kein Image mehr heraus, auch kein Fehler-Fix. Obergrenzen senken, sobald ein Endpunkt schneller ist.
- gzip-Stufe 1 statt 6: bei 1,9 MB JSON 7 statt 35 ms, 349 statt 243 kB.

## 24.12.2026: Lesen unter Last ohne Zwischenspeicher beschleunigt (Karte D2B38E1E, f-9a6d6cb6)

- Häufig gelesene Modelle zählen ihre Felder von Hand auf: FluentKit sucht sie sonst je Datensatz per Reflexion (26 bis 32 % der Zeit).
- Große Ergebnisse werden abseits des Datenbank-Threads zu Modellen zusammengebaut, mit demselben SQL wie `all()`.
- jemalloc (war installiert, aber nie geladen) und modulübergreifende Optimierung im Image. Die CI-Tests bauen ohne diese
  Optimierung; das fertige Image prüfen Start-Smoke und Geschwindigkeitsschranke.
- Kein Zwischenspeicher für die Übersichten: unter Dauerschreiben trifft er fast nie, und veraltete Antworten waren ausgeschlossen.
- Die Schranke bricht an den Zielwerten ab, ohne Ausnahmen (seit dem Eintrag „Übersichten aus schlanken Zeilen“).

## 24.12.2026: Übersichten aus schlanken Zeilen statt Zählern je Karte (Karte D2B38E1E, f-9a6d6cb6)

- Die Übersichten lesen je Karte nur die benötigten Spalten (`CommandCenterRows`, an die Projekte des Zugriffs gebunden) und
  rechnen daraus. Ein mitgeführter Stand je Karte wurde verworfen: Er braucht eine Migration und muss bei jedem Schreibweg
  stimmen; das Ziel wird ohne ihn erreicht.
- Volle Karten entstehen nur für die Ausgabe; Zählen, Filtern und Sortieren arbeiten auf kleinen Einträgen.
- Höchstens drei Lesungen laufen gleichzeitig (dazu danach die Konto-Zähler neben der Rechenarbeit): Der Verbindungsvorrat ist je Thread klein, mehr Lesungen verlangsamten die
  Schreibzugriffe unter Last.

## 24.12.2026: Projektseite lädt nur die letzten erledigten Karten; WebP über libwebp (Karte 0192C7E4, f-a3a0b527)

- Liste und Board der Projektseite nutzen `doneLimit=50`; die Liste dazu `compact=true&excerpt=true` für die zwei Vorschauzeilen.
  Board-Karten zeigen keine Beschreibung, `withDescriptions` entfällt. Wird die volle Spalte gebraucht (Verschieben, Filter
  „Meine“), lädt die Seite alles, weil die Position beim Verschieben alle Karten zählt.
- WebP wird mit libwebp dekodiert (SwiftPM `SDWebImage/libwebp-Xcode`, BSD-3), Verkleinern und JPEG wie bisher mit stb.
  Ein eigener Decoder-Bestand im Repository oder eine Systembibliothek wäre mehr Pflege. EXIF-Drehung in WebP wird nicht gelesen.

## 24.12.2026: Karte per Link: jede Anfrage einmal (Karte 0192C7E4, f-f8720e5f)

- Die Anhang-Kachelansicht bekommt die Liste, die das Kartenfenster ohnehin liest (`listed`), und fragt nur nach eigenem Hochladen selbst.
- Die Projektseite fragt Aufgaben immer mit Label-Namen. Grund: Sonst lud der Wechsel zwischen Liste und Board (auch durch den Link
  auf `/list`) Aufgaben und Board ein zweites Mal.
- Labels und eigene Geräte, die zwei Teile derselben Karte nacheinander brauchen, werden einmal gelesen (`api.shareNext`: nur der
  nächste Leser übernimmt die Antwort, jeder Schreibzugriff verwirft sie). Ein allgemeiner Zeit-Cache wurde verworfen, weil die
  Live-Aktualisierung dann alte Stände zeigen könnte.
- Messung: `web/e2e/card-open-requests.spec.ts` in der CI (PR: Release-Backend mit der PWA des Zweigs), Grenze 1 s bis Karte und Anhänge stehen.

## 23.12.2026: Auslieferung, Verbindungen und schlanke Listen (Karte 0192C7E4, f-a3a0b527)

- `DB_CONNECTIONS` (Vorgabe 32 je Replikat, auf die Event-Loops verteilt, mindestens 1 je Loop). Vorher 1 je Loop (Fluent-Standard). Grund: 3 Replikate × 32 = 96 liegt unter `max_connections` 151.
- Antworten in Textformaten werden komprimiert (gzip/deflate; Brotli kann der Vapor-Server nicht, die PWA-Dateien liegen weiter als `.br` bereit). `/oauth` und `/v1/auth` bleiben unkomprimiert (BREACH).
- JSON-Antworten auf `GET /v1/...` tragen ein schwaches `ETag` und `private, no-cache`; 304 erst nach Route und Rechteprüfung. Jede Antwort trägt `Server-Timing`; im Log stehen Methode, Routenmuster, Status und Dauer, keine IDs oder Inhalte.
- Schlanke Listen nur auf Wunsch: `compact=true` (Beschreibung leer), `doneLimit=N` (nur die zuletzt geänderten erledigten, Gesamtzahl in `doneTotal` bzw. `X-Done-Total`), `status=done&limit&offset` zum Blättern. Ohne Parameter bleibt alles wie bisher. Grund: ältere PWA-Stände und die Apple-Apps brechen nicht; MCP `list_tasks` ist unverändert.
- Übersicht: Kalendertage werden einmal berechnet, Zählung liest nur die nötigen Spalten, Abschnitte zu 5000 IDs (Zahl der Abfragen wächst nicht mit der Zahl der Karten).
- Index `attachments (task_id, status)`: einziger Fund per EXPLAIN mit Testdaten (Anhangliste las die ganze Tabelle). Die übrigen Volldurchläufe (Kriterien, Fortschrittsnotizen) betreffen Abfragen über fast alle Zeilen und haben ihren Index bereits.

## 23.12.2026: Toddler-Farben mit Display P3 (Karte 765AE306, f-dd716077)

- Bestätigt (Lino 23.12.2026: „P3 sieht super aus. bitte so einbauen“): neue Werte für Orange, Sprechtaste, Rot, Grün,
  Gelb; sRGB als Grundwert, P3 per `@media (color-gamut: p3)`; eine selbst gewählte Akzentfarbe bleibt. Werte: `docs/GESTALTUNG.md`.
- Grüne Schrift auf Hell bleibt `#0c5c30`; `#17834a` gilt nur für Punkte, Haken und Flächen (`--ok-fill`). Grund: als
  Schrift nur 3,1–4,8:1.
- Zahlen „überfällig“ sind rote Schrift (`text-destructive`) statt Punktfarbe. Grund: `#d4213a` ist als Schrift auf
  dunklen Flächen zu schwach (ab 2,4:1).
- Das Punkte-Display setzt Rot und Grün selbst auf die Werte für Schwarz, auch im hellen Design.
- Die Voreinstellung wird über `--accent-default` gemalt, nicht als fester Hex-Wert; nur so greift P3 trotz Inline-Stil.
  Ein gespeicherter Vorgabe-Name zählt mehr als die zwischengespeicherte Farbe, damit das alte Orange nicht als eigene Wahl hängen bleibt.

## 23.12.2026: Jeder Platz wird gemeldet, „wartet“ trägt seinen Beginn (Karte 7BBD6482, f-7ce16daa)

- Bestätigt (Lino 23.12. 17:13, Frage AD0FBA8B): Die Grenze von 24 Plätzen fällt, damit jeder Platz im Agenten-Büro eine Figur hat.
- Technisch entschieden: 500 bleibt als reine Schutzgrenze (Meldung und Server, `seats.yaml` 1.9.0); die Nutzlast-Spalte wird auf
  MariaDB `MEDIUMTEXT` (38 echte Plätze sind rund 50 KB, `TEXT` endet bei 64 KB). Grund: eine abgelehnte Meldung friert die Seite ein.
- Bis der Server ausgerollt ist, kürzt `tools/seats.py` nur nach einer Ablehnung wieder auf 24 und zählt die übrigen in `hidden*`.
- „wartet“: der Orchestrator meldet `verdict.waitingSince`, der Server speichert es als `verdict.since`; so zeigt Mac-Build 99 die
  Dauer ohne neue App. Die Zeit der Bewertung bleibt verworfen.
- „Gerade“ (`job`) folgt dem Urteil in Alltagssprache; technische Begründungen der Bewertung werden nicht mehr als Satz gemeldet.

## 23.12.2026: Keine Pillen, ein Eckenradius (Karte BAF8C338, f-821bb849)

- Bestätigt (Lino 23.12.2026): „Die Pille in den Buttons muss noch eckig“.
- Technisch entschieden: Alles mit Text (Marke, Zahl, Status- und Auswahlschild, auch in Tasten) nimmt `rounded-tag` (`--radius-tag: 0.5rem` in `web/src/routes/layout.css`, der Wert der Datumsmarke im Entwurf). `rounded-full` bleibt Punkten, runden Tasten und Balken; die Handy-Leiste folgt ihrem eigenen Entwurf. Regel in `web/tests/catalog-rules.test.ts`.
- Grund: Auf den geprüften Bildern (cb7d4865) war die gewählte Taste in den Umschaltern eine Pille (`rounded-xl` auf 38 px). Das hat die Board-Politur (PR #290) im gemeinsamen Tasten-Baustein schon auf 12 px bzw. 11 px gesetzt; übrig waren die kleinen Pillen, die jede Stelle selbst zeichnete.
- Auch die markierten Zeilen der Seitenleiste (Navigation, Projekte) waren Pillen (`rounded-xl` = 19,6 px auf 42 px) und nehmen jetzt den Tastenradius 0.75rem.

- Nachtrag 24.12.2026 (f-4bffebf2): Die Filter der Review-Liste und der Pipeline, der Stau-Knopf und das gemeinsame Auswahlfeld waren noch Pillen; sie haben jetzt die Ecken der Tasten. Eingabefelder bleiben, wie sie sind (Auftrag f-4bffebf2). Der Regeltest liest zusätzlich jedes `<Button>` ganz, weil dort der Abstand aus dem Baustein kommt: Tasten mit Beschriftung dürfen den Radius nicht zur Pille überschreiben (Symboltasten dürfen rund sein).

## 24.12.2026: Am Handy keine Leiste oben (Karte EFFE3B3A, f-ec250545)

- Bestätigt (Lino 23.12. 10:27, Review CAB3B25F): „Mobile Leiste ganz oben für Assistenten und neue Aufgabe etc soll weg“.
- Umsetzung: Assistent, „+“ und Konto stehen in der unteren Leiste neben der Sprechtaste; die Zeile oben mit Logo und Lautsprecherlöchern entfällt. Eingeklappt (beim Herunterrollen) zeigt die Leiste wie bisher Bereich, Tagesanzeige mit Sprechtaste und Suche.
- Ersetzt: „Am Handy bleibt oben keine Leiste stehen: der Kopf scrollt mit“ (Eintrag „Fester Akzent und Seitenhülle“, #298) sowie aus 3B035C44 den Assistenten, „Neue Aufgabe“ und das Logo im Handy-Kopf. Grund: Linos Anmerkung nennt die Zeile selbst; eine mitscrollende Zeile ist weiter eine Zeile oben. Am Rechner bleibt alles.
- Ersetzt auch den ersten Eintrag dieser Karte („gelten als erledigt, Umbau nicht gebaut“): die Deutung war zu eng.

## 23.12.2026: Textfeld bleibt 36 px hoch (Karte 9C1AE0C6, f-19da4f06)

- Textfeld (`ui/input`) und Auswahlfeld sind gleich hoch (36 px); `component-catalog.spec.ts` prüft das.
- Grund: Filterleisten setzen beide nebeneinander, am Handy drückt jeder Pixel das Ergebnis unter die untere Leiste; Auftrag („Textfeld bleibt 36 px“). Auch die flache Form (`flat`, Board) ist 36 px.

## 23.12.2026: Deploy-Vergleich wählt per Schieber mit Punktzeichen (Karte 767067B2, f-1ba1c138)

- Bestätigt (Lino 23.12.2026, Kartentext): Der Schieber ersetzt das Auswahlfeld. Links Holen, Mitte Überspringen, rechts Hochladen, Überschreiben oder Löschen; ein kleiner Punkt heißt „geht bei dieser Datei nicht“. Farbe nur am gewählten Zeichen und beim Darüberfahren.
- Ausnahme zu „Kein Orange auf der Deploy-Seite“: Konflikt (Ausrufezeichen und das Wort) ist laut Karte orange, im hellen Design dunkler (`--conflict-text`).
- Technisch entschieden: kein zweiter Schalter, sondern `ui/segmented` um Zeichen, Farbton und leere Plätze erweitert; Zeichen in `ui/dot-glyph` (7×7, wie Toddler-Katalog). Farben als `--action-*` in `tokens.css`.
- Nachbesserung nach der Abnahme (24.12.2026): In den Zeilen des Vergleichs steht der Stand wie in der Vorlage als kleines farbloses Wort über dem Dateinamen, farbig nur „Konflikt“; Verlauf und Freigabe behalten ihre Marken. Der Fokusrahmen bleibt wie überall in der App in Textfarbe statt Orange wie in der Vorlage (Grund: „Orange nur für die Sprechtaste“, Lino 23.12.).
- Am Handy steht die gewählte Aktion klein unter dem Schieber (Vorschlag der Karte). Die Tabellenkarte schneidet nicht mehr ab, damit die Beschreibung am Zeichen sichtbar bleibt.

## 25.12.2026: Papierkorb für Karten (Karte 837D3736, f-92e0f662)

- Löschen ab „Bearbeiten“, 30 Tage wiederherstellbar, Agenten weiter nur mit Bestätigung. Regeln und Gründe: [ADR 0054](adr/0054-papierkorb-fuer-karten.md).

## 25.12.2026: Mehr sehen ab „Lesen“ (Karte 837D3736, f-28a92c53)

- Läufe, Pipeline und „Wer hat Zugriff“ ab „Lesen“; Rückfragen aus Läufen ab „Kommentieren“, Reviews ab „Bearbeiten“; Verbindungen sehen das Deploy-Ziel wie ihre Person, nie Passwort oder Schlüssel. Regeln und Gründe: [ADR 0055](adr/0055-sichtbarkeit-ab-lesen.md).
- Starten und Stoppen von Läufen folgt dem Startrecht (Karte 4F2C1AE5).

## 24.12.2026: Profilbild statt Kürzel (Karte B03E21B4, f-8076294d)

- Freigegeben (Lino 24.12.2026, „Ja, schnellspur“): Entwurf für Profilbild in Server, PWA und MCP.
- Hochladen als JSON mit Base64 statt Rohdatei. Grund: Schreibende Aufrufe mit Sitzungscookie müssen `application/json` sein (CSRF-Schutz); keine Ausnahme dafür.
- Versionskennung aus dem Inhalt (SHA-256, gekürzt). Grund: gleiche Datei bleibt im Zwischenspeicher, jede Änderung bekommt eine neue Adresse.
- Sichtbar für die Person selbst, angenommene Teammitglieder, Personen mit gemeinsamem Projektzugriff und Administratoren; offene Einladungen zählen nicht. Über MCP fremde Bilder nur innerhalb der freigegebenen Projekte der Verbindung.
- Handy: rundes Bild in der eckigen Taste unten. Kommentare: 36 px links neben Name und Text wie im Entwurf; Agenten behalten ihr Symbol in der Namenszeile.
- Kürzelfarbe von 38 % auf 33 % Helligkeit abgedunkelt. Grund: Weiße Kürzel erreichen so bei jedem Farbton 4,5 : 1.
- Hinweistext nennt zusätzlich die Administratoren. Grund: Sie sehen die Bilder in der Kontoverwaltung.

## 24.12.2026: Deploy-Vergleich nach Ordnern (Karte 95F4A4B2, f-f0875139)

- Bestätigt (Lino 24.12.2026): Aufbau, Texte und Bedienung wie im Entwurf `docs/skizzen/deploy-folders.html`; auf Schnellspur gebaut.
- Technisch entschieden: Ein Plan fasst bis 5000 Dateien; der Lauf arbeitet in Durchgängen zu höchstens 500 Dateien und 64 MB Sicherung. Grund: Ein Ordner bleibt ein Plan, also eine Rückfrage, ein Verlaufseintrag und ein „Rückgängig“. Die Sicherung je Plan ist auf 256 MB begrenzt; Inhalt je Plan bleibt bei 16 MB.
- Leere Ordner entfernt der Lauf mit `rclone rmdir` (tiefste zuerst, nie den Basispfad), erst nach dem Nachlesen und nicht beim Zurücknehmen eines Uploads. Grund: Ein Upload-Rückweg soll keine Ordner abräumen, die es vorher schon leer gab.
- Start wie im Entwurf (Abnahme 24.12.2026): offen sind nur oberste Ordner mit Entscheidung (lokal nicht vorhanden oder Konflikt, bis 20 Dateien) und Ordner, die nur einen Ordner enthalten; alle anderen und alle Unterordner sind zu. Eine Suche klappt auf. Was die Person aufklappt, bleibt nach einem neuen Vergleich offen.
- Ein Ordner ohne wählbare Datei bekommt keinen Schieber, sondern einen Satz („Konflikt: je Datei wählen“, „bleibt auf dem Server“). Beim reinen Löschen entfallen Sicherungssatz und Quelle; „Alle Dateien anzeigen“ bleibt, damit man vor dem Löschen Namen prüfen kann. Ein Ordner wirkt nur auf angezeigte Dateien; Konflikte und geschützte Dateien entscheidet er nie; „Holen“ lässt Dateien aus, die schon in einem Pull Request liegen.
- Wie im Entwurf: Geschützte Dateien heißen „Geschützt“ (bisher „Gesperrt“; „Gesperrt“ bleibt für gesperrte Pläne), am Handy entfällt die Server-Spalte außer bei Konflikten, und die Dateiliste der Rückfrage ist zugeklappt.
- Die Rückfrage vor dem Löschen ist die vorhandene Freigabe-Karte, über der Liste und nach Ordnern zusammengefasst, statt eines zweiten Dialogs (nichts doppelt).
- 24.12.2026 (Abnahme B9, B11, B12): Unter 1024 px bekommt die Namensspalte mehr Platz als die Server-Spalte und die Ordner-Einrückung bleibt klein wie am Handy, damit Dateinamen am Tablet ganz bleiben. „0 hochladen“ entfällt. Das Holen-Zeichen eines Ordners ist grün, wenn jedes Holen nur eine Datei hinzufügt, wie bei den Dateien darunter.

## 25.12.2026: Kachel „Auslastung“ lädt mit Platzhalter (Karte 673E095E, f-669502b9)

- Entscheidung (nur PWA): Beide Zeilen („Agenten im Einsatz“, „Plätze belegt“) stehen von Anfang an mit ihrer Beschriftung; nur die Werte sind Platzhalter. Ohne Platz-Meldung bleibt die Zeile mit „keine Angabe“ stehen, statt zu verschwinden. Die Lage-Zeile darunter zeigt beim Laden Platzhalter in der Form einer üblichen Meldung und merkt sich die letzte Antwort wie die übrigen Kacheln.
- Grund: Kartentext „Platzhalter ohne Springen“. Eine Zeile, die erscheint oder verschwindet, verschiebt alles darunter.
- Grenze: Beim allerersten Besuch ohne jede Meldung eines Rechners wird die Kachel unten um den Hinweistext größer; vorher ist nicht bekannt, ob es eine Meldung gibt.

## 26.12.2026: Kachel „Auslastung“, Nacharbeit nach Abnahme (Karte 673E095E, f-669502b9)

- Scheitert der Abruf der Plätze, zeigt die Kachel die Fehlermeldung mit „Erneut versuchen“ statt „keine Angabe“. Die Lage-Fläche hat eine Mindesthöhe, damit die Kachel auch ohne Meldung eines Rechners nicht wächst (ersetzt die „Grenze“ vom 25.12.).
- Offen (Frage ans Brain): Beim allerersten Laden rutscht die Kachel als Ganzes nach unten, weil die Platzhalter der Kacheln darüber niedriger sind als deren Inhalt. Angenommen: eigene Karte, hier gilt „in der Kachel springt nichts“.
- Befund B3 der zweiten Abnahme: „Erneut versuchen“ in der Kachel lädt auch die Meldung des Rechners; deren Fehlerzeile sagt, dass der nächste Versuch in einer Minute startet. Kein zweiter Knopf in derselben Kachel.

## 23.12.2026: Kalender-Monat: Raster ab 1280 px, „heute“ im Blick (Karte 06072E95, f-51ea3e18)

- Ab 1280 px Fensterbreite ist der Monat immer ein Raster; die Umschaltung auf Tageszeilen nach Spaltenbreite (unter 576 px) gilt nur darunter. Grund: Ein sichtbarer Rollbalken nahm dem Raster die 12 px Reserve.
- Unter 1280 px rückt beim Öffnen des Monats und nach „Heute“ der heutige Tag ins Bild, sobald die Einträge geladen sind, und zeigt alle seine Einträge (nicht nur drei). Am Rechner bleibt die Seite stehen.

## 23.12.2026: Umschalter der Projektseite zeigt wieder alle Ansichten (Karte 021B3BA3, f-dc90fda2)

- **Entscheidung:** Am Rechner stehen Board, Liste, Überblick (nur Projektmanagement), Chat und Deploy (nur mit Deploy-Ziel) im Umschalter, am Handy Board, Liste, Chat. Im Menü „⋯“ steht nur, was nicht im Umschalter steht. Grund: Lino 23.12. („da fehlt Überblick und Deploy … und Chat“). Ändert den Eintrag „Projektkopf ist eine Zeile“ (3B035C44): Umschalter mehr als Board und Liste. „Neue Aufgabe“ steht seit 92A55DE9 nicht mehr im Kopf.
- **Schmales Fenster:** Die Zahl der Segmente richtet sich nach der Breite des Projektkopfs (92 px je Segment, mindestens 3); hintere fallen ins Menü, die offene Ansicht bleibt immer im Umschalter.
- **Nichts springt:** Ob ein Projekt ein Deploy-Ziel hat, merkt sich das Gerät im Ansichtsspeicher. Beim allerersten Besuch wird der Umschalter erst gezeichnet, wenn die Ziele gelesen sind (kein zusätzlicher Aufruf vor dem ersten Inhalt, Karte 2DAB7BBE).

## 25.12.2026: Deploy-Nacharbeiten (Karte D091535A, f-d39b52e5)

- **Wer das ändern kann:** Der Satz nennt, wem das Projekt gehört (bei Team-Projekten die Administration des Teams), nicht fest „Lino oder Teammitglied“. Grund: Die Namen aus der Karte gelten nur für diese Instanz, und Karte 5FB995A1 (PR #362) legt für alle Sperren dieselbe zuständige Stelle fest. Weitere Verwaltende werden Lesenden nicht genannt.
- **Ein Satz je Sperre:** Der gesperrte Knopf „Deploy starten“ mit dem Satz ersetzt „Zum Vergleichen brauchst du …“ und „Freigeben dürfen Personen …“. Ein Plan-Link zeigt Lesenden dieselbe Erklärung statt einer Ladekarte ohne Ende.
- **Ziel testen (MCP):** `test_deploy_target` verlangt `projects:write`, weil der Test eine Probedatei auf dem Server schreibt.
- **„Interne Deploy-Ziele“ entfernt** (`security.deployPrivateTargets`, `DEPLOY_PRIVATE_TARGETS`): ohne Wirkung seit 3.12. Ein noch gesetzter Wert stört den Start nicht.

## 24.12.2026: Board-Nachlese (Karte 9E99565E, f-c71c2de7)

- **Unter der Sprechtaste steht „Kein Anruf“ bzw. „Anruflimit“** statt „Aus“, „Gesperrt“, „Limit“. Grund: Abnahme f-df12ddf4, die Wörter hatten ohne Bezug keinen Sinn; der genaue Grund steht weiter im Hinweis.
- **Seitenleiste am Tablet: etwas engere Ränder**, Breite bleibt. Grund: mit „wartet“-Marke war „Hofladen-Webshop“ gekürzt; breiter ginge nur auf Kosten jeder Seite (Leiste und Seitenfläche teilen sich 288 px).
- **Projektname am schmalen Handy etwas kleiner** statt umbrechen, damit „⋯“ daneben bleibt.
- **Wer nur lesen darf, sieht im Projektkopf keine Zahl wartender Fragen.** Grund: Abnahme f-c71c2de7, das Board zeigt diese Frage nur, wenn man antworten darf.
- **Ein Board ohne eine einzige Aufgabe zeigt „Erste Aufgabe anlegen“** in der ersten Spalte. Grund: die Eingabezeile erscheint sonst erst beim Überfahren und fehlt am Handy.

## „Läuft gerade“ für Konten ohne eigenen Rechner (30.12.2026, Karte 9584F344, f-6849e409)

- Eigener Endpunkt `GET /v1/running-work` statt Filtern der Rechner- oder „Jetzt“-Antwort: die Antwort hat gar keine Felder für Rechner, Konten oder Bearbeiter, so kann nichts durchrutschen.
- „Kein eigener Rechner“ heißt: `GET /v1/machines` ist leer. Kein neuer Menüpunkt; der bestehende Eintrag heißt dann „Läuft gerade“.
- „Braucht dich“ folgt derselben Regel wie die Zuständigkeit sonst (wer darf und ist gemeint). Wer nur lesen darf, sieht eine Karte mit offener Prüfung als „Wird geprüft“; eine wartende Karte ohne laufende Arbeit erscheint für ihn nicht.
- „Wird gebaut“ braucht ein Lebenszeichen in den letzten 30 Minuten, wie „Läuft gerade“ auf „Jetzt“.
- Zugänge eines Runner-Laufs (`RunMCPToken`) bekommen `get_running_work` nicht: ein Lauf braucht die Übersicht nicht.
- Der Weg „Claude Code verbinden“ steht nur im leeren Zustand (im Entwurf nicht vorgesehen; ohne ihn gäbe es für neue Konten keinen Hinweis mehr).
- Nach der Abnahme: „Rechner“ erscheint erst, wenn der Server einen Rechner gemeldet hat; die letzte Antwort wird je Konto im Browser gemerkt. Grund: Wer keinen hat, soll den Namen auch beim Laden und bei einem Fehler nie sehen. Preis: Beim ersten Besuch auf einem Gerät heißt die Seite eines Rechner-Besitzers kurz „Läuft gerade“.

## Rechner-Ansicht ohne inaktive Projekte (31.12.2026, Karte E75AC633, f-50fa3daf)

- **Entscheidung (Lino 30.12.):** Links im Flussbild stehen nur Projekte mit laufender oder wartender Arbeit; ein Knopf blendet die übrigen ein. Ersetzt im Eintrag „Rechner-Ansicht“ und im Inventar, dass auch Projekte ohne Arbeit auf einem Rechner immer im Bild stehen.
- „(n)“ nennt alle Projekte, die der Knopf danach zeigt, nicht nur die verborgenen. Grund: passt zu „Alle Projekte zeigen“.
- Der Knopf steht unter dem Flussbild, als stille Taste aus dem Katalog; die Wahl gilt nur, solange die Seite offen ist. Grund: Ausgangslage ist immer die ruhige Ansicht.
- Ohne laufende Arbeit sagt die linke Spalte „Gerade ist kein Projekt aktiv.“. Grund: eine schwarze Hälfte sieht kaputt aus.
- Nach der Abnahme: Mit „Wartet auf mich“ blendet das Bild nichts aus; ohne wartendes Projekt steht dort „Gerade wartet kein Projekt auf dich.“. Grund: Lino 30.12. „nichts versteckt, was auf Lino wartet“. Der Knopf fehlt, wenn er am Bild nichts ändern würde.

## Projekt löschen räumt die Rechner-Vorgeschichte mit ab (26.12.2026, Karte E4213909, f-4de87dd3)

- Entscheidung: Projektlöschen entfernt Aufträge samt Läufen und die Runner-Bindungen des ganzen Teilbaums. Ist ein Auftrag offen (wartet, übernommen, läuft, wartet auf Antwort), wird nichts gelöscht und die Oberfläche nennt den Weg zum Abbrechen (409 `project_has_open_agent_job`). Dieselbe Regel für „offen“ wie beim Papierkorb ([ADR 0054](adr/0054-papierkorb-fuer-karten.md)); ein abgebrochener, vom Rechner noch nicht bestätigter Lauf sperrt nicht, sonst bliebe ein Projekt an einem ausgeschalteten Rechner für immer hängen.
- Grund: Die Fremdschlüssel (`onDelete: .restrict`) endeten in „Etwas ist schiefgelaufen“. Wurde eine Karte verschoben, gehört ihr Auftrag auch zum alten Projekt: Diese Vorgeschichte geht mit, die Karte bleibt.

## „Jetzt“ liest Builds und Aktivität einmal für alle Projekte (27.12.2026, Lino-Auftrag L-74e0, f-8c04c3aa)

- `overview/now` liest die letzten 5 Builds und 10 Ereignisse je Projekt mit je einer Abfrage mit Rang je Projekt
  (`ROW_NUMBER() OVER (PARTITION BY project_id …)`), statt mit drei Abfragen je Projekt. Grund: 100 Abfragen bei
  25 Projekten. Weil das SQL von Hand geschrieben ist, filtert es Karten im Papierkorb selbst.
- Ein ISO-8601-Formatter für alle Datumswerte statt eines neuen je Wert (24 bis 41 % der Rechenzeit). `Date.ISO8601FormatStyle`
  verworfen: schneidet Millisekunden ab statt zu runden (19 840 von 40 007 Testwerten weichen ab).
- Kein Zwischenspeicher (wie am 24.12. entschieden). Werte: `docs/belege/perf-ranking/README.md`.

## Rechner-Ansicht statt Pipeline-Übersicht (26.12.2026, Karte 4DB2D02B)

- **Entscheidung (Lino 25.12., L-401f):** Die Seite „Rechner“ ersetzt die Flow-Ansicht ganz; `/pipeline` leitet weiter, die Pipeline je Karte bleibt. Inventar: `docs/MACHINES.md`.
- **Name „Rechner“** statt „Jetzt“ aus der Vorlage. Grund: eine Seite „Jetzt“ gibt es schon; jede Funktion steht genau einmal da.
- **Eigener Scope `machines:write`, Schreiben nur über MCP.** Grund: wer nur Aufgaben bearbeiten darf, soll nichts über Rechner behaupten; das sendende Skript ist ohnehin ein MCP-Client.
- **Zuordnung Aufgabe → Rechner kommt aus der Plätze-Meldung** (`machine`), keine zweite Meldung. Grund: frühere Entscheidung „Plätze-Meldung additiv erweitern“.
- **Die vier Standardrechner erscheinen erst nach einer Meldung des Kontos.** Grund: andere Konten sollen keine fremden Gerätenamen sehen.
- **Werte älter als 15 Minuten gelten als unbekannt.** Grund: wie bei den Plätzen; ein alter Messwert täuscht.
- **Entfallen:** fliegende Karten, Tor-Animation, Zahl „Unterwegs“ (die Stationen nennen ihre Zahlen), Projekt-Chips (Projekt im Bild antippen).
- **„Läuft am längsten“ zeigt die vier ältesten Aufgaben, auch wartende** (wie die Vorlage); frisch gestartete stehen im Stationsblatt und beim angetippten Rechner.
- **Unbekannter Arbeitszustand wird nicht mehr als „Belegt“ ausgeschrieben.** Grund: die Zeile sagte nichts und steht nicht in der Vorlage.
- **Kein TestFlight-Build.** Grund: die Apple-App hat keine Pipeline-Übersicht (nur die Pipeline je Karte, unverändert); die neuen Felder der Plätze-Meldung überliest sie.
- **Eine reine Melde-Verbindung bekommt nichts zurück als `{written, removed}`**, Meldungen eines Kontos laufen nacheinander (Obergrenze 20 Rechner).
- **27.12.: Stationen „Wartet auf Platz“ und „Wartet auf Antwort“** statt „Bereit“ und „Wartet“ (Abnahme). Grund: „warten“ oben und „Wartet 0“ unten widersprachen sich scheinbar; ein Ding, ein Wort.
- **27.12.: Flussbild bei sehr großer Schrift als Liste ohne Linien.** Grund: zwei Spalten schneiden Namen ab; die Zeilen in jedem Feld sagen dasselbe wie die Linien.
- 27.12.: Laufende Testläufe und Prüfungen mit Rechnerangabe zählen als laufend; „wartet auf Platz“ gilt nur für die gleichnamige Station. Warten auf Personen erscheint nicht am Rechner.

## Leere Kacheln der Startseite ohne grauen Kasten (26.12.2026, Karte 20955E30)

- **Entscheidung (Lino 26.12. 20:07, „Ohne Kasten“):** Die leeren Kacheln „Für dich“ und „Ablauf“ zeigen nur den Satz, linksbündig. Der Hinweis in „Auslastung“ heißt „Rechner unter Agenten koppeln.“; beide Zeilen darüber bleiben (Entscheidung 25.12.).
- **Umsetzung:** `empty-state` bekommt `plain`; ohne die Angabe sieht er aus wie bisher. Grund: Die übrigen leeren Kacheln und Seiten behalten den Kasten, und Seiten nutzen nur Bausteine aus dem Katalog.

## Browser-Tests auf `main` wieder grün (26.12.2026, Karte 7A066404)

- Eine schon gesehene Karte und ihr Planungsblock stehen vor dem ersten Zeichnen da (`$effect.pre`, Planung aus `viewCache`); die Systemmeldung in „Start“ wird mit den Hauptseiten vorgeladen. Grund: Beides ließ kurz einen Platzhalter aufblitzen (`nav-denksekunde`, `speed`).
- Der Handy-Test der unteren Leiste (`lists-design`) blendet den Rollbalken samt freigehaltenem Streifen (`scrollbar-gutter`) aus. Grund: Headless-Linux reserviert dafür 15 px, ein Handy legt ihn über die Seite; an der Oberfläche ändert sich nichts.
- Tests wählen das Label-Feld als Auswahlfeld (`combobox`), weil Taste und Feld seit dem 25.12. denselben Namen „Label hinzufügen“ tragen.

## Neue Startseite auf GitHub Pages (26.12.2026, Karte F911E714)

- **Entscheidung:** Die Startseite ist die von Lino am 26.12. freigegebene Seite (`docs-site/home.html`, Schriften und Bild unter `docs-site/assets/`). Die Doku-Seiten bleiben und bekommen dasselbe Aussehen (Geist, Grau, Orange, Punkte-Logo). `docs-site/check.mjs` prüft beides vor dem Veröffentlichen in Chromium, Firefox und WebKit.
- **Offen:** Die Seite nennt AGPLv3 (Lino 23.12./25.12.), das Repository hat noch keine `LICENSE` (Karte FB3851BF). Englische Fassung und frisches Board-Bild folgen.


## Entscheidungsstapel (26.12.2026, Karte 8D7100AF)

Vorgaben von Lino (26.12.2026):

- **Neueste oben.** Ein Baustein an zwei Stellen: in „Für dich“ alles, im Überblick eines Projekts nur dieses Projekt. Er ersetzt die heutigen Listen. **Seit 29.12. anders** (unten, 2D66CC0A).
- **„Später“** stellt die Karte nur in der laufenden Ansicht hinten an: kein Server-Aufruf, kein Feld, keine Wiedervorlage. Neu geöffnet gilt wieder neueste zuerst.
- **„Rückgängig“** holt auch eine zurückgestellte Karte nach vorn. In der Web-App Taste und Cmd+Z, kein Schütteln.

Entscheidungen bei der Umsetzung (Begründung):

- **Eine Entscheidung geht 8 Sekunden später an den Server** (`HOLD_MS`), die Seite hält sie selbst zurück. Grund: Antworten haben am Server kein Rückgängig; so braucht es weder Feld noch Zustand. Beim Verlassen der Ansicht wird sofort gesendet (`keepalive`). Reviews lassen sich danach noch über das Server-Rückgängig (ADR 0027) mit derselben Taste holen; das 30-Sekunden-Banner aus Karte 4411DBA1 erscheint aus dem Stapel nicht, weil es doppelt wäre.
- **Neuer Lese-Endpunkt `GET /v1/decision-stack`** (MCP `get_decision_stack`), Vertrag `contracts/decision-stack.yaml`. Grund: `needsYou` im Feed ist auf 10 begrenzt, nach Art sortiert und ohne Bilder; `/v1/decisions` ist vom Entscheidungsprotokoll belegt.
- **`tapOnly` entscheidet der Server** (`TapOnlyRule`): Wörter für Löschen, Hochladen, Veröffentlichen und Kosten in Frage, Antworten, Titel oder Zusammenfassung, und jede Planfreigabe (sie startet Agent-Arbeit). Dann weder Wischen noch Ja/Nein-Taste. Grund: Der Server kann nicht wissen, was ein „Ja“ auslöst; die Regel irrt lieber zum Antippen. Sie ist eine Wortliste und findet nicht jede Umschreibung.
- **Wischen:** rechts Ja, links Nein, unten Später (am Finger nur am Kopf der Karte, sonst rollt die Seite). Ja/Nein nur bei Reviews ohne Varianten und bei Rückfragen mit genau „Ja…“/„Nein…“; sonst sind die Antworten die Tasten. „Nein“ beim Review fragt nach dem Änderungswunsch.
- **Eine neuere Karte schiebt sich nicht unter den Finger:** wer die oberste berührt oder beschreibt, behält sie; „n neuere ansehen“ holt die neuen.
- **Löschanträge, Verbindungs-, Rollen- und Assistenz-Anfragen** stehen nach Zeit mit ihren bisherigen Tasten im selben Stapel von „Für dich“ (nur Antippen). Wartende Uploads bleiben darüber als Verweis. Blockierte und fällige Aufgaben sowie zugewiesene Karten sind keine Entscheidungen und stehen darunter.
- **Mit Karte `229A5A87` (neueste zuerst, auf `main` seit 27.12.2026):** Die Server-Felder (`cutPlans`) bleiben; die Web-App liest sie nicht, weil Fragen, Reviews und Pläne aus `get_decision_stack` kommen und dort erst ab 100 gekappt wird (nicht bei zehn).
- **Nach der Abnahme (27.12.2026):** (1) „Rückgängig“ gibt es im Stapel nur als Taste der Karte; die Einblendung meldet nur noch und steht am Handy oben. Grund: zwei Wege zum Selben, und unten lag sie auf den Tasten (Karte `4411DBA1`: nichts Wichtiges verdecken). (2) Im Abschnitt „Entscheiden“ stehen Hinweiszeile, Kennzahlen und Abgleich auch am Rechner nicht. Grund: die Tasten sollen ohne Scrollen sichtbar sein. (3) „Danach“ nennt bei Anfragen den Satz der Anfrage, nicht nur den Dateinamen. (4) CI: Bei Stufe „full“ laufen die geänderten Browser-Specs zusätzlich gegen den Server dieses Commits (`web-e2e-branch`). Grund: der Job `web-e2e` nutzt das Image von `main` und kennt neue Endpunkte nicht.
- **Der Umschalter „Nur an mich / Ganzes Team“ entfällt**, ebenso die Reiter „Offene Fragen“ und „Reviews“ im Projekt-Überblick (jetzt „Entscheiden“).
- **Folge, für Lino sichtbar:** Die Sammelfreigabe mehrerer Reviews gibt es in der Web-App nicht mehr (REST und MCP bleiben). Ersetzt den Satz „Sammelfreigabe … im Überblick eines Projekts“ vom 22.12. Grund: Der Stapel ersetzt die Listen, eine zweite Liste daneben wäre doppelt.
- **Vorlage:** `berichte/todolino-entscheidungen/entwurf.html` (liegt im Orchestrator) war in der ersten Runde nicht lesbar; seit dem 27.12. ist sie verbindlich und übernommen (siehe unten).

### Zweite Runde (27.12.2026, f-5b3e9306)

- **Wischen nur mit ausdrücklicher Markierung:** Der fragende Agent setzt `harmless: true` bei Rückfrage oder Review. Nicht gesetzt = nur Antippen; die Wortliste bleibt als zusätzliches Veto. Grund: Eine Wortliste erkennt nicht jede Umschreibung von Löschen, Hochladen oder Kosten. `tapOnly` rechnet weiter der Server, die Apps ändern nichts.
- **„Empfehlung“ nur, wenn der Agent eine nennt** (`recommendation`). Keine Antworttaste ist hervorgehoben. Grund: Der Server darf keine Wahl vorschlagen, die niemand getroffen hat, erst recht nicht beim Löschen.
- **Projekt-Überblick und MCP zeigen dieselben Punkte wie „Für dich“**, auch Lösch-, Rollen- und Zugriffsanfragen (`requests`). Jede Person und jeder Zugang sieht nur, was schon vorher sichtbar war. Handbuch 1.117.0, `oauth-mcp` 1.53.0.
- **Aufbau nach Linos Entwurf:** Bildschirmbild, Zeile mit Art, Projekt und Alter, Frage, Tasten, darunter „Rückgängig“ und „Antworten“; „Danach“ und „Gerade entschieden“ daneben (am Handy darunter). Ohne Bild entfällt die Bildfläche, statt einen leeren Rahmen zu zeigen.
- **Taste „Ändern“ beim Review** statt „Änderungen verlangen“: Die lange Beschriftung brach am Handy mitten im Wort.
- **Neue Tastenart `talk`** im Katalog für „Antworten“ (Entwurf: orange).
- **Die Karten im Board entscheiden nichts mehr,** sie zeigen „Rückfrage wartet“ oder „Review wartet“ und öffnen die Aufgabe. Grund: Jede Entscheidung gibt es nur einmal.
- **Am Handy** stehen unter „Entscheiden“ keine Zählerzeile und kein Abgleichstand, die Umschalter sind einzeilig. Grund: Die erste Karte samt Tasten soll ohne Scrollen sichtbar sein.

### Stapel sendet über den Baustein „sofortige Wirkung“ (28.12.2026, f-5b3e9306)

- **Senden, Zurücknehmen bei Ablehnung und getippter Text laufen über `instant.run`** (Karte AC2D6402, seit 28.12. auf `main`), kein zweiter Weg. Grund: Auftrag; ein Baustein. Ein abgelehnter eigener Text übersteht damit auch das Neuladen, und keine Taste wartet auf Listen.
- **Die 8 Sekunden Rückhalt bleiben im Stapel** (`DecisionHolds`): Der Baustein sendet sofort und kennt kein „Rückgängig“.
- **`settle` bleibt** für die anderen Ansichten und Zähler (siehe AC2D6402).

### Stapel nur noch auf „Für dich“ und dort abschaltbar (29.12.2026, Karte 2D66CC0A, f-1eb28321)

Vorgabe von Lino (29.12.2026): Der Stapel steht nur noch auf „Für dich“ und lässt sich dort abschalten; der Projekt-Überblick bekommt die alten Listen zurück. Ersetzt vom 26./27.12.: „Ein Baustein an zwei Stellen“, den Wegfall der Reiter „Offene Fragen“/„Reviews“ und „Die Sammelfreigabe … gibt es in der Web-App nicht mehr“. Die Sammelfreigabe im Projekt-Überblick (22.12.) gilt wieder.

Entscheidungen bei der Umsetzung (Begründung):

- **Schalter „Als Stapel“** steht oben auf „Für dich“, in beiden Darstellungen an derselben Stelle. Aus zeigt die frühere Liste mit „Nur an mich / Ganzes Team“ und denselben Tasten. Grund: kein zweiter Ort in den Einstellungen (jede Funktion genau einmal).
- **Die Wahl liegt am Konto** (`forYou.decisionStack` im Einstellungsdokument, Standard an; MCP `get_settings`/`update_settings`). Grund: gilt auf allen Geräten. Ein Gerät ohne eigene Wahl sendet das Feld nicht, so überschreibt ein offener Tab keine Änderung per MCP; ältere Apps, die es weglassen, ändern nichts (additiv, Handbuch 1.119.0, `oauth-mcp.yaml` 1.55.0).
- **Lösch-, Rollen- und Zugriffsanfragen** stehen in der Web-App in „Für dich“ (beide Darstellungen), nicht mehr im Projekt-Überblick: die alten Listen kannten sie nicht, und sie sollen nicht doppelt erscheinen. MCP `get_decision_stack` bleibt unverändert, auch mit `projectID`.
- **Board-Karten entscheiden weiter nichts,** sie öffnen die Aufgabe.
- **Voller Browser-Lauf auf 5 Linux-Runnern** (Nachtrag, `e2e.yml`): Ein Runner brauchte über 100 Minuten und wurde abgebrochen. Statt die Zeitgrenze zu erhöhen, verteilt `E2E_SHARD` die Läufe reihum; ein Test belegt, dass zusammen die ganze Liste läuft. Gezielte Läufe (`specs`) bleiben auf einem Runner.

## 26.12.2026: „Für dich“ zeigt die neuesten Fragen, Reviews und Pläne zuerst (Karte 229A5A87, f-48fa4710)

- **Entscheidung (Lino 26.12.):** Fragen, Reviews und wartende Pläne stehen gemeinsam nach Datum, neueste oben, bei „Meine“ und „Alle“. Das Kürzen (Feed: 10, `GET /v1/for-me` und MCP `list_for_me`: `limit`) trifft die ältesten. Grund: Vorher fielen die neuesten weg.
- **Blockierend ist nur eine Kennzeichnung.** In „Alle“ steht an der Karte jetzt „blockiert die Arbeit“, weil die Stellung oben es nicht mehr zeigt. Ersetzt die Reihenfolge „blockierende Fragen zuerst“.
- **Blockierte, überfällige und fällige Aufgaben stehen darunter,** in sich unverändert (älteste zuerst). Grund: Der Auftrag ändert nur die Reihenfolge der Entscheidungen.
- **Nicht in diesem Schritt:** Nachrücken, „Mehr laden“ und die Apple-App (Entscheidungsstapel, Karte 8D7100AF). Wirkt erst nach Linos Deploy.
- **Mit dem Entscheidungsstapel (8D7100AF, gleicher Tag):** In der Web-App ersetzt der Stapel die Ansichten „Meine“/„Alle“; die Reihenfolge neueste zuerst gilt dort unverändert.

- **Eigene wartende Pläne (27.12., f-fba2d0ec):** Die Kürzung auf 10 nimmt „Meine“ keinen Plan weg; der Feed liefert die abgeschnittenen Pläne, die das Konto betreffen, zusätzlich als `cutPlans` (Feed 1.6.0, additiv). Grund: „Meine“ liest Pläne aus dem Feed; „Alle“ bleibt unverändert bei 10. Befund B4 der Abnahme f-48fa4710.

## 30.12.2026: Kartenmodi Normal, Schnellspur, Zerg (Karte E0F78191, Teil 1)

- Auftrag: Modi wie im freigegebenen Entwurf (Lino 29.12.); Zerg starten darf vorerst nur Lino. Schnittstelle: `docs/TASK-MODES.md`.
- **Kontingent-Besitzer = ältestes Administratorkonto** (wie beim Start des API-Zugangs). Grund: keine zweite Rechteverwaltung für ein Konto; ein Schalter folgt erst, wenn mehrere Konten ein Kontingent haben.
- **Zerg startet nie über MCP**, auch nicht mit Linos Verbindung. Grund: Agents handeln mit seiner Verbindung; der Server kann „von sich aus“ sonst nicht erkennen.
- **Beenden und Ändern einer Zerg-Karte nur durch den Besitzer.** Grund: sein Kontingent, seine Entscheidung.
- **Modus ist ein Feld der Karte ohne neue Version.** Grund: Ein Moduswechsel soll keinem Agenten mit `update_task` einen Konflikt bescheren.
- **Board-Reihenfolge bleibt** (Spalten und Ziehen unverändert); die Zerg-Karte fällt durch ihr Aussehen auf. Die Vergabereihenfolge liefert `get_task_modes`.

## 26.12.2026: Knöpfe wirken sofort (Karte AC2D6402, Teil A, f-a1c8ed67)

- **Entscheidung:** Ein Tipp zeigt sein Ergebnis sofort, der Server erfährt es im Hintergrund. Grund: Lino 26.12. („es sind nur maximal 3s aber es hängt halt noch“).
- **Ein Baustein:** `web/src/lib/instant.svelte.ts`. Angezeigt wird immer der letzte Stand vom Server mit den laufenden Änderungen darüber; der Serverstand selbst wird nie verändert. Deshalb nimmt eine Ablehnung nur die eine Änderung weg, und alles, was inzwischen getippt wurde, bleibt.
- **Karten:** Alle Ansichten zeigen Karten über `web/src/lib/taskChanges.ts`. Eine Änderung im Kartenfenster steht damit im selben Moment in Liste, Board, Eingang und Zählern.
- **Reihenfolge:** Änderungen an derselben Karte gehen nacheinander hinaus, jede mit der neuesten Version. Verschiedene Karten gehen gleichzeitig, nur Verschiebungen auf einem Board nacheinander (sonst stimmt die Stelle nicht).
- **Ablehnung:** Der Hinweis nennt den Eintrag. Er liegt am unteren Rand (am Handy über der Tableiste) über der Seite und verschiebt nichts (27.12., Grund: sonst traf der nächste Tipp eine andere Karte; oben verdeckte er „Mehr Optionen“ im Projektkopf, gefunden vom vollen Browser-Lauf 52160518541). Getippter Text geht zurück ins Feld; steht dort schon neuer Text, wartet er daneben mit „Wieder einsetzen“, jede abgelehnte Fassung für sich.
- **Verlorene Antwort (28.12., Abnahme f-c7c88788):** Ohne Antwort (Netz weg, 408, 502, 504) heißt es nie „nicht gespeichert“. Legt die Aktion aus Getipptem einen Eintrag an (Karte, Kommentar, Kriterium, Unteraufgabe, Meilenstein), liest die Web-App die Liste nach: Eintrag da = gespeichert; nicht da = abgelehnt; Server nicht erreichbar = „Unklar“, und vor dem nächsten Senden desselben Textes wird erst nachgesehen (auch nach dem Neuladen). Grund für Nachlesen statt Vorgangsnummer: Nur Kommentare haben serverseitig einen Idempotency-Key; so bleibt es eine reine Web-Änderung mit einem Weg für alle. Bei der Schnelleingabe werden Datum, Priorität, Wiederholung und Label an der gefundenen Karte nachgeholt; gelingt das nicht, sagt die Seite, dass sie fehlen, behält den Text und holt sie beim erneuten Senden nach (keine zweite Karte).
- **Abgelehnter Projektname/-beschreibung (28.12.):** Der Kasten mit dem Text liegt über der Seite am unteren Rand und nennt den Grund; der Seitenhinweis entfällt dafür, solange das Projekt offen ist.
- **Titel und Beschreibung** (27.12., Kartenkommentar 26.12.): Das Feld bleibt offen, der Text bleibt, der Grund steht am Feld mit „Nochmal speichern“ und „Verwerfen“. Ein zweiter Hinweis erscheint nur, wenn die Karte schon zu ist.
- **Zeitleiste** (27.12.): Ist die Detailansicht schon zu, nennt der Hinweis der Seite die Karte.
- **Seite eines Projekts** (27.12.): Der gemerkte Stand wird nur beim Wechsel des Projekts eingesetzt. Vorher setzte jedes erfolgreiche Speichern die Seite zurück und löschte den Hinweis auf eine gleichzeitig abgelehnte Änderung.
- **Kein Knopf wartet auf Listen.** Sie laden im Hintergrund, je Liste einmal für alle laufenden Änderungen. Ein Wächtertest (`web/tests/instantRule.test.ts`) hält das fest.
- **Bewusst weiter mit Warten**, der Druck ist sofort sichtbar: Hochladen, Löschen (Karte, Kommentar, Kriterium, Spalte, Projekt), Wiederherstellen, Verschieben in ein anderes Projekt, Spalten anlegen, Freigaben und Rechte, automatischer Start, Anmeldung, Formulare mit „Speichern“ in den Einstellungen.
- **Entscheidungen in „Für dich“** bleiben bei `settle.svelte.ts` (Karte 8D7100AF). Der Stapel kann `instant.run` für das Zurücknehmen übernehmen.
- **Seite neu laden oder schließen:** Eine abgeschickte Änderung kommt trotzdem an (`keepalive`, bis 60 KB gleichzeitig). Solange etwas unterwegs ist oder abgelehnter Text wartet, fragt der Browser vor dem Verlassen nach. Grund: Früher hielt die gesperrte Taste so lange auf; ohne sie brach ein schnelles Neuladen die Speicherung ab (gefunden von `project-head.spec.ts`).
- **Abgelehnter Text übersteht Neuladen** (27.12., Grund: „Text geht nie verloren“, Safari fragt am iPhone nicht nach): Er liegt je Konto im Speicher des Geräts, bis er gesendet oder verworfen wird; „Abmelden“ löscht ihn.

## 01.01.2027: update.sh holt sich selbst, geht zurück und rollt neu aus (Karte 9C84AFA3)

- Das Holen kommt aus dem gemeinsamen Teil `deploy/common/` (unveränderte Kopie aus `newsletter-rs`, Entscheidung 22.12. im Orchestrator), keine eigene zweite Lösung. PR 248 dort ist noch offen: kopiert ist Commit `483ad93`, die CI prüft dagegen, bis `main` den Ordner hat.
- `--rollback` ohne Migration: ein altes Image läuft auf dem neueren Schema. Ein Rückbau der Datenbank bleibt Restore aus der Sicherung.
- Automatische Sicherung nur mit `DB_CONTAINER`: die Datenbank ist extern, ohne Container auf dem Server kommt `backup-db.sh` nicht heran. Ohne die Variable bleibt die bisherige Nachfrage; `--yes` läuft wie bisher ohne Sicherung weiter.
- `settings.sh` „Anwenden“ nutzt `--redeploy`: nur die Einstellungen, ohne neue Skripte oder neuen Tag.

## 31.12.2026: Passwortwechsel und Passkey-Widerruf beenden die anderen Sitzungen (Karte 43C53D00)

- Entscheidung: Beides löscht alle anderen Sitzungen des Kontos, die eigene bleibt. OAuth-/MCP-Verbindungen und gekoppelte Rechner bleiben und werden in der PWA genannt. Einzelheiten und Gründe: [ADR 0010, Nachtrag](adr/0010-recovery.md).
- Offen: Registrierte Push-Geräte einer beendeten App-Sitzung bekommen weiter Mitteilungen (wie bisher bei „Alle anderen abmelden“); Geräte sind keiner Sitzung zugeordnet.
- Offen: `POST /v1/me/password` fragt nicht nach dem alten Passwort, und ein bereits erzeugter Kopplungscode für einen Rechner bleibt bis zum Ablauf (10 Minuten) gültig. Ein Formular zum Passwortändern gibt es in der PWA nicht (Entscheidung beim Brain).

## 31.12.2026: Telefone, altes Passwort und Kopplungscode nach Sitzungsende (Karte ECA2D9C1)

- Ersetzt die beiden „Offen“-Punkte darüber. Push/VoIP nur an Geräte mit geltender Sitzung; altes Passwort beim Ändern (Formular unter Anmeldung, Lino zu 16365C32); unbenutzte Kopplungscodes verfallen bei Passwort, Passkey-Widerruf, Wiederherstellung. Einzelheiten und Gründe: [ADR 0010, Nachtrag](adr/0010-recovery.md).
- Kein TestFlight-Build: Die Apple-App ist unverändert (sie registriert sich schon bei jedem Start neu), alles liegt in Server und PWA und wirkt erst mit dem Server-Deploy.

## 31.12.2026: Schnellzeile legt nichts doppelt an (Karte A6F71955, f-61692804)

- **Schon durch AC2D6402 behoben, kein Produktcode:** Die Zeile wird beim Absenden geleert, das zweite Enter trifft ein leeres Feld; bei Ablehnung kommt der Text zurück. Grund gegen eine zusätzliche Sperre: Sie hielte das Tippen des nächsten Titels auf.
- Kein TestFlight-Build: nur Web und ein Test, die Apple-App ist unverändert.

## 27.12.2026: Fragen und Reviews zum Vorladen ankündigen (Karte 48E56CE8)

- Auftrag zu C7C51871 (Lino 26.12.): Der Server ergänzt bei Fragen und Reviews `aps.content-available: 1`, damit die iPhone-App im Hintergrund laden kann. Der bisherige Hinweis bleibt sichtbar. Kennungen, Texte und die Einstellung „Inhalte anzeigen“ bleiben gleich, damit keine weiteren vertraulichen Inhalte auf dem Sperrbildschirm stehen.
- Die App-Umsetzung und der Nachweis auf dem iPhone gehören zu C7C51871. iOS entscheidet, wann es die App dafür aufweckt. Nach manuellem Beenden startet iOS die App dafür bis zum erneuten Öffnen nicht automatisch. [Apple-Dokumentation](https://developer.apple.com/documentation/uikit/uiapplicationdelegate/application(_:didreceiveremotenotification:fetchcompletionhandler:))

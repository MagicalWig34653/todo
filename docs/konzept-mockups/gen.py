import re
old=open('konzept.html').read()
css=re.search(r'<style>(.*?)</style>',old,re.S).group(1)
def fig(src,cap,check,w):
    return f'<figure style="width:{w}"><img src="img/{src}"><figcaption><b>{cap}</b><br>Hier prüfen: {check}</figcaption></figure>'
H=lambda *a:''.join(a)
fr=lambda *a:'<div class="fr">'+''.join(a)+'</div>'
P=[]
P.append('''<section><h1>Eine Übersicht: „Für dich“ als Leitstand</h1><p class="lead">Konzept, Stufe 1, überarbeitet nach der Nachprüfung · Karte „PWA: Jetzt und Für dich zusammenführen“ · Stand 06.12.2026</p>
<div class="box"><b>Die eine Frage an dich (Seite 10):</b> Soll die Seite aus Kacheln plus „Braucht dich“ bestehen und <i>ohne</i> „Läuft gerade“-Liste auskommen (Empfehlung), oder mit dieser Liste, ganz als Kacheln, oder erst mit festen Kacheln?</div>
<h3>Kurz gesagt</h3><ul>
<li><b>Eine Seite statt zwei.</b> „Jetzt“ und „Für dich“ zeigten teils dieselbe Warteliste und luden zusammen 41 Server-Aufrufe (105,7 KB). Beide nacheinander anzusehen dauerte auf dem Handy 4,3 s.</li>
<li><b>Sechs Kacheln in die Breite:</b> Plätze, Stockende Aufträge, Kontingent (mit 5-h-Fenster je Konto), Was limitiert gerade?, Was muss ich machen?, Releases &amp; Aktualisieren.</li>
<li><b>Du baust die Seite selbst</b> wie im thermoctl-Dashboard; das Layout liegt auf dem Server, PWA und Swift-App zeigen dasselbe.</li>
<li><b>Ruhe statt Flut:</b> Projekt ruhen lassen (zwei Schritte, Menü direkt am Auslöser), ein Sammeleintrag statt zwölf Löschanfragen, ruhiger Leerzustand. Agenten erfahren, dass ein Projekt ruht (Seite 6).</li>
<li><b>Ladezeit hat Vorrang:</b> hartes Budget 200 ms auf dem Handy, ohne Spinner (Seite 9). Heute: 542 ms bei der Kopfzeile, 825 ms bei den Kacheln.</li>
<li><b>Releases-Kachel mit Befund aus dem Quelltext aller 11 Server-Projekte</b> (Seite 8): nur 5 liefern heute eine Version, für 6 schlage ich eine Teilkarte vor.</li></ul>
<h3>Stand der Arbeit</h3><p>Es wird <b>nichts gebaut</b>, bis du freigibst. Ein früher gebauter Entwurf (PR #106) ist „Entwurf“ und wird nicht gemergt. Alle Bilder zeigen Beispieldaten; sie sind Mockups der geplanten Seite, kein Code.</p>
<p class="sm">Inhalt: 2 Ist · 3 Soll · 4 Die sechs Kacheln · 5 Selbstbau · 6 Ruhe · 7 Leerzustand, Sammeleintrag, Datenweg · 8 Releases · 9 Ladezeit und Budget · 10 Frage</p></section>''')
P.append('<section><h2>Ist: zwei Seiten, doppelt geladen</h2><p>„Jetzt“ (links) und „Für dich“ (rechts), hell und dunkel. Dieselben wartenden Karten stehen oben und unten.</p>'+
 fr(fig('ist-now-desktop.png','Ist „Jetzt“, Desktop hell','Zahlen oben, „Läuft gerade“ darunter','41%'),fig('ist-for-you-desktop.png','Ist „Für dich“, Desktop hell','Warteliste ähnelt der von „Jetzt“','41%'))+
 fr(fig('ist-now-desktop-dunkel.png','Ist „Jetzt“, Desktop dunkel','Kontrast der Kacheln','41%'),fig('ist-for-you-desktop-dunkel.png','Ist „Für dich“, Desktop dunkel','Doppelte Einträge','41%'))+
 fr(fig('ist-now-mobile.png','Ist „Jetzt“, Handy hell','Lange Einleitung vor den Zahlen','19%'),fig('ist-now-mobile-dunkel.png','Ist „Jetzt“, Handy dunkel','Zahlen sofort sichtbar?','19%'),fig('ist-for-you-mobile.png','Ist „Für dich“, Handy hell','Nur Liste, kein Überblick','19%'),fig('ist-for-you-mobile-dunkel.png','Ist „Für dich“, Handy dunkel','Lesbarkeit','19%'))+'</section>')
P.append('<section><h2>Soll: eine Seite, sechs Kacheln</h2><p>Oben der Überblick, darunter „Braucht dich“. Die Zahl in der Kachel „Was muss ich machen?“ ist genau die Zahl der Zeilen darunter (hier 4, der Sammeleintrag zählt 1). Eine „Läuft gerade“-Liste gibt es in dieser Fassung nicht; was läuft, zeigen Plätze und Stockende Aufträge.</p>'+
 fr(fig('soll-std-desktop-hell.png','Soll Standard, Desktop hell','Sechs Kacheln in einer Reihe; Zahl 4 = vier Zeilen in „Braucht dich“','49%'),fig('soll-std-desktop-dunkel.png','Soll Standard, Desktop dunkel','Warn-, Erfolgs- und Normalfarbe auch ohne Farbe lesbar (Wort und Zahl)','49%'))+
 fr(fig('soll-std-handy-hell.png','Soll Standard, Handy hell','Kacheln zu zweit, nichts läuft über den Rand','31%'),fig('soll-std-handy-dunkel.png','Soll Standard, Handy dunkel','K3 steht bei 100 % und ist rot, passt zu „Was limitiert gerade?“','31%'))+'</section>')
P.append('''<section><h2>Die sechs Kacheln</h2><table><tr><th>Kachel</th><th>Zeigt</th><th>Datenquelle</th><th>Klick</th></tr>
<tr><td><b>Plätze</b></td><td>Freie, belegte, pausierte Plätze („2 frei von 5“; 2 + 2 + 1 = 5)</td><td><b>report_seats</b> (ADR 0047, vorhanden)</td><td>Platz-Übersicht</td></tr>
<tr><td><b>Stockende Aufträge</b></td><td>Aufträge ohne Lebenszeichen über 30 Min.</td><td>Zähler „Ohne Lebenszeichen“ aus <b>/v1/overview/now</b> (vorhanden)</td><td>Liste</td></tr>
<tr><td><b>Kontingent</b></td><td><b>Woche in %</b> und je Konto das <b>5-h-Fenster</b> als Balken (K1 41 %, K2 78 %, K3 100 %), rot ab 90 %</td><td><b>report_usage</b> und <b>/v1/usage/summary</b> für die Woche (vorhanden). Das 5-h-Fenster je Konto fehlt im Vertrag: neues Feld <b>accounts[]</b> mit Konto, Prozent und Ende des Fensters (Vertragsänderung, nicht gebaut)</td><td>Kosten-Ansicht</td></tr>
<tr><td><b>Was limitiert gerade?</b></td><td>Der engste Engpass mit Uhrzeit, z. B. „Konto 3, 5-h-Fenster voll, frei ab 14:20“</td><td>abgeleitet aus Plätzen (<b>blockCategory</b> timeWindow) und Konto-Fenstern; eine Regel, keine neue Quelle</td><td>Konto</td></tr>
<tr><td><b>Was muss ich machen?</b></td><td>Offene Rückfragen, Reviews und Sammeleinträge</td><td>dieselbe Abfrage wie die Liste „Braucht dich“</td><td>springt zur Liste</td></tr>
<tr><td><b>Releases &amp; Aktualisieren</b></td><td>Projekte mit erkennbarer Version, z. B. „5 von 11“</td><td>Versionserkennung (Seite 8)</td><td>Liste je Projekt</td></tr></table>
<h3>Regel: Zahl und Liste widersprechen sich nie</h3><ul><li>Die Kachel „Was muss ich machen?“, die Überschrift „Braucht dich (n)“ und das Zählerschild der Navigation lesen <b>eine</b> Abfrage. n ist die Zahl der Zeilen; ein Sammeleintrag zählt 1.</li><li>Ruhende Projekte (Seite 6) folgen in Zahl und Liste derselben Regel.</li><li>Ein E2E-Test (nur beschrieben) vergleicht Kachelzahl, Überschrift, Schild und Zeilenzahl.</li></ul>
<h3>Weitere Regeln</h3><ul><li>Jede Kachel lädt unabhängig; die langsamste hält keine andere auf.</li><li>Zustand immer mit Wort oder Zahl, nie nur Farbe.</li><li>Fehlt eine Quelle, steht „Noch keine Daten“ mit Hinweis statt einer Null.</li></ul></section>''')
P.append('<section><h2>Selbstbau wie im thermoctl-Dashboard</h2><p>thermoctl speichert das Layout je Person auf dem Server (Version, Konfliktprüfung), hat den Bearbeiten-Modus „Anpassen“ mit Rückgängig/Wiederholen, Abbrechen und Speichern, eine Galerie zum Hinzufügen, Einstellungen je Kachel und „Standard wiederherstellen“. Dieselbe Bedienung übernehmen wir.</p>'+
 fr(fig('soll-edit-desktop-hell.png','Bearbeiten-Modus, Desktop hell','Entfernen (x), Griff zum Verschieben, Größe S/M/L, Galerie darunter','44%'),fig('soll-edit-handy-hell.png','Bearbeiten-Modus, Handy hell','Bedienleiste bricht sauber um, Speichern bleibt erreichbar','20%'))+
 fr(fig('soll-edit-desktop-dunkel.png','Bearbeiten-Modus, Desktop dunkel','Gestrichelter Rahmen ist im Dunkeln erkennbar','44%'),fig('soll-edit-handy-dunkel.png','Bearbeiten-Modus, Handy dunkel','Griffe und Größen gut lesbar','20%'))+
 '<ul><li><b>Speichern:</b> Layout je Person auf dem Server mit Versionsnummer; bei Konflikt fragt die Seite nach, wie bei thermoctl.</li><li><b>Sync:</b> PWA und Swift-App lesen und schreiben dieselbe Schnittstelle; eine Änderung erscheint in beiden.</li><li><b>Tastatur:</b> Verschieben und Größe auch ohne Maus.</li></ul></section>')
P.append('<section><h2>Ruhe: Ablauf und was Agenten davon merken</h2><p>Auslöser ist die Schaltfläche „Projekt ruhen lassen“ direkt unter dem Seitentitel. Das Menü hängt mit einem Pfeil an dieser Schaltfläche, die dabei hervorgehoben bleibt.</p>'+
 fr(fig('soll-ruhe1-desktop-hell.png','Schritt 1: Projekt wählen','Pfeil des Menüs zeigt auf die hervorgehobene Schaltfläche','32%'),fig('soll-ruhe2-desktop-hell.png','Schritt 2: Dauer und Art','Name des gewählten Projekts steht in der Überschrift','32%'),fig('soll-ruhe-desktop-hell.png','Ergebnis','„3 Projekte ruhen“ mit Liste und „Wecken“; Hinweis mit „Rückgängig“','32%'))+
 fr(fig('soll-ruhe1-handy-hell.png','Schritt 1, Handy hell','Menü passt in die Breite, Pfeil am Auslöser','20%'),fig('soll-ruhe2-handy-dunkel.png','Schritt 2, Handy dunkel','Beide Arten lesbar, Knopf „Ruhen lassen“ erreichbar','20%'),fig('soll-ruhe-handy-dunkel.png','Ergebnis, Handy dunkel','Zeile „3 Projekte ruhen“','20%'),fig('soll-ruhe1-desktop-dunkel.png','Schritt 1, Desktop dunkel','Auswahl hebt sich ab','28%'))+
 '''<h3>Erfahren Agenten, dass ein Projekt ruht?</h3><p>Ja. Todolino liefert je Projekt ein neues Feld <b>rest</b> (Art, seit, bis) in <b>session_start</b>, <b>get_command_center</b> und in der Antwort von <b>claim_task</b>. Der Agent liest es zum Sitzungsstart und vor jeder Rückfrage. Das Feld gibt es heute nicht; es ist eine Vertragsänderung nach deiner Freigabe.</p>
<table><tr><th>Art</th><th>Für dich</th><th>Für Agenten</th></tr>
<tr><td><b>Ganz ruhen</b></td><td>Nichts aus dem Projekt in Kacheln, Liste oder Push.</td><td>Keine neuen Karten (claim_task wird mit „ruht bis …“ abgelehnt). Laufende Aufträge enden an einem sauberen Punkt und melden das per post_progress. Rückfragen werden still gesammelt und erscheinen nach der Ruhe.</td></tr>
<tr><td><b>Läuft weiter · nur Rückfragen melden</b></td><td>Nur Rückfragen und Reviews des Projekts erscheinen, gezählt und gelistet. Fortschritt, Fertig, Stockend und Push dazu entfallen.</td><td>Arbeiten wie immer weiter (claim, Fortschritt, Review). Ruhig für dich, nicht für die Agenten.</td></tr></table>
<p class="sm">Ende der Ruhe: Das Projekt wacht von selbst auf oder per „Wecken“; nichts wird gelöscht. Einzelne Fragen ruhen lassen kommt später.</p></section>''')
P.append('<section><h2>Leerzustand, Sammeleintrag, Datenweg</h2>'+
 fr(fig('soll-leer-desktop-hell.png','Leerzustand „Ort zum Wohlfühlen“, Desktop hell','Ruhige Szene statt leerer Tabelle, alle Kacheln grün, „0“ bei Was muss ich machen?','46%'),fig('soll-leer-handy-dunkel.png','Leerzustand, Handy dunkel','Szene bleibt im Dunkeln freundlich','24%'),fig('soll-leer-handy-hell.png','Leerzustand, Handy hell','Kacheln zu zweit','24%'))+
 '''<ul><li><b>Leitbild „Ort zum Wohlfühlen“:</b> Wenn alles gut ist, soll die Seite beruhigen statt leer zu wirken.</li><li><b>Sammeleintrag:</b> Löschanfragen eines Zeitraums erscheinen als <b>ein</b> Eintrag mit „Alle prüfen“ (baut auf den Bündeln aus PR #44 auf). Er zählt in „Braucht dich“ als 1.</li></ul>
<h3>Datenweg: Orchestrator nach Todolino</h3><ul><li>Der Orchestrator meldet Plätze mit <b>report_seats</b> und Verbrauch mit <b>report_usage</b> (beides vorhanden, <b>contracts/seats.yaml</b> 1.3.0). Neu: das 5-h-Fenster je Konto als <b>accounts[]</b> (Konto, Prozent, Ende des Fensters).</li><li>Todolino speichert die letzte Meldung mit Zeitstempel. Ist sie älter als 10 Minuten, steht „Stand von vor …“ statt geratener Zahlen.</li><li>Die Seite liest nur Todolino, nie den Orchestrator direkt: kein neuer Zugang, keine offenen Ports.</li></ul></section>''')
P.append('''<section><h2>Releases &amp; Aktualisieren: wer hat heute eine Version?</h2><p>Geprüft im Quelltext der 25 Projekte aus dem Portfolio (Stand 06.12.2026, nicht live aufgerufen). 11 davon sind Server mit einem Endpunkt-Kandidaten.</p>
<table><tr><th>Projekt</th><th>Endpunkt</th><th>Version</th><th>Teilkarte</th></tr>
<tr><td>Formular-Backend</td><td>GET /version (Version, Commit, Datum); /healthz nur Status</td><td><b>ja</b></td><td>nein</td></tr>
<tr><td>Timetrack Backend</td><td>GET /health: Status, Version, Revision</td><td><b>ja</b></td><td>nein</td></tr>
<tr><td>thermoctl</td><td>GET /healthz: Status und Version</td><td><b>ja</b></td><td>nein</td></tr>
<tr><td>Turaco</td><td>GET /api/v1/meta: Name und Version; /health/live, /health/ready nur Status</td><td><b>ja</b></td><td>nein</td></tr>
<tr><td>db-cluster-manager</td><td>GET /api/v1/version und /api/v1/health</td><td><b>ja</b></td><td>nein</td></tr>
<tr><td>Todolino</td><td>/health/live, /health/ready nur Status (die App sagt selbst: „Eine Server-Versionsnummer liefert /health/ready noch nicht“)</td><td>nein</td><td><b>ja</b></td></tr>
<tr><td>lab-hub</td><td>/health, /ready nur Status</td><td>nein</td><td><b>ja</b></td></tr>
<tr><td>db-manager</td><td>/healthz nur Status</td><td>nein</td><td><b>ja</b></td></tr>
<tr><td>newsletter</td><td>/healthz Status ok/error</td><td>nein</td><td><b>ja</b></td></tr>
<tr><td>git-preview</td><td>/_preview/health antwortet „ok“</td><td>nein</td><td><b>ja</b></td></tr>
<tr><td>thermoctl-fleet</td><td>/healthz am Agenten vorhanden; Versionsfeld im Quelltext nicht gefunden</td><td>unklar</td><td><b>ja</b> (erst prüfen)</td></tr>
<tr><td colspan="4" class="sm">Ohne Server, daher keine Health-Prüfung: Todolino Apple, Showers, taxlab, CarbStock, Medikamenten-Tracker, sportausruestung, Timetrack Apple, Todolino Wächter, Orchestrator, Wohnzimmer Lampen, Visual Inspector, Timetrack PWA (kommt vom Backend). Apps haben ihre Version aus Build/TestFlight. Kubus Website und Kubus Karriere sind statisch und Kundenprojekte: keine Teilkarte ohne eigene Freigabe.</td></tr></table>
<h3>Ablauf der Kachel</h3><ul><li>Todolino ruft den Endpunkt auf (nur lesend), liest <b>version</b> und vergleicht mit dem neuesten Release: „aktuell“, „veraltet“ oder „unbekannt“.</li><li>Die Kachel zeigt „5 von 11“ und die Liste oben; fehlende Projekte tragen den Vorschlag „Teilkarte: Version im Health-Endpunkt ergänzen“.</li><li>Die Teilkarten legt Todolino <b>nicht</b> selbst an; du bestätigst je Projekt.</li></ul></section>''')
P.append('''<section><h2>Ladezeit: hartes Budget 200 ms</h2><p>Messung mit gedrosseltem Handy (150 ms Latenz, ca. 200 KB/s, Prozessor 4× langsamer), Median aus 3, Beispieldaten. Ein echtes Telefon ist meist schneller als diese Drosselung.</p>
<table><tr><th>Messung</th><th>Handy</th><th>Desktop</th></tr>
<tr><td>Ist: „Für dich“ öffnen, dann „Jetzt“ ansehen</td><td>4,32 s</td><td>0,42 s</td></tr>
<tr><td>Entwurf (eine Seite), gleicher Weg</td><td>3,47 s</td><td>0,13 s</td></tr>
<tr><td>Kalt: Kopfzeile / Kacheln / „Braucht dich“ sichtbar</td><td>1,46 / 1,64 / 1,92 s</td><td>0,11 / 0,14 / 0,16 s</td></tr>
<tr><td>Warm (Service Worker): dasselbe</td><td>0,54 / 0,83 / 1,09 s</td><td>0,13 s</td></tr>
<tr><td>Warm: Aufrufe / Daten</td><td colspan="2">19 / 56 KB (Daten werden jedes Mal neu geholt)</td></tr></table>
<table><tr><th>Weg</th><th>Wirkung</th><th>Beleg</th></tr>
<tr><td>Service Worker</td><td>Kopfzeile minus 0,9 s; Daten bleiben das Nadelöhr</td><td>gemessen</td></tr>
<tr><td>Gespeicherter Stand (SWR, IndexedDB)</td><td>Seite sofort mit letztem Stand, Aktualisierung leise. Nötig für 200 ms: ohne Serverantwort zeigt die App heute den <b>Login</b>, keinen Stand. Zeit ca. 0,2 s</td><td>Befund gemessen, Zeit geschätzt</td></tr>
<tr><td>Ein gebündelter Endpunkt</td><td>19 Aufrufe auf 1 bis 3, ca. 0,3 bis 0,5 s kalt</td><td>geschätzt</td></tr>
<tr><td>Unabhängige Kacheln</td><td>0,26 s Abstand heute zwischen Kacheln und „Braucht dich“</td><td>gemessen</td></tr>
<tr><td>Push/SSE</td><td>hält aktuell, verkürzt den Start nicht</td><td>Einschätzung</td></tr></table>
<p><b>Empfehlung:</b> gespeicherter Stand + Service Worker + unabhängige Kacheln, danach der gebündelte Endpunkt.</p>
<h3>Budget als CI-Test (nur beschrieben, nicht gebaut)</h3><table><tr><th>Prüfung</th><th>Harte Grenze</th><th>Heute</th></tr>
<tr><td>Warm mit gespeichertem Stand, Handy gedrosselt: Kopfzeile und Kacheln sichtbar</td><td>höchstens <b>200 ms</b> in jedem von 5 Läufen</td><td>542 / 825 ms</td></tr>
<tr><td>Server-Aufrufe bis die Seite steht</td><td>höchstens 6</td><td>19</td></tr>
<tr><td>Übertragene Daten warm</td><td>höchstens 60 KB</td><td>56 KB</td></tr>
<tr><td>Spinner oder leere Platzhalter nach dem Stand</td><td>keiner</td><td>–</td></tr>
<tr><td>Kachelzahl = Zeilen „Braucht dich“</td><td>gleich</td><td>–</td></tr></table>
<p class="sm">Keine Toleranz: Jede Grenze ist ein Fehlschlag, kein Warnwert. Der Test läuft auf jedem Pull-Request; vor dem Umbau ist er absichtlich rot.</p></section>''')
P.append('''<section><h2>Die eine Frage</h2><div class="box"><b>Welche Fassung der Seite soll gebaut werden?</b></div>
<p><b>A (Empfehlung): Kacheln plus „Braucht dich“, keine „Läuft gerade“-Liste.</b> Die sechs Kacheln lassen sich anpassen; darunter steht fest „Braucht dich“. Was läuft, zeigen Plätze und Stockende Aufträge. Entspricht „alles andere fällt weg“, am schnellsten und ruhigsten.</p>
<p><b>B: wie A, dazu die Liste „Läuft gerade“.</b> Mit Fortschrittsbalken je laufender Karte, wie im früheren Entwurf. Mehr Einblick, etwas mehr Laden und Platz.</p>
<p><b>C: Alles ist eine Kachel.</b> Auch „Braucht dich“ lässt sich frei platzieren oder entfernen. Meiste Freiheit, aber Rückfragen können unsichtbar werden.</p>
<p><b>D: Erst nur die sechs festen Kacheln.</b> Selbstbau später. Am schnellsten da, aber nichts anpassbar.</p>'''+
 fr(fig('soll-std-desktop-hell.png','Fassung A, Desktop hell','Nach den Kacheln kommt nur „Braucht dich“','49%'),fig('soll-liste-desktop-hell.png','Fassung B, Desktop hell','Zusätzlich die Liste „Läuft gerade“ unter „Braucht dich“','49%'))+
 '<p class="sm">Bis zu deiner Antwort wird nichts gebaut. Schritte 1 und 2 (gespeicherter Stand, Kacheln, eine Seite) sind in allen Fassungen gleich; die Antwort legt fest, was darüber hinaus gebaut wird.</p></section>')
open('konzept.html','w').write(f'<!doctype html><html lang="de"><head><meta charset="utf-8"><title>Konzept: Für dich als Leitstand</title><style>{css}</style></head><body>{"".join(P)}</body></html>')

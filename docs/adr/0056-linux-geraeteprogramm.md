# ADR 0056 – Programm für Linux-Geräte

Stand: 26.12.2026. Geräteseite umgesetzt und auf zwei Debian-13-VMs sowie in GitHub Actions geprüft; Server und Oberfläche folgen (Teil 2). Vor dem Zusammenführen steht eine eigene Sicherheitsprüfung aus.

## Entscheidung

- **Eine Python-Datei ohne Fremdpakete** (`linux-node/todolino_node.py`), als systemd-Dienst. Grund: auf Debian/Ubuntu vorhanden, kein Bauschritt, vollständig lesbar.
- **systemd statt Docker** für den abgeschlossenen Bereich und die Grenzen. Grund: auf jedem Zielsystem da; der Docker-Socket wäre gleichbedeutend mit Root.
- **Grenzen:** eine Slice (`todolino.slice`) für Prozessor, Speicher (ohne Swap) und Prozesszahl; ein eigenes Laufwerk fester Größe (Abbilddatei mit ext4) für den Platz; Laufzeit je Aufgabe und Zeitfenster prüft das Gerät selbst. Todolino kann nur senken.
- **Aufgaben:** nur feste Arten (`selfcheck`, `test`, `build`) mit festen Rezepten. Der Server schickt nie Befehle. Jede Aufgabe läuft als Wegwerf-Einheit mit eigenem Wurzelverzeichnis, eigenem Benutzer ohne Rechte und gesperrten privaten Netzen.
- **Netz in der Aufgabe:** Internet ja (Abhängigkeiten), Heimnetz und das Gerät selbst nein; öffentliche Namensauflösung. Wirkt die Netzsperre des Kerns nicht, startet der Dienst nicht.
- **Verbindung:** nur ausgehende HTTPS-Anfragen (Abfrage alle 15 s). Kein WebSocket im ersten Schritt. Grund: die Standardbibliothek hat keinen; die Abfrage genügt für das Ziel.
- **Kopplung:** vorhandener Einmalcode aus ADR 0008 (`/v1/runner/pair`).
- **Entfernen:** das Programm notiert jedes Teil, bevor es das Teil anlegt, löscht nur diese und zählt nach.

## Grenzen und offene Punkte für Sicherheitsprüfung und Teil 2

- Der Dienst läuft als Root (er legt systemd-Einheiten an). Eingaben des Servers werden streng geprüft; die Prüfung soll das gezielt angreifen.
- `/usr` ist in der Aufgabe lesbar (Werkzeuge), damit auch `/usr/local`.
- Die Netzsperre kennt private Netze und die Netze und Routen des Geräts beim Start der Aufgabe. Ein Dienst im Heimnetz, der über eine öffentliche Adresse erreichbar ist, bleibt erreichbar.
- Aufgaben teilen sich den Kern mit dem Gerät; es ist keine virtuelle Maschine.
- Nur öffentliche Repositories: auf dem Gerät liegen keine Zugangsdaten. Private Repositories brauchen in Teil 2 eine eigene Entscheidung.
- Werkzeuge werden nur in `/usr/bin`, `/bin` und `/usr/local/bin` erkannt. Docker-Aufgaben gibt es nicht.
- Eine Aufgabe zur Zeit.

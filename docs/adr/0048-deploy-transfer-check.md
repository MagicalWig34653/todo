# ADR 0048 – Übertragung mit PHP-Abhängigkeiten und HTTP-Prüfung

## Kontext

Eine lokal neue PHP-Datei kann Voraussetzung für eine Datei sein, die auf dem Server bereits Anfragen beantwortet. Werden beide in beliebiger Reihenfolge übertragen oder bleibt die neue Datei ungewählt, kann die aktualisierte Seite HTTP 500 melden. Die bisherige Prüfung stellt nur fest, welche geplanten Dateien in der erwarteten Fassung auf dem Server liegen.

## Entscheidung

Der Upload-Dienst prüft vor der ersten Änderung statisch erkennbare PHP-Pfade aus `require` und `require_once`. Im Ziel schon vorhandene Dateien können als Voraussetzung bestehen bleiben. Fehlende Voraussetzungen und nicht auflösbare Zyklen stoppen den Lauf vor dem ersten Schreibzugriff. Dateien, die Teil derselben Übertragung sind, werden in Gruppen von Voraussetzungen zu Verbrauchern geschrieben. Bevor die nächste Gruppe anläuft, prüft Todolino die übertragenen Dateien der vorherigen Gruppe.

Die Person hinterlegt in den Ziel-Einstellungen eine HTTPS-Prüfadresse ohne Zugangsdaten, Query oder Fragment. Der Projekt-Reiter ermöglicht erst damit schreibende Übertragungen. Nach erfolgreicher Dateiüberprüfung prüft der Dienst diese Adresse auch nach einem Rückweg per GET. Er verbindet sich mit einer vom bestehenden Netzfilter geprüften IP und prüft das Zertifikat gegen den angegebenen Host. Er folgt keinen Weiterleitungen, sendet keine Zugangsdaten und verwendet den Antwortinhalt nicht. Eine HTTP-2xx-Antwort ist erfolgreich. Fehlerstatus oder Nichterreichbarkeit kennzeichnen den Lauf als fehlgeschlagen, während die nachweislich geschriebenen Dateien und ihre Sicherungen für den Rückweg erhalten bleiben. Das Ergebnis nennt den Status oder den Verbindungsfehler.

Die Einstellungen und Rückgabefelder werden additiv eingeführt. Bereits eingerichtete Ziele behalten ihre Einstellungen. Bestehende REST- und MCP-Abläufe können ohne Prüfadresse weiter planen und freigeben. Solche Läufe prüfen weiterhin die geschriebenen Dateien. Mit Prüfadresse gilt die HTTP-Prüfung für alle Läufe des Ziels. Produktivschreiben braucht weiterhin die Bestätigung nach ADR 0045.

## Grenzen

Die statische Prüfung behandelt wörtliche relative Pfade, `__DIR__ . '/…'` und `dirname(__FILE__) . '/…'`. Dynamisch berechnete Pfade, absolute Pfade und abweichende PHP-Suchpfade lassen sich nur über einen passenden HTTP-Aufruf oder weitere projektspezifische Prüfungen abdecken. Eine Prüfadresse belegt die Erreichbarkeit genau dieser Seite. Im Browser-Test reagieren eine echte Wegwerf-PHP-Seite und ein Wegwerf-SFTP-Ziel auf denselben Dateistand.

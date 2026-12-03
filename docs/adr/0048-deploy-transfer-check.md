# ADR 0048 – Übertragung mit PHP-Abhängigkeiten und HTTP-Prüfung

## Kontext

Eine lokal neue PHP-Datei kann Voraussetzung für eine Datei sein, die auf dem Server bereits Anfragen beantwortet. Werden beide in beliebiger Reihenfolge übertragen oder bleibt die neue Datei ungewählt, kann die aktualisierte Seite HTTP 500 melden. Die bisherige Prüfung stellt nur fest, welche geplanten Dateien in der erwarteten Fassung auf dem Server liegen.

## Entscheidung

Der Upload-Dienst prüft vor der ersten Änderung statisch erkennbare PHP-Pfade aus `require`, `require_once`, `include` und `include_once`. Im Ziel schon vorhandene Dateien können als Voraussetzung bestehen bleiben. Fehlende Voraussetzungen und nicht auflösbare Zyklen stoppen den Lauf vor dem ersten Schreibzugriff. Dateien, die Teil derselben Übertragung sind, werden in Gruppen von Voraussetzungen zu Verbrauchern geschrieben. Bevor die nächste Gruppe anläuft, prüft Todolino die übertragenen Dateien der vorherigen Gruppe. Der Reiter nutzt dieselbe Pfaderkennung für die Vorschau und nennt die Datei, die der Auswahl noch fehlt.

In den Ziel-Einstellungen können Personen bis zu acht HTTPS-Prüfadressen ohne Zugangsdaten, Query oder Fragment hinterlegen, etwa Startseite und Unterseiten. Nach erfolgreicher Dateiüberprüfung fragt der Dienst jede konfigurierte Adresse per GET ab, auch nach einem Rückweg. Er verbindet sich mit einer vom Netzfilter geprüften IP und prüft den angegebenen Host per Zertifikat. HTTP 2xx gilt als Erfolg. Bei einem Fehler bleiben die nachweislich geschriebenen Dateien und Sicherungen für den Rückweg erhalten. Das Ergebnis nennt die erste fehlgeschlagene Prüfung. Nach dem Rückweg bleiben Dateien desselben fehlerhaften Commits zunächst abgewählt.

Die Einstellungen und Rückgabefelder werden additiv eingeführt. Bereits eingerichtete Ziele übernehmen ihre einzelne Prüfadresse. Dieselben Freigaberegeln gelten für Vorhaben aus PWA und MCP. Bei Zielen ohne Prüfadresse zeigt die PWA an, dass die geschriebenen Dateien geprüft werden und die Seitenprüfung entfällt. Im MCP gibt `healthCheckCount` an, wie viele Seiten geprüft werden. Produktivschreiben bleibt an die Bestätigung nach ADR 0045 gebunden.

Für einen Teil-Upload bindet der Plan den ausgewählten Abschnitt an die Prüfsummen beider Fassungen. Die Übertragung verwendet anschließend denselben Ablauf für Driftprüfung, Sicherung und Rückweg wie eine vollständige Datei.

## Nachtrag 03.12.2026 – Stand beim Wiederherstellen

GitHub liefert den Commit-Titel zusammen mit dem Commit-Baum. Der Upload-Plan speichert den Titel in seinen vorhandenen JSON-Daten und gibt ihn optional als `commitTitle` aus. Rückwege übernehmen den Titel des ursprünglichen Uploads. Die Bestätigung zum Wiedereinspielen zeigt den kurzen Hash und den Titel. Bei älteren Plänen ohne gespeicherten Titel zeigt sie den kurzen Hash. Der Rückweg arbeitet weiterhin mit den lokalen Sicherungen und braucht keinen erneuten GitHub-Aufruf. Vertrag Deploy 1.16.0.

## Grenzen

Die statische Prüfung behandelt wörtliche relative Pfade, `__DIR__ . '/…'`, `dirname(__FILE__) . '/…'` und `dirname(__DIR__) . '/…'`. Dynamisch berechnete Pfade, absolute Pfade und abweichende PHP-Suchpfade brauchen projektspezifische Prüfungen. Die GET-Abfragen messen die Erreichbarkeit der konfigurierten Seiten. Im Browser-Test teilen sich die Wegwerf-PHP- und SFTP-Server denselben Dateistand.

# ADR 0045: Upload auf Produktion nur mit bestätigter Freigabe einer Person, nur verschlüsselt (Phase 4)

Status: angenommen (30.11.2026, Karte 682BB5C2, Konzept Orchestrator `docs/konzept-deploy-sftp.md`, 8.4, 8.7, 8.9)

## Kontext

ADR 0044 schrieb nur auf Test-Ziele. Produktion braucht denselben Weg (Plan, Antrag, Sperren, Sicherung, Rückweg, Protokoll) und
zusätzlich die Gewähr, dass niemand sie nebenbei beschreibt: keine Automatik, kein Agent, kein Klick, der „Test“ meinte.

## Entscheidung

- Ziele mit `stage = prod` laufen denselben Weg wie Test-Ziele. Es gibt keinen zweiten Schreibweg.
- Die Freigabe muss `confirmProd: true` nennen, jedes Mal und auch beim Rückweg. Sonst 409 `deploy_prod_confirm_required`; der
  Antrag bleibt offen, nichts wird geschrieben. Geprüft wird unter der Zielsperre an der Stufe, die das Ziel dann hat. Ein älterer
  Client, der das Feld nicht kennt, kann Produktion damit nicht beschreiben.
- Freigeben kann weiter nur eine Personen-Sitzung mit `manage`. MCP hat kein Freigabe-Werkzeug; Agenten planen und beantragen.
- Produktion nur verschlüsselt: `sftp`, `ftps`, `ftps-implicit`. Plain `ftp` antwortet beim Planen und beim Rückweg 400
  `deploy_prod_unencrypted`. Wer die Stufe oder das Protokoll ändert, macht wartende Pläne ungültig (`deploy_plan_stale`).
- Keine Automatik für Produktion, auch nicht später: Auslöser (Webhook, Review-Folge) dürfen höchstens einen Plan anlegen.
- Verworfen: erneute Passkey-Abfrage je Prod-Lauf (mehr Schritte ohne neuen Schutz gegen die genannten Fälle; kann ergänzt werden)
  und ein Verbot von Plänen außerhalb des Standard-Branches (die Vorschau warnt bereits sichtbar).

## Folgen

Die Oberflächen zeigen für Produktion einen eigenen Knopf und fragen vor dem Lauf nach. Der Plan nennt seine Stufe (`stage`).

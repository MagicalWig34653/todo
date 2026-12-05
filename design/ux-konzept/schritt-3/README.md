# UX-Umbau Schritt 3: Navigation + Aufgaben (Karte `BF97A6C6`)

Umsetzung von Schritt 3 aus [`konzept.md` §2, §3 und §7](../konzept.md). Kommt in einem Stück; alte Adressen leiten weiter.
Schritt 4 (Für dich neu) und Schritt 6 sind nicht enthalten.

**Abweichung vom Auftrag (Brain-Entscheidung 04.12., Option a):** vier statt fünf Bereiche. Die Zeitleiste kommt mit Schritt 8
in Tableiste und Seitenleiste dazu (`AREAS` in `web/src/lib/areas.ts` ergänzen); bis dahin ist `/timeline` nirgends verlinkt.

## Was sich geändert hat

| Vorher | Jetzt |
|---|---|
| Seitenleiste mit rund 15 Einträgen (Für dich, Überblick, Jetzt, Heute, Anstehend, Als Nächstes, Eingang, Kalender, Suche, Filter & Labels, Teams, „Mehr“ …) | Seitenleiste: „Aufgabe erstellen“, die Bereiche **Für dich · Aufgaben · Projekte · Suche**, darunter Favoriten, Projekte, Teams; unten das Konto. |
| Handy: Tableiste Für dich · Heute · Anstehend · Suche · **Menü** (Schublade mit allem Übrigen) | Handy: Tableiste mit den vier Bereichen, keine Schublade. Oben rechts „+“ und der Avatar (Einstellungen, Hilfe, Abmelden, Team-Einladungen). |
| Heute, Anstehend, Als Nächstes, Eingang, Kalender als fünf Ansichten | Bereich **Aufgaben** (`/tasks…`): Segmente Heute · Anstehend · Als Nächstes · Eingang (mit Zähler), Darstellung **Liste \| Kalender**. |
| Projekte nur in der Seitenleiste bzw. Schublade | Bereich **Projekte** (`/projects`): „Zuletzt“ (zuletzt geöffnete Projekte dieses Geräts), Favoriten, Baum, Teams, „Projekt hinzufügen“. |
| Überblick, Jetzt, Aktivität, Brain, Plätze, Kosteneffizienz als eigene Einträge | Bis Schritt 4 als Knöpfe oben auf „Für dich“ („Jetzt“ hat dort schon seinen Eintrag). |
| Teams, Agenten, Hilfe als eigene Ansichten | In den **Einstellungen**: Teams (Gruppe „Berechtigungen & Zugriff“), „Agenten & Runner“ (Gruppe „Verbundene Apps & Agenten“; vorher zwei Einträge), Gruppe **Hilfe** am Ende (Erste Schritte, Tastaturkürzel, Agentenhandbuch, Über). |
| Ansicht „Filter & Labels“ | entfällt; die Suche zeigt gespeicherte Filter und „Labels verwalten“. |

Alte Adressen: `/today`, `/heute` → `/tasks`; `/upcoming`, `/up-next`, `/inbox`, `/calendar` (und deutsche Pfade) → `/tasks/…`;
`/task/<id>` → `/tasks?card=task:<id>`; `/teams` → `/settings/teams`; `/agents` → `/settings/agents`; `/help/…` → `/settings/…`
(`/help/claude-code` → `/settings/mcp`); `/filter` → `/search`.

## Klickwege

Gemessen mit [`../ist/klickwege.spec.ts`](../ist/klickwege.spec.ts) (erkennt alte und neue Navigation), neue Wege N1–N8.
Vorher: Build von `7bb11f0f`; nachher: dieser Branch. Natives Backend, frische SQLite, Chromium headless, Handy 390 px mit Touch.
Ergebnisse: [`vorher/klickwege.json`](vorher/klickwege.json), [`nachher/klickwege.json`](nachher/klickwege.json).

| Weg | Computer vorher → jetzt | Handy vorher → jetzt |
|---|---:|---:|
| 1 Karte anlegen (im offenen Projekt) | 2 → 2 | 2 → 2 |
| 2 Frage beantworten (Für dich, Option) | 1 → 1 | 1 → 1 |
| 2b Frage beantworten (über Überblick) | 3 → 3 | 4 → **3** |
| 3 Review entscheiden (über Überblick) | 3 → 3 | 4 → **3** |
| 4 Projekt wechseln | 1 (+1 Scrollen) → **1 ohne Scrollen** | 2 (+1 Scrollen) → 2 (+1 Scrollen) |
| 5 Einstellung: Brain-Vollmacht | 3 (+1 Scrollen) → **2** | 3 (+1) → **2** |
| N1 Heute öffnen | 1 → 1 | 1 → 1 |
| N2 Anstehend öffnen | 1 → **2** (Aufgaben, Segment) | 1 → **2** |
| N3 Eingang öffnen | 1 → **2** | 2 → 2 |
| N4 Kalender öffnen | 1 → **2** (Aufgaben, „Kalender“) | 2 → 2 |
| N5 Teams öffnen | 1 → **2** (Konto, Teams; oder 1 über die Team-Zeile im Baum) | 2 → 2 |
| N6 Agenten öffnen | 2 → 2 | 3 → **2** |
| N7 Hilfe: Tastaturkürzel | 2 → 2 | 3 → **2** |
| N8 Aktivität öffnen | 2 → **1** | 3 → **1** |
| K1–K6, 5b (Karte, Projektgruppen) | unverändert | unverändert |

- Stand nach der Abnahme-Nachforderung (Konto öffnet direkt die Einstellungen; Messung neu, `nachher/klickwege.json`).
- Ehrlich: Anstehend, Eingang und Kalender kosten am Computer einen Klick mehr (Bereich, dann Segment), Teams einen mehr; dafür ist
  die Seitenleiste von rund 15 Einträgen auf 4 Bereiche geschrumpft und jede Ansicht hat genau einen Ort.
- Am Handy ist nichts mehr hinter „Menü“ versteckt: Überblick, Review, Aktivität, Agenten und Tastaturkürzel sind kürzer, Teams gleich lang
  (selten gebraucht, jetzt in den Einstellungen). Teams, Agenten, Tastaturkürzel und Brain-Vollmacht brauchen je 2 Tipps ohne Scrollen.
  Tastaturkürzel öffnet am Computer weiter auch die Taste „?“.

## Bilder

[`bilder.spec.ts`](bilder.spec.ts) nimmt je Ansicht Computer/Handy × hell/dunkel auf (`vorher/`, `nachher/`),
[`sammelbilder.spec.ts`](sammelbilder.spec.ts) setzt sie mit der Zeile „Hier prüfen: …“ aus
[`sammelbilder/ansichten.json`](sammelbilder/ansichten.json) zu Sammelbildern zusammen (`sammelbilder/`).

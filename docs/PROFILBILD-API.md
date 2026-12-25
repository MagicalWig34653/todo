# Profilbild: API-Vertrag (Karte B03E21B4)

Stand 24.12.2026. Gilt für PWA, iPhone-App (Karte B05C5E03) und MCP. Additiv; bestehende Antworten ändern sich nicht.
Nur Personen haben Profilbilder, keine Agenten und Teams. Ohne Bild zeigen die Clients weiter das Kürzel.

## Versionskennung

`version` ist eine undurchsichtige Zeichenkette (16 Hex-Zeichen, aus dem gespeicherten Bildinhalt). Gleiche
Version bedeutet gleiches Bild. Clients speichern Bilder je `userID` + `version` und vergleichen nur auf Gleichheit.

## REST (Anmeldung wie alle `/v1`-Routen)

| Aufruf | Antwort |
| --- | --- |
| `GET /v1/avatars` | `200 {"avatars": {"<userID>": "<version>"}}`: alle Personen **mit** Bild, die das Konto sehen darf |
| `GET /v1/users/{userID}/avatar?v=<version>` | `200 image/jpeg` (quadratisch, höchstens 256 × 256) oder `404 avatar_not_found` |
| `PUT /v1/me/avatar` | JSON `{"data": "<Base64 der Bilddatei>"}` → `200 {"version": "…"}` |
| `DELETE /v1/me/avatar` | `204` (auch wenn kein Bild da war) |

- `PUT`: `Content-Type: application/json` (Pflicht, CSRF-Schutz wie bei allen Schreibzugriffen; gilt für Browser
  auch bei `DELETE`). Bilddatei JPEG, PNG oder WebP, höchstens 5 MiB (5242880 Bytes, vor Base64) und
  40 Megapixel; der Typ wird am Inhalt erkannt. Der Client schickt den gewählten Ausschnitt als Quadrat (512 × 512 reicht). Der Server dreht nach
  EXIF, schneidet Nichtquadrate mittig zu, verkleinert auf höchstens 256 × 256, legt Transparenz auf Weiß und
  speichert neu als JPEG ohne Zusatzdaten (kein Aufnahmeort).
- Fehler (`{"error": true, "reason": "…"}`): `415 unsupported_image` (anderer Typ, auch SVG), `400 invalid_data`
  (kein Base64), `413 image_too_large`, `422 invalid_image` (nicht lesbar oder zu viele Pixel), `429 too_many_parallel_uploads`.
- Es gibt nur `/v1/me/…` zum Schreiben: Fremde Bilder kann niemand ändern, auch Administratoren nicht.

## Sehen

Sichtbar ist ein Bild für die Person selbst, für angenommene Mitglieder eines gemeinsamen Teams, für Personen mit
Zugriff auf ein gemeinsames Projekt und für Administratoren (Kontoverwaltung). Sonst fehlt der Eintrag in
`GET /v1/avatars`, und der Bildabruf antwortet `404 avatar_not_found` wie bei „kein Bild“.

## Zwischenspeicher und Aktualisieren

- Passt `v` zur aktuellen Version: `Cache-Control: private, max-age=31536000, immutable`, sonst `private, no-cache`.
  Immer mit `ETag: "<version>"` (`If-None-Match` → `304`).
- Ein neues oder entferntes Bild ändert das Token von `GET /v1/sync/head` / `/v1/sync/wait`. Danach
  `GET /v1/avatars` neu laden; geänderte Versionen neu abrufen. Nach eigenem `PUT`/`DELETE` sofort selbst
  aktualisieren. Alter Server: `404` auf `/v1/avatars` → Kürzel.
- Kontosperre mit Anonymisierung und Kontolöschung entfernen das Bild.

## MCP

| Werkzeug | Scope | Wirkung |
| --- | --- | --- |
| `get_profile_picture {userID?}` | `account:read` | Bild als MCP-Bildinhalt plus `{userID, version}`; ohne `userID` das eigene. Fremde nur, wenn die Person sie sehen darf **und** beide ein für die Verbindung freigegebenes Projekt teilen |
| `set_profile_picture {data}` | `account:write` | `data` = Base64; gleiche Prüfung und Verarbeitung wie `PUT` → `{version}` |
| `remove_profile_picture` | `account:write` | wie `DELETE` |

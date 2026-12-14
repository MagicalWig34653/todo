# Beleg: scripts/test-env-vorlage.sh zuerst rot (14.12.2026, Karte 7F49288E)

Lauf gegen den Stand vor der Änderung (`24208e86`, Skript neu, sonst unverändert): **4/12 grün**. Rot:
`stack.env.example` noch da, aktive Zeilen nicht nur Startwerte (DB_PASSWORD, BOOTSTRAP_TOKEN, RP_ORIGIN, …), feste Passwörter,
Skripte mit `stack.env` als Standard, settings/update nennen die Wurzel-`.env` nicht, alte `stack.env` ohne Umzugshinweis.
Danach grün: 12/12 (`scripts/test-env-vorlage.sh`); `regelwerk_pruefen.py --arbeitsbaum` meldet ENV-ZAHL, ENV-ORT, FESTE-SCHLUESSEL nicht mehr.

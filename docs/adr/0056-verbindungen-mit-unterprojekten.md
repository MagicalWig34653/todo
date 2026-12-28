# ADR 0056: Verbindungen mit Unterprojekten

Status: angenommen (Karte BBD9F607, 25.12.2026; Umsetzung der Entscheidungen O1 und O2 aus dem Berechtigungskonzept C10D41E1). Folge-ADR zu [0037](0037-projektgruppen.md) (Auswahl) und [0028](0028-mcp-verbindungen-als-beteiligte.md) (Zugriffshinweis). Vertrag: `contracts/connections.yaml` 1.18.0, `contracts/oauth-mcp.yaml` 1.53.0.

## Entscheidung

1. **Haken „mit Unterprojekten“ je Projekt.** Die Regelzeile (`project_selections`) speichert zusätzlich `subtree_project_ids`, eine Teilmenge der ausdrücklich gewählten Projekte. Unterprojekte gehören auf jeder Ebene dazu, auch später angelegte. Aufgelöst wird bei jedem Aufruf in `ProjectSelectionResolver`; keine Liste wird nachgeführt. Damit ist der Verzicht auf Vererbung aus ADR 0037 für Verbindungen aufgehoben, für Vollmachten gilt er weiter.
2. **Abgewählt bleibt abgewählt.** Ein ausgeschlossenes Projekt beendet den Zweig, ebenso ein Projekt, das die Person nicht lesen darf. Was darunter liegt, kommt nur dazu, wenn es selbst gewählt ist.
3. **Standard an, Altbestand wird gefragt.** Beim Anhaken ist „mit Unterprojekten“ gesetzt. Bestehende Verbindungen behalten ihre Bedeutung (`subtrees_decided` leer). Zustimmungsseite und „Zugriff ändern“ schlagen den Haken vor; er gilt erst nach dem Speichern.
4. **Ältere Clients.** Fehlt `subtreeProjectIDs` in `selection`, bleibt der gespeicherte Haken der weiter gewählten Projekte erhalten. Was die Person unter einem solchen Haken aus der Liste streicht, wird ausgeschlossen, auch neben einer Gruppe oder „alle außer“, sonst brächte der Haken es zurück. Gespeicherte Ausschlüsse unter einem Haken bleiben in beiden Modi, samt Gruppen: Ein solcher Client leert sie beim Moduswechsel, und eine wiederholte Anfrage nennt nicht mehr, was die erste gestrichen hat. Folge: In der heutigen Apple-App hebt das Abhaken unter „alle außer“ einen solchen Ausschluss nicht auf; zurück geht es dort über „ausgewählt“ und das einzelne Projekt (bei einer ausgeschlossenen Gruppe: die Gruppe), oder in der PWA. Eine Anfrage ganz ohne `selection` (so schickt die Apple-App eine einfache Liste) ersetzt wie bisher Gruppen und „alle außer“ durch die Liste. Der Haken der weiter gewählten Projekte bleibt, denn der Client hat nicht nach ihm gefragt. Solange ein Haken bleibt, bleiben auch die Ausschlüsse samt Gruppen, und aus der Liste Gestrichenes kommt dazu, sonst käme es über ihn zurück. Ein einzeln ausgeschlossenes Projekt, das die Liste nennt, ist mit seinem Zweig wieder gewählt, wie beim Anhaken in der PWA. Ohne Haken bleibt nur vermerkt, dass die Person gefragt wurde.
5. **Selbst angelegte Projekte** gehören wie bisher ausdrücklich zur Verbindung; ist die Auswahl nach Punkt 3 entschieden, mit Haken.
6. **„Alle meine“ zählt Teamprojekte mit, die die Person verwaltet**, sobald sie die Auswahl im neuen Formular gespeichert hat.
7. **Vollmachten kennen den Haken nicht** (`invalid_selection`). Sie erlauben Entscheidungen im Namen der Person und nennen jedes Projekt einzeln; neue Projekte regelt dort der eigene Schalter (Karte 23CF1A21).
8. **`set_connection_projects`** nimmt `includeSubprojects`. Das Brain gibt nur frei, was seine Vollmacht deckt: vorhandene Unterprojekte außerhalb werden ausgeschlossen und nur als Zahl gemeldet. Künftige Unterprojekte gehören dazu: Der Haken ist auch hier Standard, wie es die Karte verlangt; er braucht das Zitat der Person, steht im Protokoll und lässt sich zurücknehmen, ohne die eigene Wahl der Person anzutasten.
9. **Klare Antwort statt `not_found` (O2).** Kann die Person das Projekt lesen, antwortet MCP mit `project_not_released` und sagt, ob ein Hinweis bei ihr liegt. Für alles andere bleibt `not_found` ununterscheidbar von „gibt es nicht“. Runner-Läufe, `resources/read` und `/mcp/dot` sind unverändert.
10. **Ein Satz vor „Erlauben“.** Die Zustimmungsseite fasst die Wahl zusammen; die Zahl der Unterprojekte kommt aus der Vorschau des Servers.
11. **`admin:*` nur für Server-Admins.** Anderen Personen wird der Bereich nicht angeboten; angefragte Werte fallen weg.

## Folgen

- **Verschieben wirkt, aber nur durch die Person:** Ein Projekt, das unter ein Projekt mit Haken verschoben wird, gehört dazu; wird es herausverschoben, endet der Zugriff. ADR 0037 hatte Vererbung deshalb verworfen. Die Person entscheidet das jetzt mit dem Haken selbst, und die Zusammenfassung nennt „künftige eingeschlossen“. Ein Agent kann mit `move_project` keiner Verbindung bestehende Projekte zuspielen, auch nicht sich selbst und nicht denen anderer Personen: `move_widens_access`. Das gilt auch, wenn nur künftige Unterprojekte dazukämen. Wird ein Konto gelöscht, rücken fremde Unterprojekte seiner Projekte eine Ebene höher (ADR 0019); was eine Verbindung dadurch neu erreichen würde, wird in ihr abgewählt. Das gilt bewusst auch für ein einzeln gewähltes Projekt, das so unter einen Haken rutscht: Sonst kämen seine künftigen Unterprojekte ungefragt dazu. Ebenso für Teamprojekte, die jemand mit Haken erst durch diese Löschung verwaltet. Die Person kann beides wieder anhaken.
- Migration `AddSelectionSubtrees` (zwei Spalten, additiv; vor `serve` `App migrate --yes`).
- Agenten sehen den neuen Fehlertext ab Handbuch 1.117.0.

## Verworfen

- Unterprojekte beim Anlegen in die Liste schreiben: Jede Stelle, die Projekte anlegt, verschiebt oder Rechte ändert, müsste nachziehen.
- Haken für bestehende Verbindungen ohne Nachfrage setzen: Das würde Rechte still erweitern.

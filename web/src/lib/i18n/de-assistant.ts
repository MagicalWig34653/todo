// German strings of the server's own Claude API connection (lib/assistantUsage.ts, components/settings/Assistant*.svelte, ADR 0049).
// No technical terms here (f-b9ea9a80 B4): people read these, tests/assistantUsage.test.ts checks it.
export const deAssistant = {
	'settings.verwaltung-claude-api': 'Claude-API',
	'assistant.title': 'Verbrauch diesen Monat',
	'assistant.hint':
		'Der Server beantwortet Fragen von Personen im Karten-Chat selbst. Was er nicht selbst beantwortet, übernehmen deine Agenten, aber nur in Projekten, die sie betreuen. Nur Karten aus freigegebenen Projekten gehen dafür an Anthropic.',
	'assistant.loading': 'Verbrauch wird geladen …',
	'assistant.error': 'Verbrauch und Freigabe konnten nicht geladen werden. Bitte erneut laden.',
	'assistant.retry': 'Erneut laden',
	'assistant.state.on': 'Aktiv',
	'assistant.state.no_key': 'Aus: Es ist kein Zugangsschlüssel für Anthropic eingerichtet. Das erledigt, wer den Server betreibt.',
	'assistant.state.no_projects': 'Aus: noch kein Projekt freigegeben. Ohne Freigabe geht nichts an Anthropic.',
	'assistant.state.limit_reached': 'Pausiert: Monatslimit erreicht. Bis zum Monatswechsel beantwortet der Server nichts selbst.',
	'assistant.cost': '{cost} von {limit}',
	'assistant.bar': 'Verbrauch {percent} % des Monatslimits',
	'assistant.warn.near': 'Über {percent} % des Monatslimits verbraucht.',
	'assistant.warn.reached': 'Monatslimit erreicht: Der Server fragt Anthropic diesen Monat nicht mehr.',
	'assistant.answered': 'Selbst beantwortet',
	'assistant.forwarded': 'Nicht selbst beantwortet',
	'assistant.projects': 'Freigegebene Projekte',
	'assistant.projects.none': 'keine',
	'assistant.models': 'Modelle',
	'assistant.release.title': 'Freigabe und Limit',
	'assistant.release.hint':
		'Nur Karten aus angehakten Projekten gehen an Anthropic. Nur Projekte anhaken, die deine Agenten betreuen: Was der Server nicht selbst beantwortet, bleibt sonst ohne Antwort. Kundenprojekte nicht anhaken.',
	'assistant.release.current': 'Freigegeben: {projects}',
	'assistant.release.none': 'Noch kein Projekt freigegeben.',
	'assistant.release.owner': 'gehört {owner}',
	'assistant.release.empty': 'Es gibt noch keine Projekte.',
	'assistant.release.locked': 'Diese Werte legt der Serverbetrieb fest und sind hier nicht änderbar.',
	'assistant.release.limit': 'Monatslimit in Dollar',
	'assistant.release.limit_hint': 'Ab 80 % erscheint eine Warnung, am Limit pausiert der Server bis zum Monatswechsel.',
	'assistant.release.save': 'Speichern',
	'assistant.release.saved': 'Gespeichert.',
	'assistant.release.error': 'Speichern hat nicht geklappt. Bitte erneut versuchen.',
	'assistant.project.gone': 'Gelöschtes Projekt',
	'comments.assistant.pending': 'Der Assistent prüft die Nachricht …'
};

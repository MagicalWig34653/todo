// German strings of the server's own Claude API connection (lib/assistantUsage.ts, components/settings/AssistantUsage.svelte, ADR 0049).
export const deAssistant = {
	'settings.verwaltung-claude-api': 'Claude-API',
	'settings.verwaltung-claude-api.description': 'Antworten des Servers im Karten-Chat: freigegebene Projekte, Monatslimit und Verbrauch.',
	'assistant.title': 'Verbrauch diesen Monat',
	'assistant.hint':
		'Der Server beantwortet Nachrichten von Personen im Karten-Chat selbst (Haiku, schwierige Fälle Sonnet). Unklares bleibt für das Brain. Nur Projekte aus der Liste unten werden an die API geschickt.',
	'assistant.loading': 'Verbrauch wird geladen …',
	'assistant.error': 'Der Verbrauch konnte nicht geladen werden.',
	'assistant.retry': 'Erneut laden',
	'assistant.state.on': 'Aktiv',
	'assistant.state.no_key': 'Aus: kein API-Schlüssel. Er kommt nur als Docker-Secret ANTHROPIC_API_KEY_FILE auf den Server.',
	'assistant.state.no_projects': 'Aus: noch kein Projekt freigegeben. Ohne Freigabe geht nichts an die API.',
	'assistant.state.limit_reached': 'Pausiert: Monatslimit erreicht. Nachrichten gehen bis zum Monatswechsel an das Brain.',
	'assistant.cost': '{cost} von {limit}',
	'assistant.bar': 'Verbrauch {percent} % des Monatslimits',
	'assistant.warn.near': 'Über {percent} % des Monatslimits verbraucht.',
	'assistant.warn.reached': 'Monatslimit erreicht: Der Server fragt die API diesen Monat nicht mehr.',
	'assistant.answered': 'Beantwortet',
	'assistant.forwarded': 'An das Brain',
	'assistant.projects': 'Freigegebene Projekte',
	'assistant.models': 'Modelle',
	'comments.assistant.brain': 'An das Brain weitergegeben'
};

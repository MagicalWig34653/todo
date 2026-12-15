/** External links of the help pages. The help pages themselves are settings entries since UX step 3 (group "Hilfe"). */
export const DOCS_URL = 'https://magicalwig34653.github.io/todo/';
export const ISSUES_URL = 'https://github.com/MagicalWig34653/todo/issues';
/** Server configuration guide, section "Einstellungsprogramm settings.sh" (used by the webhook page when the server has no encryption key). */
export const KONFIGURATION_URL = 'https://github.com/MagicalWig34653/todo/blob/main/docs/KONFIGURATION.md#einstellungsprogramm-settingssh-env-datei-per-menü-oder-kommandozeile';
export const CHANGELOG_URL = 'https://github.com/MagicalWig34653/todo/commits/main';

/**
 * Old help address (`/help/<slug>`, `/hilfe/<id>`) -> settings entry. "Claude Code" was the same page as the setting
 * "Claude Code (MCP)"; the bare `/help` opens the first help page. Unknown values are kept (the settings show "not found").
 */
const HELP_AREA: Record<string, string> = {
	'getting-started': 'erste-schritte', shortcuts: 'tastaturkuerzel', 'agent-manual': 'agentenhandbuch', about: 'ueber', 'claude-code': 'mcp'
};
export const helpSettingsArea = (area: string | undefined): string => (area ? (HELP_AREA[area] ?? area) : 'erste-schritte');

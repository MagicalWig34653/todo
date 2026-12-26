import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Findings of the acceptance run for card 3B035C44.
const src = new URL('../src/lib/components/', import.meta.url);
const read = (path: string) => readFileSync(new URL(path, src), 'utf8');

describe('a failed load looks the same everywhere', () => {
	const views = [
		'ActivityView', 'AgentsView', 'BrainView', 'CalendarView', 'CostsView', 'ForYouView', 'InboxView', 'NowView', 'PlanningView', 'ProjectPage',
		'ProjectNotifyList', 'ProjectsView', 'SearchView', 'SharingPanel', 'TeamsView', 'TrashView', 'dashboard/DashboardView', 'pipeline/PipelineOverview',
		'AccessOverview', 'OAuthGrants', 'AutoStartAccount', 'ProjectChat', 'ProjectNotifyPicker', 'ProjectPipelineSettings', 'ProjectSelectionPicker',
		'assistant/AssistantHistory', 'assistant/AssistantConversation', 'assistant/AssistantPanel', 'chat/ChatConversation', 'card/CardPipeline', 'card/CardRuns',
		'card/CardDetailBody', 'costs/Settings', 'deploy/DeployComparison', 'deploy/DeployTargets', 'deploy/DeployTab', 'deploy/DeployPlans', 'deploy/GitHubRepositories',
		'help/ManualPage', 'seats/SeatsSection', 'settings/AssistantApiAccounts', 'settings/AssistantUsage', 'settings/CallQuietHoursPanel', 'settings/ConnectionsPage',
		'settings/GitHubPage', 'settings/ProjectGroupsPage', 'settings/VoiceLocalOnlyProjects', 'settings/VoicePrivacyPanel', 'settings/WebhookPage'
	];
	it.each(views)('%s uses the shared error message', (view) => {
		expect(read(`${view}.svelte`)).toContain('<LoadFailed');
	});
	it('is the red lamp of the catalog with a way out', () => {
		const own = read('app/LoadFailed.svelte');
		expect(own).toContain('tone="error"');
		expect(own).toContain("t('common.retry')");
	});
});

it('says nothing about access before it is loaded', () => {
	const own = read('AccessOverview.svelte');
	expect(own).toContain('{#if failed}');
	expect(own).toContain('{:else if !loaded}');
	expect(own.indexOf('{:else if !loaded}')).toBeLessThan(own.indexOf("t('access.apps.none')", own.indexOf('<section')));
});

it('claims neither "no groups" nor "no device" when they could not be loaded', () => {
	expect(read('settings/ProjectGroupsPage.svelte')).toContain('{#if loadError}');
	expect(read('AgentsView.svelte')).toMatch(/\{#if devicesLoaded\}\s*<Panel title=\{t\('agents\.bindTitle'\)\}/);
});

it('does not repeat a failed load in a second message above the page', () => {
	expect(read('app/LoadFailed.svelte')).toContain('notice.clear()');
});

it('shows a placeholder while the calendar loads for the first time', () => {
	expect(read('CalendarView.svelte')).toContain('testid="calendar-loading"');
});

it('shows a question on the start page without markdown marks', () => {
	expect(read('dashboard/ForYouWidget.svelte')).toContain('previewText(');
});

it('counts undated tasks only once they are known', () => {
	expect(read('CalendarView.svelte')).toMatch(/\{#if [^}]*\}[^{]*\(\{unscheduled\.length\}\)/);
});

it('shows a placeholder while searching', () => {
	const search = read('SearchView.svelte');
	expect(search).toMatch(/<LoadingPlaceholder[^>]*search-status/);
	expect(search).not.toMatch(/<p[^>]*>\{t\('search\.searching'\)\}/);
});

it('keeps the list of components that are checked complete', () => {
	const all = (readdirSync(src, { recursive: true }) as string[]).filter((f) => f.endsWith('.svelte'));
	const loose = all.filter((f) => /role="alert"[^>]*>\s*(<p[^>]*>|<span[^>]*>)?\{t\('common\.loadFailed'\)\}/.test(read(f)));
	expect(loose).toEqual([]);
});

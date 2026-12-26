import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Findings of the acceptance run for card 3B035C44.
const src = new URL('../src/lib/components/', import.meta.url);
const read = (path: string) => readFileSync(new URL(path, src), 'utf8');

describe('a failed load looks the same everywhere', () => {
	const views = [
		'ActivityView', 'AgentsView', 'BrainView', 'CalendarView', 'CostsView', 'ForYouView', 'InboxView', 'NowView', 'PlanningView', 'ProjectPage',
		'ProjectNotifyList', 'ProjectsView', 'SearchView', 'SharingPanel', 'TeamsView', 'TrashView', 'dashboard/DashboardView', 'pipeline/PipelineOverview'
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

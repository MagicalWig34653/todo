import { describe, expect, it } from 'vitest';
import { createApi, type FetchLike, type NotifyChoice, type ProjectNotify } from '../src/lib/api';
import { buildTree, chipKey, chipText, choiceBody, shownMode, statusLine } from '../src/lib/projectNotify';

const P = '2FCBB03D-997B-4C08-80CB-9FBD69226666';

function recorder(...responses: Response[]) {
	const calls: { url: string; init?: RequestInit }[] = [];
	let i = 0;
	const fetchFn: FetchLike = async (url, init) => {
		calls.push({ url, init });
		return responses[Math.min(i++, responses.length - 1)].clone();
	};
	return { calls, api: createApi(fetchFn) };
}

const cats = { reminders: true, agent_questions: true, agent_reviews: true, assignments: true, comments: false, mentions: true, project_chat: false };
const choice = (mode: NotifyChoice['mode']): NotifyChoice => ({ mode, categories: cats, agentComments: false });
const item = (over: Partial<ProjectNotify> & { projectID: string }): ProjectNotify => ({ name: over.projectID, parentID: null, own: null, effective: null, inheritedFrom: null, ...over });

describe('project notification api', () => {
	it('lists, reads, writes and resets', async () => {
		const { calls, api } = recorder(Response.json({ projects: [] }));
		expect(await api.projectNotifications()).toEqual({ projects: [] });
		await api.projectNotify(P);
		await api.setProjectNotify(P, { mode: 'custom', agentComments: true });
		await api.resetProjectNotify(P);
		expect(calls[0].url).toBe('/v1/me/project-notifications');
		expect(calls[1].url).toBe(`/v1/projects/${P}/notifications`);
		expect(calls[2].url).toBe(`/v1/projects/${P}/notifications`);
		expect(calls[2].init?.method).toBe('PUT');
		expect(JSON.parse(calls[2].init?.body as string)).toEqual({ mode: 'custom', agentComments: true });
		expect(calls[3].init?.method).toBe('DELETE');
	});
});

describe('chip and status text', () => {
	it('names the effect, marks inherited choices', () => {
		expect(chipKey(item({ projectID: 'a' }))).toEqual({ label: 'account', inherited: false });
		expect(chipKey(item({ projectID: 'a', own: choice('mine'), effective: choice('mine') }))).toEqual({ label: 'mine', inherited: false });
		expect(chipKey(item({ projectID: 'a', effective: choice('muted'), inheritedFrom: { projectID: 'p', name: 'Eltern' } }))).toEqual({ label: 'muted', inherited: true });
	});
	it('says what applies right now', () => {
		expect(statusLine(item({ projectID: 'a' }))).toEqual({ kind: 'account' });
		expect(statusLine(item({ projectID: 'a', effective: choice('mine'), inheritedFrom: { projectID: 'p', name: 'Eltern' } }))).toEqual({ kind: 'inherited', parent: 'Eltern', mode: 'mine' });
		expect(statusLine(item({ projectID: 'a', own: choice('all'), effective: choice('all') }))).toEqual({ kind: 'own' });
	});
	it('shows the effective mode as selected', () => {
		expect(shownMode(item({ projectID: 'a' }))).toBeNull();
		expect(shownMode(item({ projectID: 'a', effective: choice('custom'), inheritedFrom: { projectID: 'p', name: 'E' } }))).toBe('custom');
	});
});

describe('choiceBody', () => {
	it('sends the mode only, a single switch as a partial change', () => {
		expect(choiceBody('muted')).toEqual({ mode: 'muted' });
		expect(choiceBody('custom', { key: 'comments', on: true })).toEqual({ mode: 'custom', categories: { comments: true } });
		expect(choiceBody('custom', { key: 'agentComments', on: true })).toEqual({ mode: 'custom', agentComments: true });
	});
});

describe('buildTree', () => {
	it('puts roots first by name, children indented below their parent, orphans as roots', () => {
		const rows = buildTree([
			item({ projectID: 'c2', name: 'Zwei', parentID: 'r1' }),
			item({ projectID: 'r2', name: 'beta' }),
			item({ projectID: 'r1', name: 'Alpha' }),
			item({ projectID: 'c1', name: 'eins', parentID: 'r1' }),
			item({ projectID: 'g', name: 'Enkel', parentID: 'c1' }),
			item({ projectID: 'o', name: 'Waise', parentID: 'unknown' })
		]);
		expect(rows.map((r) => [r.item.projectID, r.depth])).toEqual([['r1', 0], ['c1', 1], ['g', 2], ['c2', 1], ['r2', 0], ['o', 0]]);
	});
	it('survives a cycle without looping', () => {
		const rows = buildTree([item({ projectID: 'a', parentID: 'b' }), item({ projectID: 'b', parentID: 'a' })]);
		expect(rows.length).toBeLessThanOrEqual(2);
	});
});

describe('chipText', () => {
	it('reads in German', () => {
		expect(chipText(item({ projectID: 'a' }))).toBe('Wie Konto');
		expect(chipText(item({ projectID: 'a', effective: choice('mine'), inheritedFrom: { projectID: 'p', name: 'E' } }))).toBe('Nur was mich betrifft (geerbt)');
		expect(chipText(item({ projectID: 'a', own: choice('custom'), effective: choice('custom') }))).toBe('Angepasst');
	});
});

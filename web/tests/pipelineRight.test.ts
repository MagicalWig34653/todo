import { describe, expect, it } from 'vitest';
import type { SeatsSnapshot } from '../src/lib/api.js';
import { itemVersion, pipelineCounts, pipelineItems } from '../src/lib/pipelineOverview.js';
import { isReported, stationJam, trailSteps, stackLevel, versionCards } from '../src/lib/pipelineRight.js';

const me = 'AAAAAAAA-0000-0000-0000-000000000001';
const base: SeatsSnapshot = { updatedAt: '2026-12-12T12:00:00Z', stale: false, header: {}, seats: [], queue: [] };
const entry = (id: string, extra: object = {}) => ({ id, type: 'pruefung' as const, card: id, project: 'Todolino', ...extra });

describe('pipeline right half (card 76496935, contracts/seats.yaml 1.8.0)', () => {
	it('puts a finished order at the reported station and derives nothing from older reports', () => {
		const items = pipelineItems({ ...base, queue: [
			entry('test', { station: { id: 'test', state: 'running' } }),
			entry('gate', { station: { id: 'review', state: 'failed', round: 2 } }),
			entry('merge', { station: { id: 'merge', state: 'waiting' } }),
			entry('hang', { station: { id: 'merge', state: 'waiting' }, stuck: { reason: 'CI rot', since: '2026-12-12T08:00:00Z' } }),
			entry('old')
		] }, me);
		expect(items.map((item) => [item.title, item.stage, item.status])).toEqual([
			['test', 'test', 'working'], ['gate', 'review', 'waiting'], ['merge', 'merge', 'waiting'], ['hang', 'merge', 'stuck'], ['old', 'review', 'waiting']
		]);
		expect(items[3].activity).toBe('CI rot');
		expect(items[3].at).toBe('2026-12-12T08:00:00Z');
	});

	it('counts a version or deployment once, only when it hangs or waits for a person', () => {
		const items = pipelineItems({ ...base,
			releases: [{ project: 'Todolino', pending: { version: '1.5.0', state: 'draft' }, stuck: { reason: 'Entwurf seit 7 Tagen' } },
				{ project: 'Wetter', published: { version: '2.0' } }],
			deployments: [{ project: 'Todolino', target: 'NAS', version: '1.3.0', next: { person: 'Lino', personID: me.toLowerCase(), text: 'Update einspielen' } },
				{ project: 'Wetter', target: 'iPhone', version: '2.0' }]
		}, me);
		expect(items.map((item) => [item.stage, item.status, item.mine, item.project])).toEqual([
			['release', 'stuck', false, 'Todolino'], ['use', 'waiting', true, 'Todolino']
		]);
		expect(pipelineCounts(items)).toMatchObject({ stuck: 1, waiting: 1, mine: 1 });
	});

	it('never names the published number for a version collecting without one', () => {
		const published = { version: '0.8.2', state: 'published' as const };
		const title = (release: object) => pipelineItems({ ...base, releases: [{ project: 'Todolino', published, ...release }] }, me)[0].title;
		expect(title({ pending: { state: 'collecting' } })).toBe('');
		expect(title({ pending: { version: null, state: 'draft' }, stuck: { reason: 'Entwurf seit 7 Tagen' } })).toBe('');
		// Nothing collects: a hanging release is still the published one.
		expect(title({ stuck: { reason: 'Store lehnt ab' } })).toBe('0.8.2');
	});

	it('marks rework and changes the version of the item when the verdict changes', () => {
		const queued = (round: number) => pipelineItems({ ...base, queue: [{ ...entry('a'), type: 'folge' as const, rework: { round, reason: 'Bild fehlt' } }] }, me)[0];
		expect(queued(2).rework?.reason).toBe('Bild fehlt');
		expect(itemVersion(queued(2))).not.toBe(itemVersion(queued(3)));
		// Unchanged older reports keep their digest, so nobody sees a false "new" after the update.
		const plain = pipelineItems({ ...base, queue: [entry('b')] }, me)[0];
		expect(itemVersion(plain)).toBe(itemVersion({ ...plain, rework: undefined }));
	});

	it('knows whether the right half was reported at all', () => {
		expect(['merge', 'release', 'use'].map((stage) => isReported(base, stage))).toEqual([false, false, false]);
		expect(['merge', 'release', 'use'].map((stage) => isReported({ ...base, releases: [] }, stage))).toEqual([true, true, false]);
		expect(isReported({ ...base, queue: [entry('a', { station: { id: 'test', state: 'running' } })] }, 'merge')).toBe(true);
	});

	it('shows a jam from hanging entries or from the reported station jam, oldest first', () => {
		const snapshot: SeatsSnapshot = { ...base, jams: [{ station: 'release', reason: 'Entwurf seit 7 Tagen offen', since: '2026-12-05T08:00:00Z' }] };
		expect(stationJam(snapshot, [], 'release', '')).toEqual({ count: 0, since: Date.parse('2026-12-05T08:00:00Z'), reason: 'Entwurf seit 7 Tagen offen' });
		expect(stationJam(snapshot, [], 'merge', '')).toBeNull();
		const items = pipelineItems({ ...base, queue: [entry('hang', { station: { id: 'merge', state: 'waiting' }, stuck: { reason: 'CI rot' } })] }, me);
		expect(stationJam(base, items, 'merge', '')).toEqual({ count: 1, since: null, reason: 'CI rot' });
		expect(stationJam(snapshot, [], 'release', 'Wetter')?.reason).toBe('Entwurf seit 7 Tagen offen');
		expect(stationJam({ ...base, jams: [{ station: 'release', reason: 'x', project: 'Todolino' }] }, [], 'release', 'Wetter')).toBeNull();
	});

	it('words the path with a time per change', () => {
		expect(trailSteps([{ station: 'test', at: '2026-12-12T11:00:00Z' }, { station: 'review', at: '2026-12-12T11:20:00Z', result: 'passed' }])
			.map((step) => [step.station, step.result])).toEqual([['test', null], ['review', 'passed']]);
		expect(trailSteps(null)).toEqual([]);
	});
});

describe('jam stack', () => {
	it('grows an edge from 2, 3 and 5 hanging entries', () => {
		expect([0, 1, 2, 3, 4, 5, 9].map(stackLevel)).toEqual([0, 0, 1, 2, 2, 3, 3]);
	});
});

describe('cards in versions', () => {
	const releases = [{ project: 'Todolino', projectID: 'p1', published: { version: '0.8.2', state: 'published' as const, cards: [{ card: 'Alt', taskID: 'T-1' }] },
		pending: { version: '0.9.0', state: 'draft' as const, cards: [{ card: 'Neu', taskID: 'T-2' }, { card: 'Ohne Nummer' }] } }];

	it('lists every reported card with its version, so the search can find it', () => {
		expect(versionCards(releases, []).map((card) => [card.title, card.state, card.version, card.projectKey])).toEqual([
			['Neu', 'draft', '0.9.0', 'p1'], ['Ohne Nummer', 'draft', '0.9.0', 'p1'], ['Alt', 'published', '0.8.2', 'p1']
		]);
	});

	it('leaves out cards that are still an entry further left', () => {
		expect(versionCards(releases, ['t-2']).map((card) => card.title)).toEqual(['Ohne Nummer', 'Alt']);
	});
});

describe('head numbers of versions', () => {
	const base = { seats: [], updatedAt: '2026-12-13T00:00:00Z' } as unknown as SeatsSnapshot;
	const published = { version: '0.8.2', state: 'published' as const, cards: [{ card: 'Alt' }] };

	it('counts a version that is still collecting or a draft as running, once per project', () => {
		for (const state of ['collecting', 'draft'] as const) {
			const items = pipelineItems({ ...base, releases: [{ project: 'Todolino', published, pending: { version: '0.9.0', state, cards: [{ card: 'Neu' }] } }] }, null);
			expect(items.map((item) => [item.stage, item.status, item.title])).toEqual([['release', 'working', '0.9.0']]);
		}
	});

	it('does not count a published version: it stays reported for good', () => {
		expect(pipelineItems({ ...base, releases: [{ project: 'Todolino', published }] }, null)).toEqual([]);
	});
});

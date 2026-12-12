import { describe, expect, it } from 'vitest';
import type { SeatsSnapshot } from '../src/lib/api.js';
import { itemVersion, pipelineCounts, pipelineItems } from '../src/lib/pipelineOverview.js';

const snapshot: SeatsSnapshot = {
	updatedAt: '2026-12-12T10:00:00Z',
	stale: false,
	header: { hiddenRunning: 19, verdicts: { working: 42, stuck: 3 } },
	seats: [
		{ id: 'claude-1', kind: 'claude', state: 'running', taskID: 'ABC', card: 'Live', verdict: { kind: 'working' } },
		{ id: 'claude-2', kind: 'claude', state: 'running', card: 'Old report' },
		{ id: 'codex-1', kind: 'codex', state: 'running', taskID: 'DEF', card: 'Blocked task', verdict: { kind: 'idle' },
			waitingFor: { kind: 'review', person: 'Owner', personID: 'me', refID: 'review-id' } },
		{ id: 'claude-3', kind: 'claude', state: 'free' }
	],
	queue: [
		{ id: 'f-old', type: 'folge', taskID: 'abc', card: 'Same task' },
		{ id: 'f-wait', type: 'wartet', card: 'Wait' },
		{ id: 'f-test', type: 'rechenlauf', card: 'Test' },
		{ id: 'f-review', type: 'pruefung', card: 'Waiting for a reviewer' },
		{ id: 'f-review2', type: 'pruefung', card: 'Under review', reviewer: 'Verifier' }
	]
};

describe('Pipeline from the existing seat report', () => {
	it('counts each card once and uses only reported work, with neither capacity nor pending review mistaken for running work', () => {
		const items = pipelineItems(snapshot, 'me');
		expect(items.map(({ stage, status }) => [stage, status])).toEqual([
			['work', 'working'], ['work', 'unknown'], ['work', 'stuck'],
			['waiting', 'waiting'], ['test', 'working'], ['review', 'waiting'], ['review', 'working']
		]);
		expect(pipelineCounts(items)).toEqual({ working: 3, waiting: 2, stuck: 1, unknown: 1, mine: 2, mineStuck: 1, mineWaiting: 1 });
		expect(items.find((item) => item.title === 'Blocked task')?.ref).toEqual({ type: 'review', id: 'review-id' });
	});

	it('keeps the previous-visit marker stable when only a heartbeat changes', () => {
		const [before] = pipelineItems(snapshot, 'me');
		const [after] = pipelineItems({ ...snapshot, seats: snapshot.seats.map((seat) => ({
			...seat, lastSign: '2026-12-12T10:02:00Z'
		})) }, 'me');
		expect(itemVersion(before!)).toBe(itemVersion(after!));
		expect(itemVersion({ ...after!, activity: 'Changed' })).not.toBe(itemVersion(before!));
	});

	it('handles data from a reporter that did not send queues, verdicts or task IDs', () => {
		const items = pipelineItems({ ...snapshot, queue: undefined, seats: [snapshot.seats[1]!] }, 'me');
		expect(items).toMatchObject([{ title: 'Old report', stage: 'work', status: 'unknown', ref: null }]);
		expect(pipelineItems(null, 'me')).toEqual([]);
	});
});

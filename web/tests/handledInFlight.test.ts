import { afterEach, describe, expect, it } from 'vitest';
import { createApi } from '../src/lib/api.js';
import { forgetHandled, noteWrite, withoutHandled } from '../src/lib/handled.js';

// Card 2ECC9F8C: an answer counts from the tap on, not from the server's reply ("Jetzt" showed it as open meanwhile).
const now = () => ({
	now: {
		counts: { waiting: 3, running: 0 },
		waiting: [
			{ kind: 'question', id: 'q1', taskID: 't1' },
			{ kind: 'review', id: 'r2', taskID: 't2' },
			{ kind: 'question', id: 'q3', taskID: 't3' }
		]
	},
	projects: [{ openQuestions: [{ id: 'q1', taskID: 't1' }], pendingReviews: [{ id: 'r2', taskID: 't2' }] }]
});

/** A server whose writes wait until the test lets them through (or fail). */
function slowServer() {
	let settleWrite: (status: number) => void = () => {};
	const api = createApi(async (_path, init) => {
		if (init?.method !== 'POST') return Response.json(now());
		const status = await new Promise<number>((r) => (settleWrite = r));
		return status === 200 ? Response.json({ id: _path.includes('/review/') ? 'r2' : 'q1' }) : new Response(null, { status });
	});
	return { api, reply: (status = 200) => settleWrite(status) };
}
const tick = () => new Promise((r) => setTimeout(r));
const shown = async (api: ReturnType<typeof createApi>) => {
	const page = await api.overviewNow();
	return { waiting: page.now!.waiting.map((w) => w.id), count: page.now!.counts.waiting, project: [...page.projects![0].openQuestions, ...page.projects![0].pendingReviews].map((x) => x.id) };
};

describe('an action counts while it is on its way', () => {
	afterEach(() => forgetHandled());

	it('takes an answered question off "Jetzt" before the server has replied', async () => {
		const { api, reply } = slowServer();
		const sending = api.answerQuestion('q1', 'Ja');
		await tick();
		expect(await shown(api)).toEqual({ waiting: ['r2', 'q3'], count: 2, project: ['r2'] });
		reply();
		await sending;
		expect(await shown(api)).toEqual({ waiting: ['r2', 'q3'], count: 2, project: ['r2'] });
	});

	it('takes a decided review off before the server has replied', async () => {
		const { api, reply } = slowServer();
		const sending = api.decideReview('t2', 'accept');
		await tick();
		expect(await shown(api)).toEqual({ waiting: ['q1', 'q3'], count: 2, project: ['q1'] });
		reply();
		await sending;
		expect((await shown(api)).waiting).toEqual(['q1', 'q3']);
	});

	it('brings both back when the server refuses', async () => {
		const { api, reply } = slowServer();
		for (const send of [() => api.answerQuestion('q1', 'Ja'), () => api.decideReview('t2', 'accept')]) {
			const sending = send().catch(() => 'failed');
			await tick();
			reply(500);
			expect(await sending).toBe('failed');
			expect(await shown(api)).toEqual({ waiting: ['q1', 'r2', 'q3'], count: 3, project: ['q1', 'r2'] });
		}
	});

	it('filters what a page already holds', () => {
		const held = now();
		noteWrite('POST', '/v1/questions/q1/answer', {}, { id: 'q1' });
		expect(withoutHandled(held).now.counts.waiting).toBe(2);
	});

	// The board and the project view: short entries without state on the card itself.
	it('takes it off the card of the command center, with its counter', async () => {
		const center = () => ({ lanes: [{ cards: [{ task: { id: 't1' }, openQuestionCount: 2, questions: [{ id: 'q1' }, { id: 'q9' }], pendingReview: { id: 'r1' } }] }] });
		const api = createApi(async (_path, init) => (init?.method === 'POST' ? new Promise<Response>(() => {}) : Response.json(center())));
		void api.answerQuestion('q1', 'Ja');
		void api.decideReview('t1', 'accept');
		const card = withoutHandled(center()).lanes[0].cards[0];
		expect([card.questions.map((q) => q.id), card.openQuestionCount, card.pendingReview]).toEqual([['q9'], 1, null]);
	});

	it('keeps the answered question in the history of its card', () => {
		noteWrite('POST', '/v1/questions/q1/answer', {}, { id: 'q1' });
		expect(withoutHandled({ questions: [{ id: 'q1', state: 'answered' }] }).questions).toHaveLength(1);
	});
});

import { afterEach, describe, expect, it } from 'vitest';
import { createApi } from '../src/lib/api.js';
import { forgetHandled, noteWrite, withoutHandled } from '../src/lib/handled.js';

// Card 2ECC9F8C: what was answered or decided must never come back, however old the answer that still carries it is.
const reply = (body: unknown) => Response.json(body);

/** An API whose lists keep saying "still open": the server copy (or a slow request) that was read before the action. */
function staleServer() {
	const question = { id: 'q1', state: 'open' };
	const review = { id: 'r1', taskID: 't1', state: 'pending' };
	return createApi(async (path, init) => {
		if (init?.method === 'POST' && path.endsWith('/questions/q1/answer')) return reply({ ...question, state: 'answered' });
		if (init?.method === 'POST' && path.endsWith('/tasks/t1/review/decision')) return reply({ ...review, state: 'accepted' });
		if (init?.method === 'POST' && path.endsWith('/tasks/t1/review/undo')) return reply(review);
		if (path.includes('/questions')) return reply([question, { id: 'q2', state: 'open' }]);
		if (path.includes('/reviews')) return reply([review]);
		if (path.includes('/feed'))
			return reply({
				needsYou: [
					{ id: 'question:q1', kind: 'question', questionID: 'q1' },
					{ id: 'review:r1', kind: 'review', reviewID: 'r1' },
					{ id: 'due:t9', kind: 'due' }
				],
				needsYouTotal: 3
			});
		return reply({ lanes: [{ cards: [{ task: { id: 't1' }, openQuestions: [question] }] }] });
	});
}

describe('handled things stay gone', () => {
	afterEach(() => forgetHandled());

	it('keeps the chat of an answered question and a decided review: a comment only refers to it', () => {
		noteWrite('POST', '/v1/questions/q1/answer', {}, { id: 'q1' });
		noteWrite('POST', '/v1/tasks/t1/review/decision', {}, { id: 'r1' });
		const chat = [{ id: 'c1', body: 'Variante B gewählt', reviewID: 'r1' }, { id: 'c2', body: 'Ja', questionID: 'q1' }];
		expect(withoutHandled(chat)).toEqual(chat);
	});

	it('drops an answered question from every later answer of the server', async () => {
		const api = staleServer();
		expect((await api.listQuestions({ state: 'open' })).map((q) => q.id)).toEqual(['q1', 'q2']);
		await api.answerQuestion('q1', 'Ja');
		expect((await api.listQuestions({ state: 'open' })).map((q) => q.id)).toEqual(['q2']);
		const feed = await api.forYou({ limit: 30 });
		expect(feed.needsYou.map((n) => n.id)).toEqual(['review:r1', 'due:t9']);
		expect(feed.needsYouTotal).toBe(2);
	});

	it('drops a decided review, and brings it back after "undo"', async () => {
		const api = staleServer();
		await api.decideReview('t1', 'accept');
		expect(await api.listReviews({ state: 'pending' })).toEqual([]);
		await api.undoReviewDecision('t1');
		expect((await api.listReviews({ state: 'pending' })).map((r) => r.id)).toEqual(['r1']);
	});

	it('also covers an answer sent through a feed action', async () => {
		const api = staleServer();
		await api.performAction('POST', '/v1/questions/q1/answer', { answer: 'Ja' });
		expect((await api.listQuestions({ state: 'open' })).map((q) => q.id)).toEqual(['q2']);
	});

	it('keeps the answered question where the server reports it as answered', async () => {
		const api = createApi(async (_path, init) => reply(init?.method === 'POST' ? { id: 'q1', state: 'answered' } : [{ id: 'q1', state: 'answered' }]));
		await api.answerQuestion('q1', 'Ja');
		expect((await api.listQuestions({ state: 'all' as never })).length).toBe(1);
	});

	it('changes nothing when the answer failed', async () => {
		const api = createApi(async (_path, init) => (init?.method === 'POST' ? new Response(null, { status: 500 }) : reply([{ id: 'q1', state: 'open' }])));
		await api.answerQuestion('q1', 'Ja').catch(() => undefined);
		expect((await api.listQuestions({ state: 'open' })).length).toBe(1);
	});
});

// Card 82DC34E0: a read that overlapped a write must not hand the state from before the write to a view.
import { describe, expect, it } from 'vitest';
import { createApi } from '../src/lib/api';

describe('reads overlapping a write', () => {
	it('a read started before a write and answered after it is asked again', async () => {
		let state = 'old';
		let releaseRead!: () => void;
		const reads: string[] = [];
		const api = createApi(async (url, init) => {
			if ((init?.method ?? 'GET') === 'GET') {
				const seen = state;
				reads.push(seen);
				// The first read leaves before the write and arrives after it.
				if (reads.length === 1) await new Promise<void>((r) => (releaseRead = r));
				return Response.json({ items: [{ id: 'q', prompt: seen }], nextCursor: null });
			}
			state = 'new';
			return new Response(null, { status: 204 });
		});
		const read = api.listQuestions({});
		await Promise.resolve();
		await api.answerQuestion('q', 'Blau');
		releaseRead();
		const page = (await read) as unknown as { items: { prompt: string }[] };
		expect(reads).toEqual(['old', 'new']);
		expect(page.items[0].prompt).toBe('new');
	});

	it('a read without a write in between is sent once', async () => {
		let n = 0;
		const api = createApi(async () => (n++, Response.json({ items: [], nextCursor: null })));
		await api.listQuestions({});
		expect(n).toBe(1);
	});
});

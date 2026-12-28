import { expect, it, vi } from 'vitest';
import { createApi } from '../src/lib/api.js';

// Card AC2D6402: no key waits for the server any more, so a write must reach it even when the page is reloaded or closed
// right after the tap. Browsers allow 64 KB of such requests at a time and refuse every one beyond that.
it('small writes outlive the page, reads and writes beyond the limit of the browser do not', async () => {
	const kept: (boolean | undefined)[] = [];
	const answers: (() => void)[] = [];
	const api = createApi((_url, init) => {
		kept.push(init?.keepalive);
		return new Promise((done) => answers.push(() => done(new Response('{"id":"t","version":1}', { status: 200 }))));
	});
	const flush = async () => {
		await vi.waitFor(() => expect(answers.length).toBeGreaterThan(0));
		answers.splice(0).forEach((answer) => answer());
	};
	const read = api.getPlanning('t');
	await flush();
	await read;
	const first = api.createTask('p', 'Milch', { description: 'ä'.repeat(20_000) });
	const second = api.createTask('p', 'Brot', { description: 'ä'.repeat(20_000) });
	await flush();
	await Promise.all([first, second]);
	const third = api.createTask('p', 'Brot', { description: 'ä'.repeat(20_000) });
	await flush();
	await third;
	expect(kept.map(Boolean)).toEqual([false, true, false, true]);
});

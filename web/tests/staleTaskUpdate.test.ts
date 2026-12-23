import { describe, expect, it } from 'vitest';
import { createApi, type Task } from '../src/lib/api.js';

// Card 2ECC9F8C: a card painted from the last state can be edited before the fresh one has arrived. The write is made again
// on the current version when nobody else changed the edited field; a real conflict is still reported.
const stale = { id: 't1', version: 1, title: 'Nav C', status: 'open' } as Task;

function server(current: Partial<Task>) {
	const sent: { version: number }[] = [];
	const api = createApi(async (path, init) => {
		if (path.endsWith('/context')) return Response.json({ task: { ...stale, version: 2, ...current } });
		const body = JSON.parse(String(init?.body));
		sent.push(body);
		if (body.version !== 2) return Response.json({ error: true, reason: 'version_conflict' }, { status: 409 });
		return Response.json({ ...stale, ...body, version: 3 });
	});
	return { api, sent };
}

describe('writing from a card that is older than the server', () => {
	it('writes on the current version when the field is untouched', async () => {
		const { api, sent } = server({ status: 'done' });
		expect((await api.updateTask(stale, { title: 'Nav C neu' })).title).toBe('Nav C neu');
		expect(sent.map((s) => s.version)).toEqual([1, 2]);
	});

	it('never repeats a move or a status change: the person has to see the current card first', async () => {
		const { api, sent } = server({ title: 'Anders' });
		await expect(api.updateTask(stale, { projectID: 'p2' })).rejects.toMatchObject({ status: 409 });
		await expect(api.updateTask(stale, { status: 'done' })).rejects.toMatchObject({ status: 409 });
		expect(sent).toHaveLength(2);
	});

	it('reports the conflict when somebody else changed the same field', async () => {
		const { api, sent } = server({ title: 'Anders' });
		await expect(api.updateTask(stale, { title: 'Nav C neu' })).rejects.toMatchObject({ status: 409 });
		expect(sent).toHaveLength(1);
	});
});

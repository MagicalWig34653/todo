import { describe, expect, it } from 'vitest';
import { ApiError, createApi, type FetchLike } from '../src/lib/api';
import { buildTree, selfAndDescendants } from '../src/lib/projectTree';

function recorder(response: Response) {
	const calls: { url: string; init?: RequestInit }[] = [];
	const fetchFn: FetchLike = async (url, init) => {
		calls.push({ url, init });
		return response;
	};
	return { calls, api: createApi(fetchFn) };
}

describe('api client', () => {
	it('a background read does not hold up whenQuiet, a normal read does (header chip must not shift the deferred reads)', async () => {
		let release: () => void = () => undefined;
		const gate = new Promise<void>((resolve) => (release = resolve));
		const api = createApi(async () => (await gate, Response.json({ projectID: 'p', own: null, effective: null })));
		const background = api.projectNotify('p', { background: true });
		const first = Date.now();
		await api.whenQuiet(500);
		expect(Date.now() - first, 'nothing counts as outstanding, so it returns at once').toBeLessThan(200);
		const normal = api.projectNotify('p');
		const started = Date.now();
		const quiet = api.whenQuiet(300);
		await quiet;
		expect(Date.now() - started, 'a normal read keeps whenQuiet waiting until its cap').toBeGreaterThanOrEqual(250);
		release();
		await Promise.all([background, normal]);
	});

	it('sends JSON content type and version on PATCH', async () => {
		const { calls, api } = recorder(Response.json({ id: 'p', parentID: null, name: 'x', version: 2 }));
		await api.renameProject({ id: 'p', parentID: null, name: 'a', version: 1 }, 'x');
		expect(calls[0].url).toBe('/v1/projects/p');
		expect(calls[0].init?.method).toBe('PATCH');
		expect((calls[0].init?.headers as Record<string, string>)['Content-Type']).toBe('application/json');
		expect(JSON.parse(calls[0].init?.body as string)).toEqual({ version: 1, name: 'x' });
	});

	it('addresses the chat of a task, a question or a review', async () => {
		const calls: { url: string; init?: RequestInit }[] = [];
		const api = createApi(async (url, init) => (calls.push({ url, init }), Response.json([])));
		await api.listComments('t');
		await api.listComments('t', 'task');
		await api.listComments('t', { questionID: 'q' });
		await api.listComments('t', { reviewID: 'r' });
		expect(calls.map((c) => c.url)).toEqual(['/v1/tasks/t/comments', '/v1/tasks/t/comments?thread=task', '/v1/tasks/t/comments?questionID=q', '/v1/tasks/t/comments?reviewID=r']);
		await api.createComment('t', 'hi');
		await api.createComment('t', 'hi', 'task');
		await api.createComment('t', 'hi', { questionID: 'q' });
		await api.createComment('t', 'hi', { reviewID: 'r' });
		expect(calls.slice(4).map((c) => JSON.parse(c.init?.body as string))).toEqual([{ body: 'hi' }, { body: 'hi' }, { body: 'hi', questionID: 'q' }, { body: 'hi', reviewID: 'r' }]);
	});

	it('uses moveToRoot when moving to the top level', async () => {
		const { calls, api } = recorder(Response.json({}));
		await api.moveProject({ id: 'p', parentID: 'q', name: 'a', version: 3 }, null);
		expect(JSON.parse(calls[0].init?.body as string)).toEqual({ version: 3, moveToRoot: true });
	});

	it('maps 409 version_conflict to a conflict error', async () => {
		const { api } = recorder(Response.json({ error: true, reason: 'version_conflict' }, { status: 409 }));
		const error = await api.deleteTask('t').catch((e) => e);
		expect(error).toBeInstanceOf(ApiError);
		expect(error.isConflict).toBe(true);
	});

	it('returns undefined for 204 and reports network failure as status 0', async () => {
		const { api } = recorder(new Response(null, { status: 204 }));
		expect(await api.logout()).toBeUndefined();
		const failing = createApi(async () => {
			throw new TypeError('offline');
		});
		await expect(failing.me()).rejects.toMatchObject({ status: 0 });
	});
});

describe('project tree', () => {
	const projects = [
		{ id: 'a', parentID: null, name: 'A', version: 1 },
		{ id: 'b', parentID: 'a', name: 'B', version: 1 },
		{ id: 'c', parentID: 'b', name: 'C', version: 1 },
		{ id: 'd', parentID: null, name: 'D', version: 1 }
	];
	it('nests children', () => {
		const tree = buildTree(projects);
		expect(tree.map((n) => n.project.id)).toEqual(['a', 'd']);
		expect(tree[0].children[0].children[0].project.id).toBe('c');
	});
	it('collects descendants as invalid move targets', () => {
		expect([...selfAndDescendants(projects, 'a')].sort()).toEqual(['a', 'b', 'c']);
	});
});

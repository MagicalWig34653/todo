import { describe, expect, it } from 'vitest';
import { ApiError, createApi, type Project, type Task } from '../src/lib/api.js';
import { describeError } from '../src/lib/errors.js';
import { moveTargets } from '../src/lib/projectTree.js';

const project = (id: string, extra: Partial<Project> = {}) => ({ id, name: id, version: 1, createdAt: id, ...extra }) as Project;

describe('moving a card to another project (card B48A82D3)', () => {
	it('offers only other projects with edit right, in tree order with depth', () => {
		const all = [
			project('a', { role: 'edit' }),
			project('b', { role: 'comment' }),
			project('c', { parentID: 'b', role: 'manage' }),
			project('d', { role: 'read' }),
			project('e')
		];
		expect(moveTargets(all, 'a').map((x) => [x.project.id, x.depth])).toEqual([['c', 1], ['e', 0]]);
		expect(moveTargets(all, null).map((x) => x.project.id)).toEqual(['a', 'c', 'e']);
	});

	it('sends the target and takes the subtasks along', async () => {
		const calls: { url: string; init?: RequestInit }[] = [];
		const api = createApi(async (url, init) => (calls.push({ url: String(url), init }), Response.json({})));
		await api.updateTask({ id: 't1', version: 3 } as Task, { projectID: 'p2', withSubtasks: true });
		expect(calls[0].url).toBe('/v1/tasks/t1');
		expect(JSON.parse(calls[0].init!.body as string)).toEqual({ version: 3, projectID: 'p2', withSubtasks: true });
	});

	it('explains the refusal because of open runner work, and keeps the version conflict apart', () => {
		expect(describeError(new ApiError(409, 'agent_work_open'))).toContain('offene Runner-Arbeit');
		expect(describeError(new ApiError(409, 'version_conflict'))).toContain('an anderer Stelle geändert');
	});
});

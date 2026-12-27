import { describe, expect, it } from 'vitest';
import { createApi } from '../src/lib/api.js';
import { areaOf } from '../src/lib/areas.js';
import { describeError } from '../src/lib/errors.js';
import { ApiError } from '../src/lib/api.js';
import { parseRoute, buildPath } from '../src/lib/routing.js';
import { daysLeft } from '../src/lib/trash.js';

describe('card trash', () => {
	it('has its own address and belongs to the tasks area', () => {
		expect(parseRoute('/trash').view).toBe('trash');
		expect(buildPath({ view: 'trash' })).toBe('/trash');
		expect(areaOf('trash')).toBe('tasks');
	});

	it('counts the days until a card is removed for good', () => {
		const now = new Date('2026-12-25T10:00:00Z');
		expect(daysLeft('2027-01-24T10:00:00Z', now)).toBe(30);
		expect(daysLeft('2026-12-25T11:00:00Z', now)).toBe(1);
		expect(daysLeft('2026-12-24T10:00:00Z', now)).toBe(0);
	});

	it('lists and restores through the REST routes', async () => {
		const calls: string[] = [];
		const api = createApi(async (url, init) => {
			calls.push(`${init?.method} ${String(url)}`);
			return new Response('[]', { status: 200, headers: { 'content-type': 'application/json' } });
		});
		await api.listTrash();
		await api.restoreTask('abc');
		expect(calls).toEqual(['GET /v1/trash', 'POST /v1/tasks/abc/restore']);
	});

	it('explains why a card with running agent work cannot be deleted', () => {
		const text = describeError(new ApiError(409, 'task_has_open_agent_job'));
		expect(text).toContain('Agent');
		expect(text).not.toContain('task_has');
	});
});

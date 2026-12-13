import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Project } from '../src/lib/api.js';

const listAssignees = vi.fn();
vi.mock('../src/lib/api.js', async (importActual) => ({
	...(await importActual<typeof import('../src/lib/api.js')>()),
	api: { listAssignees: (id: string) => listAssignees(id), forMe: vi.fn() }
}));
vi.mock('../src/lib/workspace.svelte.js', () => ({ workspace: { projects: [] as Project[] } }));

const { directory } = await import('../src/lib/assignees.svelte.js');
const { workspace } = await import('../src/lib/workspace.svelte.js');

const project = (id: string, role: Project['role']) => ({ id, role }) as Project;
const person = { userID: 'u-00000001', displayName: 'Ben', role: 'edit' };

describe('directory.stateOf: the people list says where it stands (overview filter)', () => {
	beforeEach(() => {
		directory.reset();
		listAssignees.mockReset();
		workspace.projects = [project('p-edit', 'edit'), project('p-read', 'read')];
	});

	it('is null for an account that may not assign: no line, no retry', async () => {
		expect(directory.stateOf('p-read')).toBeNull();
		await directory.load('p-read');
		expect(listAssignees).not.toHaveBeenCalled();
		expect(directory.stateOf('p-read')).toBeNull();
	});

	it('loading, then ready', async () => {
		let release: (l: unknown[]) => void = () => undefined;
		listAssignees.mockReturnValue(new Promise((r) => (release = r)));
		const loading = directory.load('p-edit');
		expect(directory.stateOf('p-edit')).toBe('loading');
		release([person]);
		await loading;
		expect(directory.stateOf('p-edit')).toBe('ready');
		expect(directory.people('p-edit')).toHaveLength(1);
	});

	it('error, retried by force; a list that is there stays ready when a later load fails', async () => {
		listAssignees.mockRejectedValueOnce(new Error('boom'));
		await directory.load('p-edit');
		expect(directory.stateOf('p-edit')).toBe('error');
		listAssignees.mockResolvedValueOnce([person]);
		await directory.load('p-edit', true);
		expect(directory.stateOf('p-edit')).toBe('ready');
		listAssignees.mockRejectedValueOnce(new Error('boom'));
		await directory.load('p-edit', true);
		expect(directory.stateOf('p-edit')).toBe('ready');
		expect(directory.people('p-edit')).toHaveLength(1);
	});
});

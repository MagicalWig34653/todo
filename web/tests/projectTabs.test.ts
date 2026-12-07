import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { initialProjectTab, rememberProjectTab } from '../src/lib/projectTabs.js';

const scope = { accountID: 'account-a', projectID: 'project-a' };

describe('project tab preference', () => {
	beforeEach(() => {
		const entries = new Map<string, string>();
		vi.stubGlobal('localStorage', {
			getItem: (key: string) => entries.get(key) ?? null,
			setItem: (key: string, value: string) => entries.set(key, value)
		});
		vi.stubGlobal('location', { origin: 'https://todo.example' });
	});

	afterEach(() => vi.unstubAllGlobals());

	it('isolates selections by server, account and project', () => {
		rememberProjectTab(scope, 'overview');
		expect(initialProjectTab(scope, true)).toBe('overview');
		expect(initialProjectTab({ ...scope, accountID: 'account-b' }, true)).toBe('tasks');
		expect(initialProjectTab({ ...scope, projectID: 'project-b' }, true)).toBe('tasks');
		vi.stubGlobal('location', { origin: 'https://another-todo.example' });
		expect(initialProjectTab(scope, true)).toBe('tasks');
	});

	it('honors explicit links without replacing the remembered selection', () => {
		rememberProjectTab(scope, 'overview');
		for (const sub of ['list', 'board', 'pipeline', 'deploy', 'graph'] as const) {
			expect(initialProjectTab(scope, true, sub)).toBe('tasks');
		}
		expect(initialProjectTab(scope, true)).toBe('overview');

		rememberProjectTab(scope, 'tasks');
		expect(initialProjectTab(scope, true, 'overview')).toBe('overview');
		expect(initialProjectTab(scope, true)).toBe('tasks');
	});

	it('the chat tab exists in every mode, follows the address and is never remembered', () => {
		expect(initialProjectTab(scope, true, 'chat')).toBe('chat');
		expect(initialProjectTab(scope, false, 'chat')).toBe('chat');
		rememberProjectTab(scope, 'overview');
		rememberProjectTab(scope, 'chat');
		expect(initialProjectTab(scope, true)).toBe('overview');
	});

	it('never remembers the deploy tab (it only exists while the project has a target)', () => {
		rememberProjectTab(scope, 'overview');
		rememberProjectTab(scope, 'deploy');
		expect(initialProjectTab(scope, true)).toBe('overview');
		expect(initialProjectTab(scope, true, 'deploy')).toBe('tasks');
	});

	it('falls back to tasks for missing or unavailable tabs and when writing or reading fails', () => {
		expect(initialProjectTab(scope, true)).toBe('tasks');
		rememberProjectTab(scope, 'overview');
		expect(initialProjectTab(scope, false)).toBe('tasks');
		expect(initialProjectTab(scope, false, 'overview')).toBe('tasks');

		vi.stubGlobal('localStorage', { getItem: () => 'retired-tab' });
		expect(initialProjectTab(scope, true)).toBe('tasks');

		const blocked = () => { throw new DOMException('Storage blocked', 'SecurityError'); };
		vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked });
		expect(initialProjectTab(scope, true)).toBe('tasks');
		expect(() => rememberProjectTab(scope, 'overview')).not.toThrow();
		expect(initialProjectTab(scope, true, 'overview')).toBe('overview');
	});
});

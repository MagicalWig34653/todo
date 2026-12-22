import { describe, expect, it } from 'vitest';
import { checklistRows, storedValue, type LocalOnlyProject } from './voiceLocalOnly.js';

const project = (id: string, name: string, extra: Partial<LocalOnlyProject> = {}): LocalOnlyProject =>
	({ id, name, path: name, owner: 'Anna', parentID: null, selected: false, always: false, ...extra });

describe('local-only voice projects', () => {
	const projects = [
		project('a', 'Praxis'),
		project('b', 'Termine', { parentID: 'a', path: 'Praxis › Termine' }),
		project('c', 'Kubus Website', { always: true })
	];

	it('a chosen project covers its subprojects, and Kubus is always covered', () => {
		const rows = checklistRows(projects, new Set(['a']), false);
		expect(rows.map((r) => [r.id, r.checked, r.disabled, r.reason])).toEqual([
			['a', true, false, null],
			['b', true, true, 'parent'],
			['c', true, true, 'always']
		]);
	});

	it('a locked choice disables every box', () => {
		expect(checklistRows(projects, new Set(), true).every((r) => r.disabled)).toBe(true);
	});

	it('the stored value is the sorted list of chosen ids', () => {
		expect(storedValue(new Set(['b', 'a']))).toBe('a,b');
		expect(storedValue(new Set())).toBe('');
	});
});

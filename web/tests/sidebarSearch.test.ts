import { describe, expect, it } from 'vitest';
import { markParts, searchRows } from '../src/lib/sidebarSearch';
import type { SearchHit } from '../src/lib/api';

const hit = (kind: 'project' | 'task', id: string) => ({ kind, id }) as SearchHit;

describe('searchRows', () => {
	it('lists projects before tasks, at most eight, and says whether there is more', () => {
		const hits = [hit('task', 't1'), hit('project', 'p1'), ...Array.from({ length: 8 }, (_, i) => hit('task', `x${i}`))];
		const { rows, more } = searchRows(hits, false);
		expect(rows.map((r) => r.id).slice(0, 3)).toEqual(['p1', 't1', 'x0']);
		expect(rows).toHaveLength(8);
		expect(more).toBe(true);
	});
	it('says there is more when the server has a further page', () => {
		expect(searchRows([hit('task', 'a')], true).more).toBe(true);
		expect(searchRows([hit('task', 'a')], false).more).toBe(false);
	});
});

describe('markParts', () => {
	it('splits a title around the first place of the word, ignoring case', () => {
		expect(markParts('Im Garten planen', 'gart')).toEqual(['Im ', 'Gart', 'en planen']);
		expect(markParts('Impressum', 'gart')).toEqual(['Impressum', '', '']);
	});
});

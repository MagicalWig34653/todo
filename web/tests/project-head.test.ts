import { describe, expect, it } from 'vitest';
import { doneSummary, waitingForYou } from '../src/lib/projectHead.js';

describe('line above the project name', () => {
	const tasks = (...status: string[]) => status.map((s) => ({ status: s }));
	it('counts the done tasks', () => {
		expect(doneSummary(tasks('done', 'open', 'done'))).toBe('2 von 3 Aufgaben erledigt');
		expect(doneSummary(tasks('open'))).toBe('0 von 1 Aufgabe erledigt');
	});
	it('says nothing for a project without tasks', () => {
		expect(doneSummary([])).toBe('');
	});
	it('names what waits for the person', () => {
		expect(waitingForYou(undefined)).toBe('');
		expect(waitingForYou({ count: 1, blocking: 1, reviews: 0 })).toBe('1 Frage an dich');
		expect(waitingForYou({ count: 2, blocking: 0, reviews: 2 })).toBe('2 Reviews an dich');
		expect(waitingForYou({ count: 3, blocking: 0, reviews: 1 })).toBe('3 Dinge warten auf dich');
		expect(waitingForYou({ count: 2, blocking: 0, reviews: 0, deploys: 1 })).toBe('2 Dinge warten auf dich');
	});
});

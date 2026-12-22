import { readFileSync } from 'node:fs';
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

describe('project head look', () => {
	it('shows what waits for you with the catalog status, and the large title like every page head', () => {
		const source = readFileSync(new URL('../src/lib/components/ProjectPage.svelte', import.meta.url), 'utf8');
		expect(source).toContain('<Status state="waiting" plain>');
		expect(source).toContain('text-[2rem] leading-[1.1] font-light tracking-[-0.035em]');
		expect(source).toContain('sm:text-[2.625rem]');
	});
});

describe('findings of the second reviewer', () => {
	const read = (path: string) => readFileSync(new URL(`../src/lib/components/${path}`, import.meta.url), 'utf8');
	it('frames what waits for the person with a border, since surface classes override a ring', () => {
		for (const file of ['assistant/AssistantAction.svelte', 'chat/ChatQuestion.svelte']) {
			expect(read(file)).toContain('border-signal border-2');
			expect(read(file)).not.toContain('ring-signal');
		}
	});
	it('keeps the description free of a border, so its measured height fits', () => {
		expect(read('ProjectPage.svelte')).toMatch(/shadow-none! [^"]*border-0/);
	});
	it('still explains on hover why the name cannot be changed', () => {
		expect(read('ProjectPage.svelte')).toContain('disabled:pointer-events-auto');
	});
	it('does not box the arrow of an open section', () => {
		expect(read('ProjectSections.svelte')).toContain('aria-expanded:bg-transparent');
	});
});

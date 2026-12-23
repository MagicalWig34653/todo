import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { doneSummary, fitViews, waitingForYou } from '../src/lib/projectHead.js';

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

describe('views the switch has room for', () => {
	const all = ['board', 'list', 'overview', 'chat', 'deploy'];
	it('shows all of them when they fit', () => {
		expect(fitViews(all, 'board', 5)).toEqual(all);
		expect(fitViews(all, 'list', Infinity)).toEqual(all);
	});
	it('leaves the last ones to the menu when the room is short', () => {
		expect(fitViews(all, 'board', 3)).toEqual(['board', 'list', 'overview']);
	});
	it('always names the open view', () => {
		expect(fitViews(all, 'deploy', 3)).toEqual(['board', 'list', 'deploy']);
		expect(fitViews(all, 'graph', 5)).toEqual(['board', 'list', 'overview', 'chat', 'graph']);
		expect(fitViews(['board', 'list'], 'graph', 5)).toEqual(['board', 'list', 'graph']);
	});
});

describe('project head look', () => {
	const page = readFileSync(new URL('../src/lib/components/ProjectPage.svelte', import.meta.url), 'utf8');
	const head = page.slice(page.indexOf('<header'), page.indexOf('</header>'));
	it('is a line, the large name, the view switch and one key; everything else is in the menu beside the name', () => {
		expect(head).toContain('text-[clamp(2.25rem,9.95vw,2.5rem)] leading-[1.08] font-light tracking-[-0.035em]');
		expect(head).toContain('menu:text-[2.625rem]');
		for (const inHead of ['view-switch', 'project-more', '<NewTaskKey', 'project-summary']) expect(head).toContain(inHead);
		for (const inMenu of ['<ShareItem', 'RoleChip', 'project-notify-open', 'project-description', 'display-menu']) {
			expect(head).not.toContain(inMenu);
			expect(page).toContain(inMenu);
		}
	});
});

describe('the key for a new task in a project somebody may only read', () => {
	const read = (path: string) => readFileSync(new URL(`../src/lib/components/${path}`, import.meta.url), 'utf8');
	it('is locked and says why, like every other change there', () => {
		expect(read('ProjectPage.svelte')).toContain("<NewTaskKey locked={canEditTasks ? undefined : needText('addTask')} />");
		expect(read('app/NewTaskKey.svelte')).toContain('disabled={!!locked}');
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
	it('still explains on hover why the name cannot be changed', () => {
		expect(read('ProjectPage.svelte')).toContain('disabled:pointer-events-auto');
	});
	it('does not box the arrow of an open section', () => {
		expect(read('ProjectSections.svelte')).toContain('aria-expanded:bg-transparent');
	});
});

describe('findings of the acceptance run', () => {
	const read = (path: string) => readFileSync(new URL(`../src/lib/components/${path}`, import.meta.url), 'utf8');
	it('gives the assistant the whole screen below the desktop width, so the page beside it is never crushed', () => {
		const panel = read('assistant/AssistantPanel.svelte');
		expect(panel).toContain('lg:left-auto lg:w-[372px]');
		expect(panel).not.toMatch(/menu:(left-auto|w-\[|hidden|inline-flex|border-l)/);
		// From the desktop width on the page makes room for it, also where the wide margin starts (xl).
		expect(read('Workspace.svelte')).toContain("sideAssistant.open ? 'lg:pr-[388px] xl:pr-[396px]' : 'xl:pr-4'");
		expect(panel + read('assistant/AssistantConversation.svelte')).not.toContain('min-width: 768px');
	});
	it('names no empty list of card conversations', () => {
		expect(read('chat/ChatThreadList.svelte')).toContain("{#if shown.cards.length > 0 || filter === 'unread'}");
	});
});

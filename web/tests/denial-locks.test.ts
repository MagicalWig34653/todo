import { render } from 'svelte/server';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Project, Role } from '#lib/api.js';
import ForYouWidget from '#lib/components/dashboard/ForYouWidget.svelte';
import QuestionAnswer from '#lib/components/overview/QuestionAnswer.svelte';
import ReviewActions from '#lib/components/overview/ReviewActions.svelte';
import ProjectSelectionPicker from '#lib/components/ProjectSelectionPicker.svelte';
import { decideLock } from '#lib/lockSentences.js';
import { refusal } from '#lib/refusal.js';
import { workspace } from '#lib/workspace.svelte.js';

const project = (role: Role, isOwner = false) => ({ id: 'p', name: 'Website', role, isOwner, ownerType: 'person', ownerName: 'Lino' }) as Project;
const need = (have: string, needed: string) => `Dafür brauchst du ${needed}. Du hast ${have}. Lino verwaltet das Projekt.`;
const RUNNER = 'Hier läuft danach ein Agent weiter. Darüber entscheidet in diesem Projekt nur Lino.';
const question = () => render(QuestionAnswer, { props: { id: 'q', prompt: 'Welche Farbe?', options: ['Rot'], projectID: 'p', onanswered: () => {} } }).body;
const review = () => render(ReviewActions, { props: { taskID: 't', projectID: 'p', ondecided: () => {} } }).body;
const disabled = (html: string, testid: string) =>
	(html.match(/<button[^>]*>/g) ?? []).some((tag) => tag.includes(`data-testid="${testid}"`) && /\sdisabled(="")?(?=[\s>])/.test(tag));

describe('who may answer and decide', () => {
	it('answering needs comment, deciding needs edit', () => {
		expect(decideLock(project('read'), { kind: 'question' })).toBe(need('Lesen', 'Kommentieren'));
		expect(decideLock(project('comment'), { kind: 'question' })).toBeNull();
		expect(decideLock(project('read'), { kind: 'review' })).toBe(need('Lesen', 'Bearbeiten'));
		expect(decideLock(project('comment'), { kind: 'review' })).toBe(need('Kommentieren', 'Bearbeiten'));
		expect(decideLock(project('edit'), { kind: 'review' })).toBeNull();
	});
	it('a named review belongs to that person and the management', () => {
		const named = { kind: 'review', reviewerID: 'a', reviewerName: 'Kim', meID: 'b' } as const;
		expect(decideLock(project('edit'), named)).toBe('Entscheiden kann nur Kim oder wer das Projekt verwaltet.');
		expect(decideLock(project('manage'), named)).toBeNull();
		expect(decideLock(project('edit'), { ...named, meID: 'a' })).toBeNull();
	});
	it('what continues an agent run is the owner’s alone', () => {
		for (const kind of ['question', 'review'] as const) {
			expect(decideLock(project('manage'), { kind, runner: true })).toBe(RUNNER);
			expect(decideLock(project('manage', true), { kind, runner: true })).toBeNull();
		}
	});
	it('says nothing about a project it does not know', () => {
		expect(decideLock(undefined, { kind: 'review' })).toBeNull();
	});
});

describe('the lock stands where the click would be', () => {
	beforeEach(() => {
		workspace.projects = [project('read')];
	});
	it('question: options disabled, no own-answer field, sentence below', () => {
		const html = question();
		expect(disabled(html, 'question-option')).toBe(true);
		expect(html).toContain(need('Lesen', 'Kommentieren'));
		expect(html).not.toContain('data-testid="question-answer"');
	});
	it('review: no decision offered, the sentence in its place', () => {
		const html = review();
		expect(html).not.toContain('data-testid="review-accept"');
		expect(html).toContain(need('Lesen', 'Bearbeiten'));
		expect(html).not.toContain('data-testid="review-note"');
	});
	it('with the right role both are usable and carry no lock', () => {
		workspace.projects = [project('edit')];
		expect(disabled(question(), 'question-option')).toBe(false);
		expect(question()).not.toContain('data-testid="question-lock"');
		expect(review()).not.toContain('data-testid="review-lock"');
	});
	it('the start page widget says the same', () => {
		const base = { projectID: 'p', projectName: 'Website', taskID: 't', taskTitle: 'Programm', title: 'Welche Farbe?', options: ['Rot'] };
		const items = [{ ...base, id: '1', kind: 'question', questionID: 'q' }, { ...base, id: '2', kind: 'review' }] as never;
		const html = render(ForYouWidget, { props: { items, onchanged: () => {}, onall: () => {} } }).body;
		expect(html).toContain('widget-question-lock');
		expect(html).toContain('widget-review-lock');
	});
	it('the project choice of a connection says why it lists only these', () => {
		const html = render(ProjectSelectionPicker, { props: { projects: [], groups: [], testid: 'pick', selection: { mode: 'all_except', projectIDs: [], groupIDs: [] } } as never }).body;
		expect(html).toContain('Hier stehen nur Projekte, die du selbst sehen darfst.');
	});
});

describe('a refused action keeps the server’s sentence', () => {
	it('takes it from a 403 only', () => {
		expect(refusal({ status: 403, sentence: 'Satz.' })).toBe('Satz.');
		expect(refusal({ status: 409, sentence: 'Satz.' })).toBeUndefined();
		expect(refusal({ status: 403 })).toBeUndefined();
		expect(refusal(null)).toBeUndefined();
	});
});

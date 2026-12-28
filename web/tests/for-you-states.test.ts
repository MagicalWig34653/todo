import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { de } from '../src/lib/i18n/de';

const view = readFileSync(new URL('../src/lib/components/ForYouView.svelte', import.meta.url), 'utf8');

describe('For you: states and wording (card 5ED46CE1)', () => {
	it('shows placeholders while loading and a retry after a failed first load', () => {
		expect(view).toContain('data-testid="for-you-loading"');
		expect(view).toContain('testid="for-you-failed"');
		expect(view).toContain('<LoadFailed');
	});

	it('reads as a sentence after the name of who did it', () => {
		for (const key of ['done', 'reviewAccepted', 'reviewChanges', 'answered'] as const) expect(de[`forYou.post.${key}`], key).toMatch(/^hat /);
	});
});

describe('For you: the decision stack replaces the lists (card 8D7100AF)', () => {
	const read = (file: string) => readFileSync(new URL(`../src/lib/components/${file}`, import.meta.url), 'utf8');

	it('shows the same stack in "Für dich" and in the overview of a project, there only for that project', () => {
		expect(view).toContain('<DecisionStack {extras}');
		expect(read('CommandCenter.svelte')).toContain('<ProjectDecisionStack {projectID}');
		expect(read('decisions/ProjectDecisionStack.svelte')).toContain('<DecisionStack {projectID}');
	});

	it('offers no second place to decide on a board card of the overview', () => {
		expect(read('overview/OverviewCard.svelte')).not.toMatch(/QuestionAnswer|ReviewDecision/);
	});

	it('lists no question, review or plan a second time', () => {
		expect(view).toContain("n.kind !== 'question' && n.kind !== 'review' && n.kind !== 'plan'");
		for (const block of ['<ReviewActions', '<QuestionAnswer', '<ReviewDecision']) expect(view).not.toContain(block);
		for (const block of ['<QuestionAnswer', '<ReviewList']) expect(read('CommandCenter.svelte')).not.toContain(block);
	});

	it('keeps "Später" and "Rückgängig" in the view and asks the server nothing for them', () => {
		const stack = read('decisions/DecisionStack.svelte');
		const postpone = stack.slice(stack.indexOf('function postpone'), stack.indexOf('function decide'));
		expect(postpone).not.toContain('api.');
		expect(stack).not.toMatch(/localStorage|sessionStorage/);
	});

	it('names a failed first load once', () => {
		expect(view).toContain('notice.clear()');
	});
});

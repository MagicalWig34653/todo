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

describe('For you: the decision stack or the list (cards 8D7100AF, 2D66CC0A)', () => {
	const read = (file: string) => readFileSync(new URL(`../src/lib/components/${file}`, import.meta.url), 'utf8');

	it('keeps the stack in "Für dich" only, with the switch on the page itself', () => {
		expect(view).toContain('<DecisionStack {extras}');
		expect(view).toContain('data-testid="for-you-stack-switch"');
		expect(view).toContain('theme.setDecisionStack(');
		expect(read('CommandCenter.svelte')).not.toMatch(/DecisionStack|cc\.section\.decide/);
	});

	it('shows the list with the same actions when the stack is off', () => {
		for (const block of ['<ReviewActions', '<QuestionAnswer', '<ReviewDecision', '<ConfirmationCard', '<DeletionBundleCard', '<AccessRequestCard', '<RoleAskCard', '<AssistantAskCard']) {
			expect(view, block).toContain(block);
		}
	});

	it('gives the overview of a project its lists of questions and reviews back', () => {
		for (const block of ['<QuestionAnswer', '<ReviewList']) expect(read('CommandCenter.svelte')).toContain(block);
	});

	it('says so with a retry when a list of the overview cannot be loaded, instead of placeholders that never end', () => {
		const overview = read('CommandCenter.svelte');
		expect(overview).toContain('testid="cc-list-failed"');
		expect(overview).toContain('onretry={() => openList(');
	});

	it('offers no second place to decide on a board card of the overview', () => {
		expect(read('overview/OverviewCard.svelte')).not.toMatch(/QuestionAnswer|ReviewDecision/);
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

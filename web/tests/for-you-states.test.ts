import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { de } from '../src/lib/i18n/de';

const view = readFileSync(new URL('../src/lib/components/ForYouView.svelte', import.meta.url), 'utf8');

describe('For you: states and wording (card 5ED46CE1)', () => {
	it('shows placeholders while loading and a retry after a failed first load', () => {
		expect(view).toContain('data-testid="for-you-loading"');
		expect(view).toContain('data-testid="for-you-failed"');
		expect(view).toContain("t('common.retry')");
	});

	it('reads as a sentence after the name of who did it', () => {
		for (const key of ['done', 'reviewAccepted', 'reviewChanges', 'answered'] as const) expect(de[`forYou.post.${key}`], key).toMatch(/^hat /);
	});
});

describe('For you: one way to decide a review (card 5ED46CE1)', () => {
	const read = (file: string) => readFileSync(new URL(`../src/lib/components/${file}`, import.meta.url), 'utf8');

	it('uses the same decision controls in the team list and in "only mine"', () => {
		expect(view).toContain('<ReviewActions');
		expect(read('overview/ReviewDecision.svelte')).toContain('<ReviewActions');
		expect(view).not.toContain('need-lock-hint');
	});

	it('stripes a review that has something to look at and says so', () => {
		expect(view).toContain('hatched={hasSomethingToSee(');
		expect(view).toContain("t('forYou.review.lookAt'");
	});

	it('names a failed first load once', () => {
		expect(view).toContain('notice.clear()');
	});
});

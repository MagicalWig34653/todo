import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { de } from '../src/lib/i18n/de.js';

const read = (path: string) => readFileSync(new URL(`../src/lib/components/${path}`, import.meta.url), 'utf8');

/* Card 6B3F41C9; the rendered version runs in e2e/security-alarm.spec.ts. */
describe('a question marked as security alarm', () => {
	it('has its own plain German word', () => {
		expect((de as Record<string, string>)['question.alarm']).toBe('Sicherheitsalarm');
	});
	it('stands red with that word in the question frame', () => {
		const answer = read('overview/QuestionAnswer.svelte');
		expect(answer).toContain("state={alarm ? 'late' : 'waiting'}");
		expect(answer).toContain("t('question.alarm')");
	});
	it('is passed on by every list that shows questions', () => {
		for (const file of ['ForYouView.svelte', 'CommandCenter.svelte', 'card/CardDetailBody.svelte', 'overview/OverviewCard.svelte'])
			expect(read(file), file).toMatch(/<QuestionAnswer[^>]*[\s{]alarm=\{/);
		expect(read('ForYouView.svelte')).toContain('item.alarm');
		expect(read('dashboard/ForYouWidget.svelte')).toContain('item.alarm');
		expect(read('ProjectBoard.svelte')).toMatch(/<CardQuestion[^>]*alarm=\{question\.alarm\}/);
	});
});

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (path: string) => readFileSync(new URL(`../src/lib/components/${path}`, import.meta.url), 'utf8');
const body = read('card/CardDetailBody.svelte');

/* Card 0E2FB95E; the measured version runs in e2e/card-question-first.spec.ts. */
describe('open question in the card detail', () => {
	it('stands before the tabs and the planning side column', () => {
		const questions = body.indexOf('data-testid="card-open-questions"');
		expect(questions).toBeGreaterThan(body.indexOf('data-testid="card-title-row"'));
		expect(questions).toBeLessThan(body.indexOf('data-testid="card-tabarea"'));
		expect(questions).toBeLessThan(body.indexOf('data-testid="card-side"'));
	});
	it('carries the yellow "waits for you" ring and no accent coloured handover link', () => {
		expect(body).toMatch(/<QuestionAnswer [^>]* signal \/>/);
		expect(read('overview/QuestionAnswer.svelte')).toMatch(/<Question [^>]*\{signal\}/);
		expect(read('ui/question/question.svelte')).toMatch(/<Card [^>]*\{signal\}/);
		expect(read('Responsibility.svelte')).toContain("kind !== 'question' && 'text-ui-accent-ink'");
	});
});

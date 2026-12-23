import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (path: string) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8');

/* Lino 22.12.2026: the talk key is always orange like the design template; the account's accent colours everything else. */
describe('talk key', () => {
	it('has its own fixed orange in the tokens', () => {
		const tokens = read('lib/theme/tokens.css');
		expect(tokens).toContain('--talk-top: #ff7d50;');
		expect(tokens).toContain('--talk-bottom: #f0410f;');
		expect(tokens).toContain('--talk-rim: #9c2604;');
	});

	it('does not follow the account accent', () => {
		const rules = [...read('routes/layout.css').matchAll(/([^{}]*\.talk-(?:cap|key)[^{}]*)\{([^}]*)\}/g)];
		expect(rules.length).toBeGreaterThan(0);
		for (const [, selector, body] of rules) expect(body, selector.trim()).not.toContain('--ui-accent');
		expect(read('lib/components/ui/talk-key/talk-key.svelte')).not.toMatch(/ui-accent/);
	});
});

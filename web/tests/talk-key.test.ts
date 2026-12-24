import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (path: string) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8');

/* Lino 22.12.2026: the talk key is always orange like the design template; the account's accent colours everything else. */
describe('talk key', () => {
	it('has its own fixed orange in the tokens', () => {
		const tokens = read('lib/theme/tokens.css');
		expect(tokens).toContain('--talk-top: #ff9152;');
		expect(tokens).toContain('--talk-bottom: #f25408;');
		expect(tokens).toContain('--talk-rim: #9a3603;');
		expect(tokens).toContain('--talk-top: color(display-p3 1.000 0.549 0.251);');
		expect(tokens).toContain('--talk-bottom: color(display-p3 0.917 0.326 0.005);');
	});

	it('does not follow the account accent', () => {
		const rules = [...read('routes/layout.css').matchAll(/([^{}]*\.talk-(?:cap|key)[^{}]*)\{([^}]*)\}/g)];
		expect(rules.length).toBeGreaterThan(0);
		for (const [, selector, body] of rules) expect(body, selector.trim()).not.toContain('--ui-accent');
		expect(read('lib/components/ui/talk-key/talk-key.svelte')).not.toMatch(/ui-accent/);
	});
});

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { contrast } from '../src/lib/theme/accent.js';

// Lino 23.12.2026 (card 92A55DE9): the accent is fixed orange, no glow; plus the colour findings of the acceptance run.
const read = (path: string) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8');
const tokens = read('lib/theme/tokens.css');
const block = (selector: string) => tokens.slice(tokens.indexOf(`\n${selector} {`), tokens.indexOf('\n}', tokens.indexOf(`\n${selector} {`)));
const hex = (selector: string, name: string) => block(selector).match(new RegExp(`--${name}: (#[0-9a-f]{6})`))![1];

describe('fixed accent', () => {
	it('offers no accent choice and no glow setting', () => {
		expect(read('lib/components/AppearanceSettings.svelte')).not.toMatch(/data-testid="accent-|glow|ACCENT_PRESETS/);
		for (const file of ['routes/layout.css', 'app.html', 'lib/components/ProjectItem.svelte', 'lib/components/ui/button/button.svelte'])
			expect(read(file), file).not.toMatch(/glow-accent|data-glow|dataset\.glow|--glow-|todo\.(accent|glow)/);
	});
});

describe('late stays readable', () => {
	it('writes it in the red made for black on the dot screen, and the marks stay visible', () => {
		const screen = read('routes/layout.css').match(/surface-screen \{[^}]*\}/)![0];
		expect(screen).toContain('--destructive: var(--bad-screen);');
		expect(screen).toContain('--alert: var(--alert-screen);');
		for (const surface of ['screen-top', 'screen-bottom']) {
			expect(contrast(hex(':root', 'bad-screen'), hex(':root', surface)), surface).toBeGreaterThanOrEqual(4.5);
			// Diamonds are marks, not writing: 3:1.
			expect(contrast(hex(':root', 'alert-screen'), hex(':root', surface)), surface).toBeGreaterThanOrEqual(3);
		}
	});
	it('reads on the dark module', () => {
		for (const surface of ['module-top', 'module-bottom', 'raised']) expect(contrast(hex('.dark', 'bad'), hex('.dark', surface)), surface).toBeGreaterThanOrEqual(4.5);
	});
});

describe('red writing on a key', () => {
	it('reads at 4.5:1 over the whole key face in both themes', () => {
		expect(read('lib/components/ui/button/button.svelte')).toContain('text-(--bad-key)');
		for (const theme of [':root', '.dark'])
			for (const surface of ['key-top', 'key-bottom']) expect(contrast(hex(theme, 'bad-key'), hex(theme, surface)), `${theme} ${surface}`).toBeGreaterThanOrEqual(4.5);
	});
});

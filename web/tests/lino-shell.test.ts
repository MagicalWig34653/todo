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
	it('uses its own red on the dark screen', () => {
		expect(read('routes/layout.css')).toMatch(/surface-screen \{[^}]*--alert: var\(--screen-alert\);/);
		for (const surface of ['screen-top', 'screen-bottom']) expect(contrast(hex(':root', 'screen-alert'), hex(':root', surface)), surface).toBeGreaterThanOrEqual(4.5);
	});
	it('reads on the dark module', () => {
		for (const surface of ['module-top', 'module-bottom', 'raised']) expect(contrast(hex('.dark', 'alert'), hex('.dark', surface)), surface).toBeGreaterThanOrEqual(4.5);
	});
});

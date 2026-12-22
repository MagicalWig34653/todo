import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ACCENT_PRESETS, accentTokens, contrast } from '../src/lib/theme/accent.js';

const css = readFileSync(new URL('../src/lib/theme/tokens.css', import.meta.url), 'utf8');

function tokens(selector: string): Record<string, string> {
	const block = new RegExp(`(?:^|\\n)${selector.replace('.', '\\.')} \\{([^}]*)\\}`).exec(css)?.[1] ?? '';
	return Object.fromEntries([...block.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})\s*;/gi)].map((m) => [m[1], m[2]]));
}

const SURFACES = ['canvas', 'panel', 'raised', 'sunken', 'hover'];
/* Everything that is used as text colour; all of them are used at 12 px, so 4.5:1 (WCAG 1.4.3). */
const INKS = ['text', 'text-2', 'text-3', 'ok', 'warn', 'bad'];

describe.each([
	['light', ':root', false],
	['dark', '.dark', true]
])('design tokens, %s', (_name, selector, dark) => {
	const t = tokens(selector);

	it('defines every surface and ink', () => {
		for (const name of [...SURFACES, ...INKS]) expect(t[name], name).toMatch(/^#/);
	});

	it.each(INKS)('%s reads on every surface', (ink) => {
		for (const surface of SURFACES) expect(contrast(t[ink], t[surface]), `${ink} on ${surface}`).toBeGreaterThanOrEqual(4.5);
	});

	it('accent text of every preset reads on every surface', () => {
		for (const preset of ACCENT_PRESETS) {
			const { ink } = accentTokens(preset.hex, dark);
			for (const surface of SURFACES) expect(contrast(ink, t[surface]), `${preset.id} on ${surface}`).toBeGreaterThanOrEqual(4.5);
		}
	});
});

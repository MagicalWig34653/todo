import { readdirSync, readFileSync } from 'node:fs';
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
	['grey', ':root', false],
	['cream', ':root.cream', false],
	['dark', '.dark', true]
])('design tokens, %s', (_name, selector, dark) => {
	// as in the browser: a light extra design only overrides what differs from the :root standard
	const t = selector === ':root.cream' ? { ...tokens(':root'), ...tokens(selector) } : tokens(selector);

	it('defines every surface and ink', () => {
		for (const name of [...SURFACES, ...INKS]) expect(t[name], name).toMatch(/^#/);
	});

	it.each(INKS)('%s reads on every surface', (ink) => {
		for (const surface of SURFACES) expect(contrast(t[ink], t[surface]), `${ink} on ${surface}`).toBeGreaterThanOrEqual(4.5);
	});

	/* Card 2BBC71DF: a hovered row must differ visibly from the surface under it (sidebar, page, menu). */
	it.each(['panel', 'raised', 'sunken'])('hover stands out from %s', (surface) => {
		expect(contrast(t.hover, t[surface])).toBeGreaterThanOrEqual(1.08);
	});

	/* The floating navigation (device rail and side panel) has its own surfaces. */
	it.each(['device-top', 'device-bottom', 'device-hover'])('text reads on %s', (surface) => {
		expect(t[surface]).toMatch(/^#/);
		for (const ink of ['text', 'text-2']) expect(contrast(t[ink], t[surface]), ink).toBeGreaterThanOrEqual(4.5);
	});
	/* Accent text stands on the body itself (never on a hovered row). */
	it.each(['device-top', 'device-bottom'])('accent text of every preset reads on %s', (surface) => {
		for (const preset of ACCENT_PRESETS) expect(contrast(accentTokens(preset.hex, dark).ink, t[surface]), preset.id).toBeGreaterThanOrEqual(4.5);
	});
	it('accent text of every preset reads on the raised keys, also hovered', () => {
		for (const preset of ACCENT_PRESETS) for (const surface of ['device-key', 'device-key-hover']) expect(contrast(accentTokens(preset.hex, dark).ink, t[surface]), `${preset.id} on ${surface}`).toBeGreaterThanOrEqual(4.5);
	});
	it('hovering a raised key is visible', () => {
		expect(contrast(t['device-key-hover'], t['device-key'])).toBeGreaterThanOrEqual(1.08);
	});
	it('the current entry stands out in dark', () => {
		if (!dark) return;
		expect(contrast(t['device-current'], t['device-bottom'])).toBeGreaterThanOrEqual(1.4);
		expect(contrast(t['text'], t['device-current'])).toBeGreaterThanOrEqual(4.5);
	});
	it('text reads in the recessed well', () => {
		for (const ink of ['text', 'text-2']) for (const surface of ['device-well', 'device-well-hover']) expect(contrast(t[ink], t[surface]), `${ink} on ${surface}`).toBeGreaterThanOrEqual(4.5);
	});
	it('hovering in the navigation is visible', () => {
		for (const surface of ['device-top', 'device-bottom']) expect(contrast(t['device-hover'], t[surface]), surface).toBeGreaterThanOrEqual(1.08);
		expect(contrast(t['device-well-hover'], t['device-well'])).toBeGreaterThanOrEqual(1.08);
	});

	/* Design template v2: in light a hovered row is darker than the body, clearly apart from the raised current row. */
	it('a hovered row is clearly darker in light', () => {
		if (dark) return;
		for (const surface of ['device-top', 'device-bottom', 'device-key']) expect(contrast(t['device-hover'], t[surface] ?? tokens(':root')[surface]), surface).toBeGreaterThanOrEqual(1.25);
		expect(contrast(t['device-well-hover'], t['device-well'])).toBeGreaterThanOrEqual(1.25);
	});

	it('accent text of every preset reads on every surface', () => {
		for (const preset of ACCENT_PRESETS) {
			const { ink } = accentTokens(preset.hex, dark);
			for (const surface of SURFACES) expect(contrast(ink, t[surface]), `${preset.id} on ${surface}`).toBeGreaterThanOrEqual(4.5);
		}
	});
});

/* `muted` is the sunken surface (also the sidebar), so it cannot mark hover; hovering uses `accent` (the hover token). */
it('no component marks hover with the sunken surface', () => {
	const root = new URL('../src/', import.meta.url);
	const offenders = (readdirSync(root, { recursive: true }) as string[])
		.filter((file) => file.endsWith('.svelte'))
		.filter((file) => /(hover|aria-expanded):bg-(muted|sunken)/.test(readFileSync(new URL(file, root), 'utf8')));
	expect(offenders).toEqual([]);
});

/* Light grey is the standard light design (Lino 22.12.2026); the warm cream values stay as an extra choice. */
it('light means grey, cream is the extra design', () => {
	expect(tokens(':root').canvas).toBe('#cfd1d5');
	expect(tokens(':root.cream').canvas).toBe('#d6d6d2');
});

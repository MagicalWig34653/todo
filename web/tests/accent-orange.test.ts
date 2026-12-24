import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DEFAULT_ACCENT, contrast } from '../src/lib/theme/accent';

const css = readFileSync(new URL('../src/lib/theme/tokens.css', import.meta.url), 'utf8');
const layout = readFileSync(new URL('../src/routes/layout.css', import.meta.url), 'utf8');
/* Everything from the wide gamut query on. */
const p3 = css.slice(css.indexOf('@media (color-gamut: p3)'));

/* Lino 22.12.2026 20:58 and 23.12.2026: orange is the accent for everyone; status follows traffic lights. */
describe('orange accent', () => {
	it('is fixed in the style sheet, with Display P3 on wide screens', () => {
		expect(DEFAULT_ACCENT).toBe('#ff6a1a');
		expect(layout).toContain('--ui-accent: var(--accent-default);');
		expect(css).toContain('--accent-default: #ff6a1a;');
		expect(p3).toContain('--accent-default: color(display-p3 0.979 0.401 0.006);');
	});
	it('carries dark writing and is no small text on light', () => {
		expect(layout).toContain('--ui-accent-foreground: #000000;');
		expect(layout).toContain('--ui-accent-ink: #15161a;');
		expect(layout).toContain('--ui-accent-ink: #ff7931;');
		expect(contrast('#ff7931', '#323337')).toBeGreaterThanOrEqual(4.5);
	});
	it('keeps "late" apart from the accent: a darker red', () => {
		expect(css).toContain('--alert: #a30f22;');
		expect(css).toContain('--alert: #d4213a;');
	});
	it('has the toddler status colours in sRGB, red text without a wide gamut variant', () => {
		for (const value of ['--bad: #8c0f20;', '--bad: #ff7a80;', '--ok-fill: #17834a;', '--ok-fill: #33b06c;', '--ok: #33b06c;', '--signal: #ffc81f;']) expect(css).toContain(value);
		expect(p3).not.toContain('--bad');
		for (const value of ['0.622 0.003 0.112', '0.819 0.008 0.193', '0.195 0.516 0.290', '0.303 0.693 0.423', '0.994 0.783 0.008']) expect(p3).toContain(`color(display-p3 ${value})`);
	});
});

/* Small accent text must read on every dark surface, not only the body ink (review finding B3, f-7e01a5b0). */
it('accent text reads on every dark surface', () => {
	const tokens = readFileSync(new URL('../src/lib/theme/tokens.css', import.meta.url), 'utf8').split('\n.dark {')[1].split('\n}')[0];
	for (const surface of ['canvas', 'panel', 'raised', 'sunken', 'hover']) {
		const hex = tokens.match(new RegExp(`--${surface}: (#[0-9a-f]{6})`))![1];
		expect(contrast('#ff7931', hex), surface).toBeGreaterThanOrEqual(4.5);
	}
});

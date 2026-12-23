import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DEFAULT_ACCENT, accentCss, accentTokens, contrast, presetHex } from '../src/lib/theme/accent';

const css = readFileSync(new URL('../src/lib/theme/tokens.css', import.meta.url), 'utf8');
/* Everything from the wide gamut query on. */
const p3 = css.slice(css.indexOf('@media (color-gamut: p3)'));

/* Lino 22.12.2026 20:58: orange is the accent for everyone until they pick another one; status follows traffic lights. */
describe('orange accent', () => {
	it('is the default', () => {
		expect(DEFAULT_ACCENT).toBe('#ff6a1a');
		expect(presetHex('orange')).toBe('#ff6a1a');
	});
	it('paints the default orange through the token, so wide screens get Display P3', () => {
		expect(accentCss(DEFAULT_ACCENT)).toBe('var(--accent-default)');
		expect(css).toContain('--accent-default: #ff6a1a;');
		expect(p3).toContain('--accent-default: color(display-p3 0.979 0.401 0.006);');
	});
	it('leaves a colour the person picked alone', () => {
		expect(accentCss('#aa0000')).toBe('#aa0000');
		expect(accentCss(presetHex('teal'))).toBe('#0d9488');
	});
	it('carries dark writing and is no small text on light', () => {
		expect(accentTokens(DEFAULT_ACCENT, false).foreground).toBe('#000000');
		expect(accentTokens(DEFAULT_ACCENT, false).ink).toBe('#15161a');
		expect(contrast(accentTokens(DEFAULT_ACCENT, true).ink, '#323337')).toBeGreaterThanOrEqual(4.5);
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

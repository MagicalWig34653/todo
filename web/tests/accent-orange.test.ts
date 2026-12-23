import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DEFAULT_ACCENT, accentTokens, contrast, presetHex } from '../src/lib/theme/accent';

const css = readFileSync(new URL('../src/lib/theme/tokens.css', import.meta.url), 'utf8');

/* Lino 22.12.2026 20:58: orange is the accent for everyone until they pick another one; status follows traffic lights. */
describe('orange accent', () => {
	it('is the default', () => {
		expect(DEFAULT_ACCENT).toBe('#ff4f1f');
		expect(presetHex('orange')).toBe('#ff4f1f');
	});
	it('carries dark writing and is no small text on light', () => {
		expect(accentTokens(DEFAULT_ACCENT, false).foreground).toBe('#000000');
		expect(accentTokens(DEFAULT_ACCENT, false).ink).toBe('#15161a');
		expect(contrast(accentTokens(DEFAULT_ACCENT, true).ink, '#323337')).toBeGreaterThanOrEqual(4.5);
	});
	it('keeps "late" apart from the accent: a cooler, darker red', () => {
		expect(css).toContain('--alert: #b4123c;');
		expect(css).not.toMatch(/--alert: #ff4f1f;/);
	});
});

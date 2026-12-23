import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DEFAULT_ACCENT, contrast } from '../src/lib/theme/accent';

const css = readFileSync(new URL('../src/lib/theme/tokens.css', import.meta.url), 'utf8');
const layout = readFileSync(new URL('../src/routes/layout.css', import.meta.url), 'utf8');

/* Lino 22.12.2026 20:58 and 23.12.2026: orange is the accent for everyone; status follows traffic lights. */
describe('orange accent', () => {
	it('is fixed in the style sheet', () => {
		expect(DEFAULT_ACCENT).toBe('#ff4f1f');
		expect(layout).toContain('--ui-accent: #ff4f1f;');
	});
	it('carries dark writing and is no small text on light', () => {
		expect(layout).toContain('--ui-accent-foreground: #000000;');
		expect(layout).toContain('--ui-accent-ink: #15161a;');
		expect(layout).toContain('--ui-accent-ink: #ff724c;');
		expect(contrast('#ff724c', '#323337')).toBeGreaterThanOrEqual(4.5);
	});
	it('keeps "late" apart from the accent: a cooler, darker red', () => {
		expect(css).toContain('--alert: #b4123c;');
		expect(css).not.toMatch(/--alert: #ff4f1f;/);
	});
});

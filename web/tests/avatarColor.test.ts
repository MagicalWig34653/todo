import { describe, expect, it } from 'vitest';
import { avatarColor } from '../src/lib/access.js';

/** WCAG relative luminance of an `hsl(h s% l%)` colour. */
function luminance(css: string): number {
	const [h, s, l] = css.match(/[\d.]+/g)!.map(Number) as [number, number, number];
	const a = (s / 100) * Math.min(l / 100, 1 - l / 100);
	const channel = (n: number) => {
		const k = (n + h / 30) % 12;
		const v = l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
		return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
	};
	return 0.2126 * channel(0) + 0.7152 * channel(8) + 0.0722 * channel(4);
}

describe('avatar colour', () => {
	it('keeps the white initials readable for every name (WCAG 1.4.3, 4.5 : 1)', () => {
		// One character per hue: the hue of a single character is its code modulo 360.
		const contrasts = Array.from({ length: 360 }, (_, hue) => 1.05 / (luminance(avatarColor(String.fromCharCode(360 + hue))) + 0.05));
		expect(Math.min(...contrasts)).toBeGreaterThanOrEqual(4.5);
	});
});

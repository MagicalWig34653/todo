/** The accent is the same orange for everyone (Lino 23.12.2026); its shades live in routes/layout.css. */
export const DEFAULT_ACCENT = '#ff4f1f';

/** WCAG contrast of two `#rrggbb` colours, used by the token tests. */
export function contrast(a: string, b: string): number {
	const luminance = (hex: string) => {
		const [r, g, b] = [1, 3, 5].map((i) => {
			const x = parseInt(hex.slice(i, i + 2), 16) / 255;
			return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
		});
		return 0.2126 * r + 0.7152 * g + 0.0722 * b;
	};
	const [x, y] = [luminance(a), luminance(b)];
	return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

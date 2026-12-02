import type { Locator } from '@playwright/test';

/** Contrast of the rendered text against the composited backgrounds of an element. */
export function textContrast(locator: Locator): Promise<number> {
	return locator.evaluate((element) => {
		const canvas = document.createElement('canvas');
		canvas.width = canvas.height = 1;
		const ctx = canvas.getContext('2d')!;
		function fill(color: string) {
			ctx.fillStyle = color;
			ctx.fillRect(0, 0, 1, 1);
		}
		function luminance() {
			const [r, g, b] = Array.from(ctx.getImageData(0, 0, 1, 1).data).slice(0, 3).map((value) => {
				const s = value / 255;
				return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
			});
			return 0.2126 * r + 0.7152 * g + 0.0722 * b;
		}
		const backgrounds: string[] = [];
		for (let node: Element | null = element; node; node = node.parentElement) {
			backgrounds.unshift(getComputedStyle(node).backgroundColor);
		}
		fill(matchMedia('(prefers-color-scheme: dark)').matches ? '#000' : '#fff');
		backgrounds.forEach(fill);
		const background = luminance();
		fill(getComputedStyle(element).color);
		const foreground = luminance();
		return (Math.max(background, foreground) + 0.05) / (Math.min(background, foreground) + 0.05);
	});
}

import type { Locator } from '@playwright/test';
import { expect } from './systemprotokolle';

/** The logo draws its own rounded tile: the page must not cut anything off it (radius, clip path). */
export async function expectWholeLogo(logo: Locator) {
	await logo.evaluate((img: HTMLImageElement) => img.decode());
	const shown = await logo.screenshot();
	await logo.evaluate((img: HTMLElement) => {
		img.style.borderRadius = '0';
		img.style.clipPath = 'none';
	});
	const whole = await logo.screenshot();
	await logo.evaluate((img: HTMLElement) => img.removeAttribute('style'));
	expect(shown.equals(whole), 'the page clips the logo').toBe(true);
}

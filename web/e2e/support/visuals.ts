import type { Page } from '@playwright/test';

/** Wait for the new layout to paint and finite transitions to settle before measuring or taking a screenshot. */
export async function waitForStableVisuals(page: Page) {
	await page.evaluate(async () => {
		await document.fonts.ready;
		await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
	});
	await page.waitForFunction(() => document.getAnimations().every((animation) =>
		animation.effect?.getComputedTiming().endTime === Infinity ||
		(animation.playState !== 'running' && !animation.pending)
	));
}

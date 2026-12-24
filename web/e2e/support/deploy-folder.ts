import type { Locator } from '@playwright/test';
import { expect } from './systemprotokolle';

/** Folders of the deploy comparison start closed unless they ask for a decision; opening an open one would close it. */
export async function openFolder(view: Locator, path: string) {
	const toggle = view.locator(`[data-testid="deploy-sync-folder"][data-path="${path}"] [data-testid="deploy-folder-toggle"]`);
	if ((await toggle.getAttribute('aria-expanded', { timeout: 60_000 })) === 'false') await toggle.click();
}

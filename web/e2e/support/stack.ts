import { expect, type Locator, type Page } from './systemprotokolle';

// The decision stack (card 8D7100AF) shows one entry at a time, newest on top. These helpers leaf through it with
// "Später", which only reorders the running view and tells the server nothing.

/** A tapped decision waits 8 s before it reaches the server; assertions on the server need more than the default 5 s. */
export const SENT = { timeout: 15_000 };

/** The toast that is on screen now; one on its way out stays in the page for a moment (`inert`). */
export const stackToast = (page: Page) => page.locator('[data-testid="stack-toast"]:not([inert])');

type Match = NonNullable<Parameters<Locator['filter']>[0]>;

const top = (page: Page) => page.getByTestId('decision-stack').locator('[data-testid="decision-card"], [data-testid="stack-extra"]').first();
const identity = (page: Page) => top(page).evaluate((e) => e.getAttribute('data-id') ?? e.textContent);

/** Puts the entry on top behind all others. With a single entry there is nothing to leaf to. */
async function postpone(page: Page, count: number) {
	if (count < 2) return;
	const before = await identity(page);
	await top(page).getByTestId('decision-later').click();
	await expect.poll(() => identity(page), { timeout: 2000 }).not.toBe(before);
}

async function size(page: Page): Promise<number> {
	await expect(top(page)).toBeVisible({ timeout: 2000 });
	return parseInt(await page.getByTestId('stack-count').innerText(), 10);
}

/** Leafs until the wanted card is on top. The returned locator is empty again as soon as the card is gone. */
export async function bringUp(page: Page, match: Match): Promise<Locator> {
	const wanted = page.getByTestId('decision-card').filter(match);
	await expect(async () => {
		const count = await size(page);
		for (let i = 0; i < count && (await wanted.count()) === 0; i++) await postpone(page, count);
		expect(await wanted.count(), `no entry in the stack matches ${String(match.hasText ?? '')}`).toBe(1);
	}).toPass({ timeout: 30_000 });
	return wanted;
}

/** The text of every entry, each once: what "nothing of this kind waits" is checked against. */
export async function stackTexts(page: Page): Promise<string[]> {
	await expect(page.getByTestId('decision-stack').or(page.getByTestId('for-you').getByText('Alles ruhig')).or(page.getByTestId('post-card')).first()).toBeVisible();
	await expect(page.getByTestId('stack-loading')).toHaveCount(0);
	// The page may still show its cached list for a moment; an entry that leaves while being read means: read again.
	let texts: string[] = [];
	await expect(async () => {
		texts = [];
		if ((await top(page).count()) === 0) return;
		const count = await size(page);
		for (let i = 0; i < count; i++) {
			texts.push((await top(page).innerText({ timeout: 2000 })).replace(/\s+/g, ' '));
			await postpone(page, count);
		}
	}).toPass({ timeout: 30_000 });
	return texts;
}

/** Leafs until the request with controls of its own (deletion, connection, access) is on top. */
export async function bringUpExtra(page: Page, testid: string, match: Match = {}): Promise<Locator> {
	const wanted = page.getByTestId('stack-extra').getByTestId(testid).filter(match);
	await expect(async () => {
		const count = await size(page);
		for (let i = 0; i < count && (await wanted.count()) === 0; i++) await postpone(page, count);
		expect(await wanted.count(), `no request "${testid}" in the stack`).toBe(1);
	}).toPass({ timeout: 30_000 });
	return wanted;
}

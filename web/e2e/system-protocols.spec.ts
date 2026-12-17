import { expect, test } from './support/systemprotokolle';
import type { Page } from '@playwright/test';

// Probe for the fixture (card 999CD341), needs no backend. Invalid targets, and the page cancels the click itself in the
// bubbling phase, so nothing can reach the operating system even with a broken fixture; it records whether the fixture had
// cancelled the click before.
const LINKS = ['mailto:probe@example.invalid', 'tel:+000', 'sms:+000'];
const HTML = `${LINKS.map((href) => `<a href="${href}">${href}</a><br>`).join('')}<script>
	window.held = [];
	document.addEventListener('click', (e) => { held.push(e.defaultPrevented); e.preventDefault(); });
</script>`;

/** Clicks every link; returns per click whether the fixture had already cancelled it. */
async function clickAll(page: Page): Promise<boolean[]> {
	await page.route('http://probe.invalid/', (route) => route.fulfill({ contentType: 'text/html', body: HTML }));
	await page.goto('http://probe.invalid/');
	for (const href of LINKS) await page.getByRole('link', { name: href }).click();
	return page.evaluate(() => (window as unknown as { held: boolean[] }).held);
}

// Most specs share a page from an own context, opened in beforeAll, not the `page` of the test.
let own: Page;
test.beforeAll(async ({ browser }) => {
	own = await browser.newPage();
});
test.afterAll(async () => {
	await own?.close();
});

test('mailto:, tel: and sms: links in the test page are caught', async ({ page, systemprotokolle }) => {
	expect(await clickAll(page)).toEqual([true, true, true]);
	await expect.poll(() => systemprotokolle).toEqual(LINKS);
	systemprotokolle.length = 0;
});

test('mailto:, tel: and sms: links in an own browser context are caught', async ({ systemprotokolle }) => {
	expect(await clickAll(own)).toEqual([true, true, true]);
	await expect.poll(() => systemprotokolle).toEqual(LINKS);
	systemprotokolle.length = 0;
});

test('a caught address that the test does not take out of the list fails the test', async ({ page, systemprotokolle }) => {
	test.fail();
	await clickAll(page);
	await expect.poll(() => systemprotokolle.length).toBe(LINKS.length);
});

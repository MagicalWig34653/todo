import { expect, expectNothingOpen, test } from './support/systemprotokolle';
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

test('window.open, a form and location are caught too', async ({ page, browserName, headless, systemprotokolle }) => {
	// No safety net of the page possible here, so only headless (no handler for other programs) and with the Navigation API.
	test.skip(!headless || browserName !== 'chromium', 'headless Chromium only');
	await clickAll(page);
	systemprotokolle.length = 0;
	await page.evaluate(() => {
		window.open('mailto:open@example.invalid');
		const form = document.body.appendChild(document.createElement('form'));
		form.action = 'mailto:form@example.invalid';
		form.requestSubmit();
		location.assign('mailto:assign@example.invalid');
		location.href = 'tel:+001';
	});
	await expect.poll(() => [...systemprotokolle].sort()).toEqual(
		['mailto:assign@example.invalid', 'mailto:form@example.invalid', 'mailto:open@example.invalid', 'tel:+001']);
	systemprotokolle.length = 0;
});

test('a caught address that no test takes out of the list fails it', async ({ page, systemprotokolle }) => {
	await clickAll(page);
	await expect.poll(() => systemprotokolle.length).toBe(LINKS.length);
	// The check the fixture runs after every test.
	expect(() => expectNothingOpen()).toThrow(/E2E-SYSTEMPROTOKOLLE/);
});

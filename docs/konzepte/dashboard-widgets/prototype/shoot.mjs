// Renders the concept pictures and checks the interactions of the prototype.
// Run from the repository root: PW=<path to web/node_modules> node docs/konzepte/dashboard-widgets/prototype/shoot.mjs
import assert from 'assert';
import path from 'path';
import { fileURLToPath } from 'url';

const dir = path.dirname(fileURLToPath(import.meta.url));
const modules = process.env.PW || path.resolve(dir, '../../../../web/node_modules');
const { chromium } = await import(path.join(modules, '@playwright/test/index.mjs'));
const out = path.join(dir, '..');
const url = (query) => `file://${dir}/index.html?${query}`;
const browser = await chromium.launch();

async function open(query, phone) {
	const context = await browser.newContext(phone
		? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
		: { viewport: { width: 1440, height: 900 } });
	const page = await context.newPage();
	await page.goto(url(`${query}&device=${phone ? 'phone' : 'desktop'}`));
	await page.evaluate(() => document.fonts.ready);
	return page;
}

async function shot(name, query, phone) {
	const page = await open(`${query}&full=1`, phone);
	assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `${name}: horizontal scroll`);
	await page.screenshot({ path: `${out}/${name}.png`, fullPage: true });
	await page.context().close();
}

for (const theme of ['light', 'dark']) {
	await shot(`desktop-${theme}`, `theme=${theme}`, false);
	await shot(`phone-${theme}`, `theme=${theme}`, true);
}
await shot('customize-desktop-dark', 'theme=dark&edit=1&hide=activity', false);
await shot('customize-phone-light', 'theme=light&edit=1&hide=activity', true);
await shot('empty-desktop-light', 'theme=light&empty=1', false);
await shot('states-desktop-light', 'theme=light&states=1', false);

// Hide, resize, move; the layout survives a reload; reset restores all widgets.
const page = await open('theme=dark', false);
const ids = () => page.$$eval('.grid > .w', (els) => els.map((e) => e.dataset.id));
assert.equal((await ids()).length, 7);
await page.getByRole('button', { name: 'Anpassen' }).click();
await page.locator('[data-id=activity] button[aria-label=Ausblenden]').click();
await page.locator('[data-id=projects] button[data-size=large]').click();
await page.locator('[data-id=flow] button[aria-label="Nach oben"]').click();
await page.getByRole('button', { name: 'Fertig' }).click();
await page.reload();
const after = await ids();
assert.ok(!after.includes('activity'), 'hidden widget stays hidden');
assert.ok(after.indexOf('flow') < after.indexOf('utilization'), 'moved widget keeps its place');
assert.equal(await page.locator('[data-id=projects].s-large').count(), 1, 'size is kept');
await page.getByRole('button', { name: 'Anpassen' }).click();
await page.getByRole('button', { name: 'Zurücksetzen' }).click();
assert.equal((await ids()).length, 7);
await browser.close();
console.log('ok');

// MOCKUP ONLY (card 2A74BB01): takes the concept pictures of mockup.svelte in a fresh local backend with invented data.
// render.sh copies this to web/e2e/ for one run. MOCK_NAMES: JSON {groups, long}; SHOTS_DIR: output folder.
import { readFileSync, mkdirSync } from 'node:fs';
import { test, expect, type Page } from './support/systemprotokolle';
import { signedInPage } from './support/session';

type Groups = Record<'first' | 'important' | 'background' | 'paused', string[]>;
const names: { groups: Groups; long: Groups } = JSON.parse(readFileSync(process.env.MOCK_NAMES!, 'utf8'));
const out = process.env.SHOTS_DIR!;
const DEVICES = { phone: { width: 390, height: 844 }, tablet: { width: 820, height: 1180 }, desktop: { width: 1440, height: 900 } };

test.use({ deviceScaleFactor: 2, locale: 'de-DE' });

test('concept pictures', async ({ browser }) => {
	test.setTimeout(600_000);
	mkdirSync(out, { recursive: true });
	const page = await signedInPage(browser, 'Alex');
	const origin = test.info().project.use.baseURL!;
	// The side panel shows the same order as the list (concept, question 1), so the projects are put in that order.
	const ids = new Map<string, string>();
	async function arrange(groups: Groups) {
		for (const [index, name] of Object.values(groups).flat().entries()) {
			if (!ids.has(name)) {
				const r = await page.request.post('/v1/projects', { headers: { Origin: origin }, data: { name } });
				expect(r.ok(), `${name}: ${r.status()}`).toBeTruthy();
				ids.set(name, (await r.json()).id);
			}
			const p = await page.request.put(`/v1/projects/${ids.get(name)}/position`, { headers: { Origin: origin }, data: { index } });
			expect(p.ok(), `position ${name}: ${p.status()} ${await p.text()}`).toBeTruthy();
		}
	}
	const g = names.groups;
	const noPaused: Groups = { ...g, paused: [] };
	const moved = g.important[1];
	// state, groups, extra data, devices, schemes
	const short = (state: string, extra: object = {}, groups = g) => ({ state, groups, ...extra });
	const pictures: [string, object, (keyof typeof DEVICES)[]][] = [
		['list', short('list'), ['phone', 'tablet', 'desktop']],
		['drag', short('drag', { lift: moved, target: g.first[1] }), ['phone', 'tablet', 'desktop']],
		['moved-group', short('moved-group', { moved: g.first.at(-1) }), ['phone', 'desktop']],
		['empty-section', short('list', {}, noPaused), ['phone', 'tablet']],
		['long', short('list', {}, names.long), ['phone', 'tablet', 'desktop']],
		['long-drag', short('drag', { lift: names.long.background.at(-1), target: names.long.background.at(-4) }, names.long), ['phone']],
		['flat', short('flat'), ['desktop']],
		...['loading', 'empty', 'error', 'offline', 'conflict'].map((s) => [s, short(s), ['phone']] as [string, object, ['phone']])
	];
	for (const long of [false, true]) for (const scheme of ['light', 'dark'] as const) {
		await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
		for (const [name, data, devices] of pictures.filter(([n]) => n.startsWith('long') === long)) {
			await arrange(long ? names.long : g);
			for (const device of devices) {
				await page.setViewportSize(DEVICES[device]);
				await show(page, data);
				const file = `${out}/${name}-${device}-${scheme}.png`;
				if (name === 'long-drag') {
					await page.getByText(names.long.background.at(-4)!, { exact: true }).last().evaluate((el) => el.scrollIntoView({ block: 'end' }));
					await page.mouse.wheel(0, 90);
					await page.waitForTimeout(300);
					await page.screenshot({ path: file, animations: 'disabled' });
				} else {
					// The page itself scrolls inside the shell: grow the window until the whole list is in it.
					const extra = await page.getByTestId('projects-view').evaluate((el) => {
						let n: HTMLElement | null = el as HTMLElement;
						let hidden = 0;
						while (n) { hidden = Math.max(hidden, n.scrollHeight - n.clientHeight); n = n.parentElement; }
						return hidden;
					});
					if (extra > 0) await page.setViewportSize({ width: DEVICES[device].width, height: DEVICES[device].height + extra });
					await page.waitForTimeout(250);
					await page.screenshot({ path: file, animations: 'disabled' });
				}
				const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
				expect(wide, `${file} is wider than the screen`).toBeLessThanOrEqual(0);
			}
		}
	}
});

async function show(page: Page, data: object) {
	await page.evaluate((d) => localStorage.setItem('mock', JSON.stringify(d)), data);
	await page.goto('/projects');
	await expect(page.getByTestId('projects-view')).toBeVisible({ timeout: 20_000 });
	await page.evaluate(() => document.fonts.ready);
	await page.waitForTimeout(500);
}

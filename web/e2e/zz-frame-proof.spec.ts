import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from './support/systemprotokolle';
import { signedInPage } from './support/session.js';

// Temporary proof for card 2B6D4637 (not committed): every page sits on the raised body.
const SHOTS = process.env.E2E_PICTURES!;
test.describe.configure({ mode: 'serial' });
test.setTimeout(600_000);
let page: Page;
let projectID = '';
let emptyID = '';

async function post<T = { id: string; version: number }>(path: string, data: unknown): Promise<T> {
	const r = await page.request.post(path, { headers: { 'Content-Type': 'application/json' }, data });
	expect(r.status(), `${path}: ${await r.text()}`).toBeLessThan(300);
	return (await r.json()) as T;
}

test('seed', async ({ browser }) => {
	mkdirSync(SHOTS, { recursive: true });
	page = await signedInPage(browser, 'Jonas Berger');
	projectID = (await post('/v1/projects', { name: 'Hofladen-Webshop' })).id;
	emptyID = (await post('/v1/projects', { name: 'Herbstmarkt' })).id;
	const column = async (name: string, isDone = false) => (await post(`/v1/projects/${projectID}/columns`, { name, isDone })).id;
	const open = await column('Offen'), doing = await column('In Arbeit'), done = await column('Erledigt', true);
	const today = new Date().toISOString().slice(0, 10);
	for (const [col, title, status] of [[open, 'Testbestellungen'], [open, 'Bezahlseite'], [open, 'Freischaltung'], [doing, 'Warenkorb bauen', 'in_progress'], [doing, 'Produktbilder', 'in_progress'], [done, 'Sortiment erfassen', 'done'], [done, 'Farben festlegen', 'done']]) {
		const task = await post('/v1/tasks', { projectID, title, columnID: col });
		await page.request.put(`/v1/planning/tasks/${task.id}`, { data: { priority: 0, reminders: [], dueAt: `${today}T12:00:00Z`, plannedAt: null } });
		if (status) await page.request.patch(`/v1/tasks/${task.id}`, { data: { version: task.version, status } });
		if (title === 'Warenkorb bauen') await post(`/v1/tasks/${task.id}/questions`, { prompt: 'Seitenfenster oder eigene Seite?', options: ['Seitenfenster', 'Eigene Seite'], blocking: true });
	}
});

test('every page at phone, tablet and desktop, light and dark', async () => {
	const pages: [string, string][] = [
		['overview', '/'], ['for-you', '/for-you'], ['tasks', '/tasks'], ['upcoming', '/tasks/upcoming'], ['up-next', '/tasks/up-next'], ['inbox', '/tasks/inbox'],
		['calendar', '/tasks/calendar'], ['projects', '/projects'], ['search', '/search'], ['now', '/now'], ['activity', '/activity'], ['costs', '/costs'],
		['pipeline', '/pipeline'], ['brain', '/brain'], ['settings', '/settings'],
		['board', `/project/${projectID}/board`], ['list', `/project/${projectID}/list`], ['chat', `/project/${projectID}/chat`], ['project-overview', `/project/${projectID}/overview`],
		['graph', `/project/${projectID}/graph`], ['deploy', `/project/${projectID}/deploy`], ['empty-board', `/project/${emptyID}/board`], ['not-found', '/does-not-exist']
	];
	const measured: Record<string, unknown>[] = [];
	const sizes = [['phone', 390, 844], ['tablet', 820, 1180], ['desktop', 1440, 950]] as const;
	for (const scheme of ['light', 'dark'] as const) {
		await page.emulateMedia({ colorScheme: scheme });
		for (const [device, width, height] of sizes) {
			await page.setViewportSize({ width, height });
			for (const [name, path] of pages) {
				await page.goto(path);
				await expect(page.getByTestId('page-body')).toBeVisible({ timeout: 30_000 });
				await page.waitForLoadState('networkidle', { timeout: 8_000 }).catch(() => {});
				await page.waitForTimeout(600);
				const m = await page.getByTestId('page-body').evaluate((el) => {
					const s = getComputedStyle(el), r = el.getBoundingClientRect();
					return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), radius: s.borderRadius, shadow: s.boxShadow !== 'none', image: s.backgroundImage !== 'none', bodyImage: getComputedStyle(document.body).backgroundImage !== 'none', overflowX: document.documentElement.scrollWidth - innerWidth };
				});
				measured.push({ name, device, scheme, ...m });
				if (device === 'phone') expect.soft([m.shadow, m.bodyImage], `${name} ${device} ${scheme}`).toEqual([false, true]);
				else expect.soft([m.shadow, m.image, m.radius], `${name} ${device} ${scheme}`).toEqual([true, true, '26px']);
				expect.soft(m.overflowX, `${name} ${device} ${scheme} sideways`).toBeLessThanOrEqual(0);
				await page.screenshot({ path: join(SHOTS, `${name}-${device}-${scheme}.png`), animations: 'disabled' });
			}
		}
	}
	// Loading and error keep the same frame.
	await page.emulateMedia({ colorScheme: 'light' });
	await page.setViewportSize({ width: 1440, height: 950 });
	await page.evaluate(() => new Promise((done) => (indexedDB.deleteDatabase('todolino-views').onsuccess = done, setTimeout(done, 2000))));
	for (const [name, handler] of [['loading', () => {}], ['error', (route: import('@playwright/test').Route) => route.fulfill({ status: 500, body: '{}' })]] as const) {
		await page.route(/\/v1\/(projects|tasks)/, handler as never);
		await page.goto(`/project/${projectID}/board`);
		await page.waitForTimeout(1500);
		expect.soft(await page.getByTestId('page-body').evaluate((el) => getComputedStyle(el).boxShadow !== 'none'), name).toBe(true);
		await page.screenshot({ path: join(SHOTS, `state-${name}-desktop-light.png`) });
		await page.unrouteAll({ behavior: 'ignoreErrors' });
	}
	writeFileSync(join(SHOTS, 'measured.json'), JSON.stringify(measured));
});

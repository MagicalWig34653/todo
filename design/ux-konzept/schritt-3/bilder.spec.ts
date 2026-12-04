// Before/after pictures of UX step 3 "Navigation + Aufgaben" (card BF97A6C6). Not part of the test suite.
// Run: copy to web/e2e/zz-schritt3-bilder.spec.ts, start a throwaway backend (fresh SQLite, BOOTSTRAP_TOKEN=dev-bootstrap-only,
// RP_ORIGIN=http://localhost:$PORT, WEB_ROOT=<built PWA>), then (from web/)
//   PHASE=vorher|nachher E2E_BASE_URL=http://localhost:$PORT npx playwright test zz-schritt3-bilder --project=chromium
// The phone runs in a touch context (390×844, hasTouch, isMobile). Output: <PHASE>/<ansicht>-<desktop|handy>-<hell|dunkel>.jpg.
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { signedInPage } from './support/session';
import { seedNow } from './support/nowSeed';

const PHASE = process.env.PHASE ?? 'nachher';
const NEW = PHASE === 'nachher';
const OUT = `../design/ux-konzept/schritt-3/${PHASE}`;
const json = { headers: { 'Content-Type': 'application/json' } };
type State = Awaited<ReturnType<BrowserContext['storageState']>>;

/** Old and new address of each view. */
const URL = {
	fuerDich: ['/', '/for-you'],
	heute: ['/today', '/tasks'],
	eingang: ['/inbox', '/tasks/inbox'],
	kalender: ['/calendar', '/tasks/calendar'],
	suche: ['/search', '/search'],
	teams: ['/teams', '/settings/teams'],
	hilfe: ['/help', '/settings/getting-started']
} as const;
const url = (k: keyof typeof URL) => URL[k][NEW ? 1 : 0];

test('Schritt 3 Bilder', async ({ browser, playwright }) => {
	test.setTimeout(1_800_000);
	mkdirSync(OUT, { recursive: true });
	const owner = await signedInPage(browser, 'Demo Person');
	const ids = await seedNow(owner, await playwright.request.newContext());
	const call = async <T,>(method: 'post' | 'put' | 'patch', path: string, data: unknown, p: Page = owner): Promise<T> => {
		const r = await p.request[method](path, { ...json, data });
		expect(r.status(), `${method} ${path}: ${await r.text()}`).toBeLessThan(300);
		return (await r.json().catch(() => ({}))) as T;
	};
	// A team, so "Einstellungen › Teams" and the team heading show real content.
	await call('post', '/v1/teams', { name: 'Familie' });
	// Two cards due today, two more without a date (they land in "Eingang"), so "Heute" and "Eingang" have rows and counters.
	for (const title of ['Rechnung an Kunden schicken', 'Rückruf Steuerbüro']) {
		const id = (await call<{ id: string }>('post', '/v1/tasks', { projectID: ids.projects.todolino, title })).id;
		await call('put', `/v1/planning/tasks/${id}`, { priority: 0, reminders: [], plannedAt: null, dueAt: new Date(Date.now() + 3600_000).toISOString() });
	}
	for (const title of ['Idee: Wochenrückblick am Freitag', 'Arzttermin verschieben']) await call('post', '/v1/tasks', { projectID: ids.projects.ideas, title });
	// A second person without projects: empty states and a settings list without admin entries.
	const { token } = await call<{ token: string }>('post', '/v1/invitations', {});
	const guest = await signedInPage(browser, 'Neue Person', token);

	const ownerState = await owner.context().storageState();
	const guestState = await guest.context().storageState();
	const open = async (b: Browser, state: State, phone: boolean, scheme: 'light' | 'dark') => {
		const c = await b.newContext(
			phone
				? { storageState: state, viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, colorScheme: scheme, locale: 'de-DE' }
				: { storageState: state, viewport: { width: 1280, height: 800 }, colorScheme: scheme, locale: 'de-DE' }
		);
		const page = await c.newPage();
		page.setDefaultTimeout(20_000);
		return { c, page };
	};
	// No networkidle: the live connection keeps the network busy. Wait for the main view, then let the content settle.
	const settle = async (page: Page, ms = 1800) => {
		await page.locator('main').first().waitFor({ timeout: 15_000 }).catch(() => undefined);
		await page.waitForTimeout(ms);
	};

	for (const phone of [false, true]) {
		for (const scheme of ['light', 'dark'] as const) {
			const tag = `${phone ? 'handy' : 'desktop'}-${scheme === 'light' ? 'hell' : 'dunkel'}`;
			const { c, page } = await open(browser, ownerState, phone, scheme);
			const shot = (name: string) => page.screenshot({ path: `${OUT}/${name}-${tag}.jpg`, type: 'jpeg', quality: 70 });
			const go = async (k: keyof typeof URL) => {
				await page.goto(url(k));
				await settle(page);
			};
			// Open one project first, so "Zuletzt" in the area "Projekte" has an entry.
			await page.goto(`/project/${ids.projects.todolino}/list`);
			await settle(page, 600);
			await page.goto(`/project/${ids.projects.apple}/list`);
			await settle(page, 600);

			await go('fuerDich');
			// The cards of "Braucht dich" arrive after the first paint.
			await page.getByText(/Braucht dich/i).first().waitFor({ timeout: 15_000 }).catch(() => undefined);
			await page.waitForTimeout(800);
			await shot('fuer-dich');
			await go('heute');
			await shot('aufgaben-heute');
			await go('eingang');
			await shot('aufgaben-eingang');
			await go('kalender');
			await shot('kalender');
			await go('suche');
			await shot('suche');
			// Projects: new area "Projekte" (phone tab bar) / old drawer "Menü" or the sidebar on the desktop.
			if (NEW) {
				await page.goto('/projects');
				await settle(page);
			} else if (phone) {
				await page.goto(url('heute'));
				await settle(page);
				await page.getByRole('button', { name: 'Menü', exact: true }).last().tap();
				await page.waitForTimeout(800);
			} else {
				await go('heute');
			}
			await shot('projekte');
			await go('teams');
			await shot('teams');
			await go('hilfe');
			await shot('hilfe');
			if (phone) {
				// The way to the settings on the phone: the avatar top right (new) / the drawer (old).
				await go('heute');
				if (NEW) await page.getByTestId('account-menu').tap();
				else await page.getByRole('button', { name: 'Menü', exact: true }).last().tap();
				await page.waitForTimeout(800);
				await shot('konto-menue');
				await page.keyboard.press('Escape');
			}
			if (NEW) {
				// Loading: the list of "Heute" answers late (placeholder, the navigation is usable meanwhile).
				await page.goto('/tasks/upcoming');
				await settle(page);
				await page.route('**/v1/planning/today**', async (r) => {
					await new Promise((res) => setTimeout(res, 15_000));
					await r.continue().catch(() => undefined);
				});
				await page.getByTestId('tasks-segment-today').click();
				await page.waitForTimeout(1200);
				await shot('laden');
				await page.unrouteAll({ behavior: 'ignoreErrors' });
				// Error: the list cannot be loaded (message with "Erneut versuchen" instead of "nichts fällig").
				await page.route('**/v1/planning/upcoming**', (r) => r.abort());
				await page.getByTestId('tasks-segment-upcoming').click();
				await page.getByTestId('planning-failed').waitFor().catch(() => undefined);
				await page.waitForTimeout(600);
				await shot('fehler');
				await page.unrouteAll({ behavior: 'ignoreErrors' });
			}
			await c.close();

			// Empty: a new person without projects and tasks (also: settings without admin entries).
			if (NEW) {
				const g = await open(browser, guestState, phone, scheme);
				const gshot = (name: string) => g.page.screenshot({ path: `${OUT}/${name}-${tag}.jpg`, type: 'jpeg', quality: 70 });
				await g.page.goto('/tasks');
				await settle(g.page);
				await gshot('leer-aufgaben');
				await g.page.goto('/projects');
				await settle(g.page);
				await gshot('leer-projekte');
				await g.page.goto('/settings');
				await settle(g.page);
				await gshot('einstellungen-ohne-admin');
				await g.c.close();
			}
		}
	}
});

// Before/after pictures of UX step 3 "Navigation + Aufgaben" (card BF97A6C6). Not part of the test suite.
// Run: copy to web/e2e/zz-schritt3-bilder.spec.ts, start a throwaway backend (fresh SQLite, BOOTSTRAP_TOKEN=dev-bootstrap-only,
// RP_ORIGIN=http://localhost:$PORT, WEB_ROOT=<built PWA>), then (from web/)
//   PHASE=vorher|nachher E2E_BASE_URL=http://localhost:$PORT npx playwright test zz-schritt3-bilder --project=chromium
// The phone runs in a touch context (390×844, hasTouch, isMobile). Output: <PHASE>/<ansicht>-<desktop|handy>-<hell|dunkel>.jpg.
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { observeViewRequests, waitForView, waitForLayout } from '../../design/ux-konzept/readiness';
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
	hilfe: ['/help', '/settings/getting-started'],
	agenten: ['/agents', '/settings/agents']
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
	// One card overdue since yesterday: it stands first in "Heute", and the count of "Heute" matches the list (acceptance B1).
	{
		const id = (await call<{ id: string }>('post', '/v1/tasks', { projectID: ids.projects.todolino, title: 'Angebot nachfassen (seit gestern fällig)' })).id;
		await call('put', `/v1/planning/tasks/${id}`, { priority: 0, reminders: [], plannedAt: null, dueAt: new Date(Date.now() - 86400_000).toISOString() });
	}
	// A favourite, so "Projekte" on the phone shows the section "Favoriten".
	await call('put', `/v1/me/favorites/${ids.projects.todolino}`, undefined);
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
		observeViewRequests(page);
		return { c, page };
	};
	// The live connection stays open; loading placeholders and UI transitions define readiness.
	const settle = waitForView;

	for (const phone of [false, true]) {
		for (const scheme of ['light', 'dark'] as const) {
			const tag = `${phone ? 'handy' : 'desktop'}-${scheme === 'light' ? 'hell' : 'dunkel'}`;
			const { c, page } = await open(browser, ownerState, phone, scheme);
			const shot = (name: string) => page.screenshot({ path: `${OUT}/${name}-${tag}.jpg`, animations: 'disabled', type: 'jpeg', quality: 70 });
			const go = async (k: keyof typeof URL) => {
				await page.goto(url(k));
				await settle(page);
			};
			// Open one project first, so "Zuletzt" in the area "Projekte" has an entry.
			await page.goto(`/project/${ids.projects.todolino}/list`);
			await settle(page);
			await page.goto(`/project/${ids.projects.apple}/list`);
			await settle(page);

			await go('fuerDich');
			// The cards of "Braucht dich" arrive after the first paint.
			await page.getByTestId('needs-card').first().waitFor({ timeout: 15_000 });
			await waitForLayout(page);
			await shot('fuer-dich');
			if (NEW) {
				// "Weitere Ansichten" below "Braucht dich" (acceptance B5).
				await page.getByTestId('for-you-more').scrollIntoViewIfNeeded();
				await waitForLayout(page);
				await shot('fuer-dich-weitere');
				await page.evaluate(() => window.scrollTo(0, 0));
			}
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
				await waitForLayout(page);
			} else {
				await go('heute');
			}
			await shot('projekte');
			await go('teams');
			await shot('teams');
			await go('hilfe');
			await shot('hilfe');
			if (NEW) {
				await go('agenten');
				await shot('agenten');
				// One click on the name (computer) or the avatar (phone) opens the settings, no menu in between (B7).
				await go('heute');
				await page.getByTestId('account-menu').first().click();
				await settle(page);
				await shot('konto-einstellungen');
				// A team row in the project tree opens that team (B6): sidebar on the computer, area "Projekte" on the phone.
				if (phone) {
					await page.goto('/projects');
					await settle(page);
					await page.getByTestId('projects-view').getByTestId('sidebar-teams').getByRole('button', { name: 'Familie' }).click();
				} else await page.getByTestId('sidebar-teams').getByRole('button', { name: 'Familie' }).click();
				await page.getByText('Mitglieder von Familie').waitFor().catch(() => undefined);
				await settle(page);
				await shot('team-zeile');
			}
			if (phone && !NEW) {
				// The way to the settings on the phone: the avatar top right (new) / the drawer (old).
				await go('heute');
				if (NEW) await page.getByTestId('account-menu').tap();
				else await page.getByRole('button', { name: 'Menü', exact: true }).last().tap();
				await waitForLayout(page);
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
				await page.getByTestId('planning-loading').waitFor();
				await waitForLayout(page);
				await shot('laden');
				await page.unrouteAll({ behavior: 'ignoreErrors' });
				// Error: the list cannot be loaded (message with "Erneut versuchen" instead of "nichts fällig"). Fresh page load so no
				// cached answer of "Anstehend" is shown, and an explicit error condition: in round 2 the phone/dark shot caught the placeholder (N1).
				await page.route('**/v1/planning/upcoming**', (r) => r.abort());
				await page.goto('/tasks/upcoming');
				await expect(page.getByTestId('planning-failed')).toBeVisible({ timeout: 20_000 });
				await expect(page.getByRole('button', { name: 'Erneut versuchen' })).toBeVisible();
				await waitForLayout(page);
				await shot('fehler');
				await page.unrouteAll({ behavior: 'ignoreErrors' });
			}
			await c.close();

			// Empty: a new person without projects and tasks (also: settings without admin entries).
			if (NEW) {
				const g = await open(browser, guestState, phone, scheme);
				const gshot = (name: string) => g.page.screenshot({ path: `${OUT}/${name}-${tag}.jpg`, animations: 'disabled', type: 'jpeg', quality: 70 });
				await g.page.goto('/tasks');
				await settle(g.page);
				await gshot('leer-aufgaben');
				await g.page.goto('/projects');
				await settle(g.page);
				await gshot('leer-projekte');
				await g.page.goto('/settings');
				await settle(g.page);
				// The whole list, so Teams, „Agenten & Runner“, Hilfe and the missing "Verwaltung" are all visible (acceptance B2).
				// The window grows to the page height instead of a full-page shot: the fixed tab bar then sits at the bottom and
				// does not lie over the title in the middle of the picture (round 2, N7).
				if (!phone) await g.page.setViewportSize({ width: 1280, height: 1500 });
				await waitForLayout(g.page);
				const height = await g.page.evaluate(() => document.documentElement.scrollHeight);
				const vp = g.page.viewportSize()!;
				if (height > vp.height) await g.page.setViewportSize({ width: vp.width, height });
				await waitForLayout(g.page);
				await g.page.screenshot({ path: `${OUT}/einstellungen-ohne-admin-${tag}.jpg`, animations: 'disabled', type: 'jpeg', quality: 70 });
				await g.c.close();
			}
		}
	}
});

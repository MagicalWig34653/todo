// Pictures for the acceptance follow-up of UX step 2 "Ein Kartenfenster" (card 5D791330, report abnahmen/f-a117e8e4.md, B3/B10).
// Not part of the test suite. Run: copy to web/e2e/zz-abnahme-bilder.spec.ts and start it against a throwaway backend
// (fresh SQLite, see bilder.spec.ts). The phone runs in a touch context (hasTouch, isMobile, 390×844), so "⋯" shows as on a
// real phone and is tapped, not hovered. Output: nachher/<ansicht>-<desktop|handy>-<hell|dunkel>.jpg.
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { observeViewRequests, waitForView, waitForLayout } from '../../design/ux-konzept/readiness';
import { signedInPage } from './support/session';
import { seedNow } from './support/nowSeed';

const OUT = '../design/ux-konzept/schritt-2/nachher';
const json = { headers: { 'Content-Type': 'application/json' } };

test('Schritt 2 Abnahme-Bilder', async ({ browser, playwright }) => {
	test.setTimeout(2_400_000);
	mkdirSync(OUT, { recursive: true });
	const owner = await signedInPage(browser, 'Demo Person');
	const ids = await seedNow(owner, await playwright.request.newContext());
	const call = async <T,>(method: 'post' | 'put' | 'patch', path: string, data: unknown, p: Page = owner): Promise<T> => {
		const r = await p.request[method](path, { ...json, data });
		expect(r.status(), `${method} ${path}: ${await r.text()}`).toBeLessThan(300);
		return (await r.json().catch(() => ({}))) as T;
	};
	const p = ids.projects.todolino;
	const passkey = ids.tasks.passkey;
	const ctx = (await (await owner.request.get(`/v1/tasks/${passkey}/context`)).json()).task;
	await call('patch', `/v1/tasks/${passkey}`, { version: ctx.version, description: 'Herkunft prüfen, Wiederholungsschutz und klare Meldungen bei abgelaufenen Anfragen.' });
	const mk = async (title: string, projectID = p) => (await call<{ id: string }>('post', '/v1/tasks', { projectID, title })).id;
	const plain = await mk('Einladungsmail formulieren');
	// A card with a pipeline, so the tab Technik exists.
	const tech = await mk('Suche im Board beschleunigen');
	await call('put', `/v1/tasks/${tech}/plan`, { body: '## Ziel\nSuche unter 100 ms.\n\n1. Index anlegen\n2. Messen', agentName: 'claude-code' });
	await call('post', `/v1/tasks/${tech}/plan/decision`, { decision: 'approve', version: 1 });
	for (const [step, state] of [['developer', 'running'], ['developer', 'done'], ['validation', 'running'], ['validation', 'done'], ['tester', 'running']])
		await call('put', `/v1/tasks/${tech}/pipeline/steps/${step}`, { state, agentName: 'claude-code' });
	const empty = (await call<{ id: string }>('post', '/v1/projects', { name: 'Neues Projekt' })).id;
	// A second person who may only read one project.
	const shared = (await call<{ id: string }>('post', '/v1/projects', { name: 'Vereinsseite' })).id;
	const readCard = await mk('Impressum prüfen', shared);
	const { token } = await call<{ token: string }>('post', '/v1/invitations', {});
	const guest = await signedInPage(browser, 'Gast Leser', token);
	const me = (await (await guest.request.get('/v1/me')).json()) as { id: string };
	await owner.request.put(`/v1/projects/${shared}/grants`, { ...json, data: { principalType: 'person', principalID: me.id, role: 'read' } });
	// Round 3 (M2): the read card has a prerequisite and a milestone; the guest sees the project with project management.
	const before = await mk('Datenschutzerklärung abstimmen', shared);
	await call('put', `/v1/planning/tasks/${readCard}/dependencies`, { prerequisiteID: before });
	const ms = await call<{ id: string }>('post', '/v1/planning/milestones', { projectID: shared, title: 'Seite online', dueAt: '2026-12-20T10:00:00Z' });
	await call('put', `/v1/planning/milestones/${ms.id}/tasks/${readCard}`, {});
	await call('post', `/v1/tasks/${readCard}/acceptance-criteria`, { text: 'Impressum nennt die Anschrift' });
	// Round 4 (M1): two subtasks, one done.
	for (const [title, done] of [['Anschrift prüfen', true], ['Verantwortliche nennen', false]] as const) {
		const sid = await mk(title, shared);
		await call('put', `/v1/tasks/${sid}/structure`, { parentTaskID: readCard });
		if (done) {
			const v = (await (await owner.request.get(`/v1/tasks/${sid}/context`)).json()).task.version;
			await call('patch', `/v1/tasks/${sid}`, { version: v, status: 'done' });
		}
	}
	const gp = (await (await guest.request.get(`/v1/me/project-prefs/${shared}`)).json()) as { revision: number };
	await call('patch', `/v1/me/project-prefs/${shared}`, { revision: gp.revision, mode: 'management' }, guest);

	const ownerState = await owner.context().storageState();
	const guestState = await guest.context().storageState();
	const open = async (b: Browser, state: Awaited<ReturnType<BrowserContext['storageState']>>, phone: boolean, scheme: 'light' | 'dark') => {
		const c = await b.newContext(phone
			? { storageState: state, viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, colorScheme: scheme, locale: 'de-DE' }
			: { storageState: state, viewport: { width: 1280, height: 800 }, colorScheme: scheme, locale: 'de-DE' });
		const page = await c.newPage();
		observeViewRequests(page);
		return { c, page };
	};
	let dueDay = 10;
	for (const phone of [false, true]) {
		for (const scheme of ['light', 'dark'] as const) {
			const tag = `${phone ? 'handy' : 'desktop'}-${scheme === 'light' ? 'hell' : 'dunkel'}`;
			const { c, page } = await open(browser, ownerState, phone, scheme);
			const shot = (name: string) => page.screenshot({ path: `${OUT}/${name}-${tag}.jpg`, animations: 'disabled', type: 'jpeg', quality: 70 });
			const press = (l: ReturnType<Page['getByTestId']>) => (phone ? l.tap() : l.click());
			const dialog = page.getByTestId('card-dialog');
			const card = async (id: string, tab?: string) => {
				await page.goto(`/project/${p}/list?card=task:${id}${tab ? `&tab=${tab}` : ''}`);
				await dialog.waitFor();
				await page.getByTestId('card-title').waitFor();
				await waitForView(page);
			};
			// 1 project list and 2 row menu ("⋯" visible without hover on touch, tapped).
			await page.goto(`/project/${p}/list`);
			const row = page.getByTestId('task-item').filter({ hasText: 'Passkey-Anmeldung absichern' }).first();
			await row.waitFor();
			await waitForLayout(page);
			await shot('projekt-liste');
			await press(row.getByTestId('task-menu'));
			await page.getByTestId('task-menu-status-done').waitFor();
			await waitForLayout(page);
			await shot('zeilenmenue');
			await page.keyboard.press('Escape');
			// 3 first screen of the card window, 4 its menu with status.
			await card(passkey);
			await shot('karte-uebersicht');
			// Way to Verlauf: the tab right on the first screen (phone tapped).
			await press(dialog.getByRole('tab', { name: 'Verlauf', exact: true }));
			await dialog.getByTestId('card-activity-all').getByTestId('activity').first().waitFor();
			await waitForLayout(page);
			await shot('karte-verlauf');
			await card(passkey);
			await press(dialog.getByTestId('card-more'));
			await page.getByTestId('task-menu-status-in_progress').waitFor();
			await waitForLayout(page);
			await shot('kartenmenue-status');
			// 5 status changed in the card window (In Prüfung), state right after.
			await press(page.getByTestId('task-menu-status-in_review'));
			await expect(dialog.getByTestId('card-status')).toHaveText('In Prüfung');
			await waitForLayout(page);
			await shot('karte-status-geaendert');
			await call('patch', `/v1/tasks/${passkey}`, { version: (await (await owner.request.get(`/v1/tasks/${passkey}/context`)).json()).task.version, status: 'in_progress' });
			// 6 due date set in the side column, saved at once.
			await card(plain);
			await press(dialog.getByTestId('side-date-add'));
			const [saved] = await Promise.all([
				page.waitForResponse((r) => /\/v1\/planning\/tasks\//.test(r.url()) && r.request().method() === 'PUT'),
				dialog.getByLabel('Fällig', { exact: true }).fill(`2026-12-${String(dueDay++).padStart(2, '0')}T09:00`)
			]);
			expect(saved.status()).toBe(200);
			await press(dialog.getByTestId('side-date-add'));
			await dialog.getByTestId('side-due').waitFor();
			await waitForLayout(page);
			await dialog.getByTestId('side-date').scrollIntoViewIfNeeded();
			await shot('faelligkeit-gespeichert');
			// 7 delete confirmation and 8 move form, both from the shared menu.
			await press(dialog.getByTestId('card-more'));
			await press(page.getByTestId('task-menu-delete'));
			await dialog.getByTestId('card-delete-confirm').waitFor();
			await dialog.getByTestId('card-delete-confirm').scrollIntoViewIfNeeded();
			await waitForLayout(page);
			await shot('loeschen-rueckfrage');
			await card(plain);
			await press(dialog.getByTestId('card-more'));
			await press(page.getByTestId('task-menu-move'));
			await dialog.getByTestId('card-move').waitFor();
			await dialog.getByTestId('card-move').scrollIntoViewIfNeeded();
			await waitForLayout(page);
			await shot('verschieben-formular');
			// 9 tab Technik (pipeline).
			await card(tech, 'tech');
			await dialog.getByTestId('pipeline-step').first().waitFor();
			await dialog.getByTestId('card-tabs').scrollIntoViewIfNeeded();
			await waitForLayout(page);
			await shot('karte-technik');
			// Planning list Anstehend with the plain status hint.
			await page.goto(`/project/${p}/list`);
			await press(page.getByRole('navigation').getByRole('button', { name: /^Anstehend/ }).first());
			await expect(page.getByTestId('view-heading')).toHaveText('Anstehend', { timeout: 30_000 });
			await page.getByTestId('planning-item').first().waitFor({ timeout: 30_000 });
			await waitForLayout(page);
			await shot('anstehend');
			// 10 empty project.
			await page.goto(`/project/${empty}/list`);
			await waitForView(page);
			await shot('leer');
			// 11 loading and 12 error of the card window (the card's context request held back or refused).
			await page.route(`**/v1/tasks/${plain}/context*`, () => undefined);
			await page.goto(`/project/${p}/list?card=task:${plain}`);
			await page.getByTestId('card-detail').getByTestId('card-skeleton').waitFor();
			await waitForLayout(page);
			await shot('karte-laden');
			await page.unroute(`**/v1/tasks/${plain}/context*`);
			await page.route(`**/v1/tasks/${plain}/context*`, (r) => r.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"internal"}' }));
			await page.goto(`/project/${p}/list?card=task:${plain}`);
			await page.getByTestId('card-error').waitFor();
			await waitForLayout(page);
			await shot('karte-fehler');
			await c.close();
			// 13 without edit rights: the guest's card window with the menu open.
			const g = await open(browser, guestState, phone, scheme);
			await g.page.goto(`/project/${shared}/list?card=task:${readCard}`);
			await g.page.getByTestId('card-dialog').waitFor();
			await g.page.getByTestId('side-readonly').waitFor();
			await waitForLayout(g.page);
			await g.page.screenshot({ path: `${OUT}/ohne-recht-karte-${tag}.jpg`, animations: 'disabled', type: 'jpeg', quality: 70 });
			await g.page.getByTestId('comments-readonly').scrollIntoViewIfNeeded();
			await waitForLayout(g.page);
			await g.page.screenshot({ path: `${OUT}/ohne-recht-anhaenge-${tag}.jpg`, animations: 'disabled', type: 'jpeg', quality: 70 });
			// Read role in a project with project management: prerequisite and milestone without removing.
			// Read role: subtasks locked, the reason under the list.
			await g.page.getByTestId('card-subtasks').evaluate((el) => el.scrollIntoView({ block: 'center' }));
			await waitForLayout(g.page);
			await g.page.screenshot({ path: `${OUT}/ohne-recht-unteraufgaben-${tag}.jpg`, animations: 'disabled', type: 'jpeg', quality: 70 });
			if (phone) await g.page.getByTestId('side-more').tap();
			await g.page.getByTestId('side-dependencies').evaluate((el) => el.scrollIntoView({ block: 'center' }));
			await waitForLayout(g.page);
			await g.page.screenshot({ path: `${OUT}/ohne-recht-projektmanagement-${tag}.jpg`, animations: 'disabled', type: 'jpeg', quality: 70 });
			if (phone) await g.page.getByTestId('side-more').tap();
			await g.page.getByTestId('card-title').scrollIntoViewIfNeeded();
			await (phone ? g.page.getByTestId('card-more').tap() : g.page.getByTestId('card-more').click());
			await g.page.getByTestId('task-menu-readonly').waitFor();
			await waitForLayout(g.page);
			await g.page.screenshot({ path: `${OUT}/ohne-recht-${tag}.jpg`, animations: 'disabled', type: 'jpeg', quality: 70 });
			await g.c.close();
		}
	}
});

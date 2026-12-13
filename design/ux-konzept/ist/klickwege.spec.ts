// Walks the five most frequent tasks through the current PWA and counts clicks/taps (typing and scrolling not counted;
// scrolling is reported as "screens"). Same setup as aufnahme.spec.ts, fresh database. Output: klickwege.json.
import { test, expect, type Locator } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { observeViewRequests, waitForView } from '../../design/ux-konzept/readiness';
import { signedInPage } from './support/session';
import { seedNow } from './support/nowSeed';

// Output folder (from web/): default ../design/ux-konzept/ist; a later measurement sets UX_OUT, e.g. ../design/ux-konzept/schritt-1.
const OUT = process.env.UX_OUT ?? '../design/ux-konzept/ist';

test('Klickwege', async ({ browser, playwright }) => {
	test.setTimeout(300_000);
	const page = await signedInPage(browser, 'Demo Person');
	observeViewRequests(page);
	const ids = await seedNow(page, await playwright.request.newContext());
	const out: Record<string, unknown>[] = [];
	for (const [device, viewport] of [['desktop', { width: 1280, height: 800 }], ['handy', { width: 390, height: 844 }]] as const) {
		await page.setViewportSize(viewport);
		const phone = device === 'handy';
		// A step clicks its locator; `act` replaces the click (choosing in a select, filling a field; still counted as one click).
		const walk = async (task: string, start: string, steps: [string, () => Locator, ((l: Locator) => Promise<unknown>)?][]) => {
			await page.goto(start);
			await waitForView(page);
			const log: string[] = [];
			try {
				for (const [name, loc, act] of steps) {
					const l = loc();
					await l.waitFor({ timeout: 6000 });
					const box = await l.boundingBox();
					const screens = box ? Math.max(0, Math.floor(box.y / viewport.height)) : 0;
					await (act ? act(l) : l.click({ timeout: 6000 }));
					log.push(screens ? `${name} (nach ${screens} Bildschirm(en) Scrollen)` : name);
					await waitForView(page);
				}
				out.push({ device, task, clicks: log.length, steps: log });
			} catch (e) {
				out.push({ device, task, failedAfter: log, error: String(e).slice(0, 300) });
			}
		};
		const btn = (name: string | RegExp) => () => page.getByRole('button', { name, exact: typeof name === 'string' }).first();
		// UX step 3 (card BF97A6C6): areas instead of the long sidebar list, no drawer on the phone. The same script measures the
		// build before (sidebar with "Mehr", drawer behind the tab "Menü") and after; `oldNav` tells them apart.
		await page.goto('/for-you');
		await page.getByTestId('needs-card').first().waitFor();
		await waitForView(page);
		const menuTab = () => page.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('button', { name: 'Menü', exact: true });
		const oldNav = (await page.locator('#main-nav').getByRole('button', { name: 'Mehr', exact: true }).count()) + (await menuTab().count()) > 0;
		const menu: [string, () => Locator][] = phone && oldNav ? [['Tableiste „Menü“', menuTab]] : [];
		const nav = (label: string): [string, () => Locator] => [`Seitenleiste „${label}“`, () => page.locator('#main-nav').getByRole('button', { name: new RegExp(`^${label}`) }).first()];
		const area = (label: string): [string, () => Locator] => phone
			? [`Tableiste „${label}“`, () => page.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('button', { name: new RegExp(`^${label}`) })]
			: [`Seitenleiste „${label}“`, () => page.getByRole('list', { name: 'Bereiche' }).getByRole('button', { name: new RegExp(`^${label}`) })];
		const chip = (label: string): [string, () => Locator] => [`„Für dich“: „${label}“`, () => page.getByRole('navigation', { name: 'Weitere Ansichten' }).getByRole('link', { name: label, exact: true })];
		const segment = (label: string): [string, () => Locator] => [`Segment „${label}“`, () => page.getByRole('tab', { name: new RegExp(`^${label}`) })];
		const account: [string, () => Locator] = ['Konto-Menü', () => page.getByTestId('account-menu').first()];
		// Before step 3 the account opened a menu with „Einstellungen“; since the acceptance of step 3 it opens the settings directly.
		const toSettings: [string, () => Locator][] = oldNav ? [account, ['„Einstellungen“', () => page.getByTestId('menu-settings')]] : [['Konto (Name/Avatar)', () => page.getByTestId('account-menu').first()]];
		const settingsEntry = (label: string, id: string): [string, () => Locator][] => [...toSettings, [`Eintrag „${label}“`, () => page.getByTestId(`settings-link-${id}`)]];
		const more: [string, () => Locator] = ['Seitenleiste „Mehr“', () => page.locator('#main-nav').getByRole('button', { name: 'Mehr', exact: true })];
		// Since card A42C423B the main button (and "+" on the phone) opens the large card draft; "Anlegen" stores the card.
		const open: [string, () => Locator] = phone ? ['Plus-Knopf', () => page.getByTestId('fab')] : ['„Aufgabe erstellen“', () => page.getByTestId('create-task-open')];
		await walk('1 Karte anlegen (im offenen Projekt)', `/project/${ids.projects.todolino}/list`, [
			open,
			['Titel tippen, „Anlegen“', () => page.getByTestId('card-draft').getByRole('button', { name: 'Anlegen' }), async (l) => { await page.getByTestId('card-draft').getByLabel('Titel', { exact: true }).fill(`Neue Karte ${device}`); await l.click(); }]
		]);
		await walk('2 Frage beantworten (Start, Option)', '/for-you', [['Option „Ja“ auf „Für dich“', () => page.getByTestId('for-you').getByRole('button', { name: 'Ja', exact: true }).first()]]);
		// The overview has section buttons (no tabs any more).
		// The overview lists only projects in the view "Projektmanagement" (menu "Anzeige"); ways 2b/3 switch them there first
		// and back afterwards, so the other ways keep the default view.
		const before: Record<string, string> = {};
		const setMode = async (mode?: string) => {
			for (const id of Object.values(ids.projects)) {
				const prefs = (await (await page.request.get(`/v1/me/project-prefs/${id}`)).json()) as { revision: number; mode: string };
				before[id] ??= prefs.mode;
				await page.request.patch(`/v1/me/project-prefs/${id}`, { headers: { 'Content-Type': 'application/json' }, data: { revision: prefs.revision, mode: mode ?? before[id] } });
			}
		};
		await setMode('management');
		const overview = oldNav ? [...menu, nav('Überblick')] : [chip('Überblick')];
		await walk('2b Frage beantworten (über Überblick)', '/for-you', [...overview, ['Abschnitt „Offene Fragen“', () => page.getByTestId('cc-section-questions')], ['Option „Ja“', () => page.getByTestId('cc-questions').getByRole('button', { name: 'Ja', exact: true }).first()]]);
		await walk('3 Review entscheiden (über Überblick)', '/for-you', [...overview, ['Abschnitt „Reviews“', () => page.getByTestId('cc-section-reviews')], ['„Freigeben“', () => page.getByTestId('cc-reviews').getByTestId('review-accept').first()]]);
		await setMode();
		const tree = () => (phone && !oldNav ? page.getByTestId('projects-view') : page.locator('#main-nav'));
		await walk('4 Projekt wechseln', '/for-you', [...(phone && !oldNav ? [area('Projekte')] : menu), ['Projekt „Wetterstation“ bzw. „Rezeptbuch“', () => tree().getByRole('button', { name: /^Rezeptbuch/ }).first()]]);
		await walk('5 Einstellung: Brain-Vollmacht', '/for-you', [...toSettings, ['Eintrag „Brain-Vollmacht“', () => page.getByRole('main').getByRole('link', { name: /^Brain-Vollmacht/ }).or(page.getByRole('main').getByRole('button', { name: /^Brain-Vollmacht/ })).first()]]);
		// Ways around the navigation itself (UX step 3).
		await walk('N1 Heute öffnen', '/for-you', oldNav ? (phone ? [['Tableiste „Heute“', () => page.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('button', { name: 'Heute' })]] : [nav('Heute')]) : [area('Aufgaben')]);
		await walk('N2 Anstehend öffnen', '/for-you', oldNav ? (phone ? [['Tableiste „Anstehend“', () => page.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('button', { name: 'Anstehend' })]] : [nav('Anstehend')]) : [area('Aufgaben'), segment('Anstehend')]);
		await walk('N3 Eingang öffnen', '/for-you', oldNav ? [...menu, nav('Eingang')] : [area('Aufgaben'), segment('Eingang')]);
		await walk('N4 Kalender öffnen', '/for-you', oldNav ? [...menu, nav('Kalender')] : [area('Aufgaben'), ['Darstellung „Kalender“', () => page.getByTestId('tasks-display-calendar')]]);
		await walk('N5 Teams öffnen', '/for-you', oldNav ? [...menu, nav('Teams')] : settingsEntry('Teams', 'teams'));
		await walk('N6 Agenten (Runner) öffnen', '/for-you', oldNav ? [...menu, more, nav('Agenten')] : settingsEntry('Agenten', 'agenten'));
		await walk('N7 Hilfe: Tastaturkürzel', '/for-you', oldNav && !phone
			? [['Hilfemenü', () => page.getByTestId('help-menu')], ['„Tastaturkürzel“', () => page.getByRole('dialog', { name: 'Hilfemenü' }).getByRole('button', { name: 'Tastaturkürzel' })]]
			: oldNav
				? [account, ['„Hilfe“', () => page.getByTestId('menu-help')], ['„Tastaturkürzel“', () => page.getByTestId('help-link-tastaturkuerzel')]]
				: settingsEntry('Tastaturkürzel', 'tastaturkuerzel'));
		await walk('N8 Aktivität öffnen', '/for-you', oldNav ? [...menu, more, nav('Aktivität')] : [chip('Aktivität')]);
		await walk('5b Einstellung: Projektgruppen eines Projekts', `/project/${ids.projects.todolino}/list`, [['Projektmenü „…“', () => page.getByTestId('project-more').first()], ['„Projektgruppen“', () => page.getByTestId('project-groups-open')]]);
		// UX step 2 (card window): ways around one card of the project list. The old list rows had "Details", "groß öffnen",
		// "Bearbeiten" and a status select; the new rows have the check box, the title (opens the card) and a "⋯" menu.
		const list = `/project/${ids.projects.todolino}/list`;
		await page.goto(list);
		await page.getByTestId('task-item').first().waitFor();
		await waitForView(page);
		const legacy = (await page.getByTestId('task-open-large').count()) > 0;
		const row = () => page.getByTestId('task-item').filter({ hasText: 'Passkey-Anmeldung absichern' }).first();
		const titleOpen: [string, () => Locator] = ['Titel der Zeile (öffnet die Karte)', () => row().getByTestId('task-title')];
		const large: [string, () => Locator] = ['„groß öffnen“', () => row().getByTestId('task-open-large')];
		const dueValue = new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10) + 'T09:00';
		await walk('K1 Karte mit allen Feldern öffnen', list, [legacy ? large : titleOpen]);
		await walk('K2 Fälligkeit setzen', list, legacy
			? [['„Details“', () => row().getByRole('button', { name: /^Details/ })], ['Fälligkeit eintragen, „Planung speichern“', () => row().getByRole('button', { name: 'Planung speichern' }), async (l) => { await row().getByLabel('Fällig', { exact: true }).first().fill(dueValue); await l.click(); }]]
			: [titleOpen, ['„Datum festlegen“ (Seitenspalte), Fälligkeit eintragen – speichert sofort', () => page.getByTestId('side-date-add'), async (l) => { await l.click(); await page.getByTestId('card-side').getByLabel('Fällig', { exact: true }).first().fill(dueValue); await page.getByTestId('card-side').getByLabel('Fällig', { exact: true }).first().blur(); }]]);
		await walk('K3 Status „In Arbeit“ setzen', list, legacy
			? [['Status-Auswahl „In Arbeit“', () => row().getByLabel('Status'), (l) => l.selectOption('in_progress')]]
			: [['„⋯“ der Zeile', () => row().getByTestId('task-menu')], ['„In Arbeit“', () => page.getByTestId('task-menu-status-in_progress')]]);
		await walk('K4 Titel ändern', list, legacy
			? [['„Bearbeiten“', () => row().getByRole('button', { name: 'Bearbeiten' })], ['Titel tippen, „Speichern“', () => row().getByRole('button', { name: 'Speichern' }), async (l) => { await row().getByLabel('Titel', { exact: true }).fill(`Passkey-Anmeldung absichern`); await l.click(); }]]
			: [titleOpen, ['Titel anklicken, tippen, Enter', () => page.getByTestId('card-title'), async (l) => { await l.click(); await l.fill('Passkey-Anmeldung absichern'); await l.press('Enter'); }]]);
		await walk('K5 Fortschritt (Bericht) einer Karte lesen', list, legacy
			? [large, ['Reiter „Bericht“', () => page.getByRole('tab', { name: /^Bericht/ })]]
			: [titleOpen, ['Reiter „Verlauf“', () => page.getByRole('tab', { name: /^Verlauf/ })]]);
		// A done card of the seed, a different one per device (the desktop walk deletes its card).
		const doomed = () => page.getByTestId('task-item').filter({ hasText: phone ? 'Wiederholungsregeln' : 'Kurz-IDs' }).first();
		await walk('K6 Karte aus der Liste löschen', list, legacy
			? [['„Bearbeiten“', () => doomed().getByRole('button', { name: 'Bearbeiten' })], ['„Löschen“', () => doomed().getByRole('button', { name: 'Löschen' })], ['„Löschen“ bestätigen', () => doomed().getByRole('button', { name: 'Löschen' })]]
			: [['„⋯“ der Zeile', () => doomed().getByTestId('task-menu')], ['„Löschen“', () => page.getByTestId('task-menu-delete')], ['„Löschen“ bestätigen', () => page.getByTestId('task-delete-yes')]]);
		// Evidence: how far down the first review and the projects are.
		await page.goto('/for-you');
		await page.getByTestId('needs-card').first().waitFor();
		await waitForView(page);
		const cards = await page.locator('[data-testid=needs-card]').evaluateAll((els) => els.map((e) => ({ kind: e.getAttribute('data-kind'), y: Math.round(e.getBoundingClientRect().y), buttons: [...e.querySelectorAll('button')].slice(1).map((b) => b.textContent?.trim()).filter(Boolean) })));
		out.push({ device, task: 'Für dich: Karten', cards });
		await page.screenshot({ path: `${OUT}/fuer-dich-ganz-${device}-hell.jpg`, animations: 'disabled', type: 'jpeg', quality: 60, fullPage: true });
	}
	writeFileSync(`${OUT}/klickwege.json`, JSON.stringify(out, null, 1));
	expect(out.length).toBeGreaterThan(10);
});

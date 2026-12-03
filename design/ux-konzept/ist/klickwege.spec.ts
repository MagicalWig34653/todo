// Walks the five most frequent tasks through the current PWA and counts clicks/taps (typing and scrolling not counted;
// scrolling is reported as "screens"). Same setup as aufnahme.spec.ts, fresh database. Output: klickwege.json.
import { test, expect, type Locator } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { signedInPage } from './support/session';
import { seedNow } from './support/nowSeed';

// Output folder (from web/): default ../design/ux-konzept/ist; a later measurement sets UX_OUT, e.g. ../design/ux-konzept/schritt-1.
const OUT = process.env.UX_OUT ?? '../design/ux-konzept/ist';

test('Klickwege', async ({ browser, playwright }) => {
	test.setTimeout(300_000);
	const page = await signedInPage(browser, 'Demo Person');
	const ids = await seedNow(page, await playwright.request.newContext());
	const out: Record<string, unknown>[] = [];
	for (const [device, viewport] of [['desktop', { width: 1280, height: 800 }], ['handy', { width: 390, height: 844 }]] as const) {
		await page.setViewportSize(viewport);
		const phone = device === 'handy';
		// A step clicks its locator; `act` replaces the click (choosing in a select, filling a field; still counted as one click).
		const walk = async (task: string, start: string, steps: [string, () => Locator, ((l: Locator) => Promise<unknown>)?][]) => {
			await page.goto(start);
			await page.waitForTimeout(1500);
			const log: string[] = [];
			try {
				for (const [name, loc, act] of steps) {
					const l = loc();
					await l.waitFor({ timeout: 6000 });
					const box = await l.boundingBox();
					const screens = box ? Math.max(0, Math.floor(box.y / viewport.height)) : 0;
					await (act ? act(l) : l.click({ timeout: 6000 }));
					log.push(screens ? `${name} (nach ${screens} Bildschirm(en) Scrollen)` : name);
					await page.waitForTimeout(600);
				}
				out.push({ device, task, clicks: log.length, steps: log });
			} catch (e) {
				out.push({ device, task, failedAfter: log, error: String(e).slice(0, 300) });
			}
		};
		const btn = (name: string | RegExp) => () => page.getByRole('button', { name, exact: typeof name === 'string' }).first();
		const menu: [string, () => Locator][] = phone ? [['Tableiste „Menü“', () => page.getByRole('navigation', { name: /Haupt/ }).getByRole('button').last()]] : [];
		const nav = (label: string): [string, () => Locator] => [`Seitenleiste „${label}“`, () => page.locator('#main-nav').getByRole('button', { name: new RegExp(`^${label}`) }).first()];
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
		await walk('2b Frage beantworten (über Überblick)', '/for-you', [...menu, nav('Überblick'), ['Abschnitt „Offene Fragen“', () => page.getByTestId('cc-section-questions')], ['Option „Ja“', () => page.getByTestId('cc-questions').getByRole('button', { name: 'Ja', exact: true }).first()]]);
		await walk('3 Review entscheiden (über Überblick)', '/for-you', [...menu, nav('Überblick'), ['Abschnitt „Reviews“', () => page.getByTestId('cc-section-reviews')], ['„Freigeben“', () => page.getByTestId('cc-reviews').getByTestId('review-accept').first()]]);
		await setMode();
		await walk('4 Projekt wechseln', '/for-you', [...menu, ['Projekt „Wetterstation“ bzw. „Rezeptbuch“', () => page.locator('#main-nav').getByRole('button', { name: /^Rezeptbuch/ }).first()]]);
		await walk('5 Einstellung: Brain-Vollmacht', '/for-you', [['Konto-Menü', () => page.getByTestId('account-menu').first()], ['„Einstellungen“', () => page.getByTestId('menu-settings')], ['Eintrag „Brain-Vollmacht“', () => page.getByRole('main').getByRole('link', { name: /^Brain-Vollmacht/ }).or(page.getByRole('main').getByRole('button', { name: /^Brain-Vollmacht/ })).first()]]);
		await walk('5b Einstellung: Projektgruppen eines Projekts', `/project/${ids.projects.todolino}/list`, [['Projektmenü „…“', () => page.getByTestId('project-more').first()], ['„Projektgruppen“', () => page.getByTestId('project-groups-open')]]);
		// UX step 2 (card window): ways around one card of the project list. The old list rows had "Details", "groß öffnen",
		// "Bearbeiten" and a status select; the new rows have the check box, the title (opens the card) and a "⋯" menu.
		const list = `/project/${ids.projects.todolino}/list`;
		await page.goto(list);
		await page.waitForTimeout(1500);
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
		await page.waitForTimeout(2000);
		const cards = await page.locator('[data-testid=needs-card]').evaluateAll((els) => els.map((e) => ({ kind: e.getAttribute('data-kind'), y: Math.round(e.getBoundingClientRect().y), buttons: [...e.querySelectorAll('button')].slice(1).map((b) => b.textContent?.trim()).filter(Boolean) })));
		out.push({ device, task: 'Für dich: Karten', cards });
		await page.screenshot({ path: `${OUT}/fuer-dich-ganz-${device}-hell.jpg`, type: 'jpeg', quality: 60, fullPage: true });
	}
	writeFileSync(`${OUT}/klickwege.json`, JSON.stringify(out, null, 1));
	expect(out.length).toBeGreaterThan(10);
});

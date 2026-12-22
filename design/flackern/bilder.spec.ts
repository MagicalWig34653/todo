// Before/after filmstrips of card 82DC34E0 (entries flicker after actions). Not part of the test suite.
// Run: copy to web/e2e/zz-flackern-bilder.spec.ts and run it with a fresh backend, e.g.
//   PHASE=vorher sh scripts/e2e-ci.sh <image before the fix> zz-flackern-bilder:chromium
//   PHASE=nachher E2E_WEB_ROOT=web/build sh scripts/e2e-ci.sh <image> zz-flackern-bilder:chromium
// Phone (390), slow server (every read 2.5 s), a refresh already loading when the person acts. Three actions: accept a review
// (project overview), answer a question ("Für mich"), hand a question over (project overview). A frame at fixed times after
// the tap, plus one before it; the place the entry had before the tap is outlined in every frame, the counter is written under each frame.
// Output: design/flackern/<PHASE>-<review|frage|weitergeben>-<hell|dunkel>.png
import { expect, test, type Locator, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { signedInPage } from './support/session';

const PHASE = process.env.PHASE ?? 'nachher';
const OUT = '../design/flackern';
const json = { headers: { 'Content-Type': 'application/json' } };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const FRAMES_MS = [500, 1500, 2500, 3500, 4500, 5500, 7000, 9000];
const W = 240;
const SCALE = W / 390;

async function call<T>(page: Page, method: 'post' | 'patch' | 'put' | 'get', url: string, data?: unknown): Promise<T> {
	const r = await page.request[method](url, method === 'get' ? undefined : { ...json, data: data ?? {} });
	expect(r.ok(), `${method} ${url}: ${await r.text()}`).toBeTruthy();
	return (r.status() === 204 ? null : await r.json()) as T;
}

async function slow(page: Page) {
	await page.route('**/v1/**', async (route) => {
		const req = route.request();
		if (/\/v1\/sync\/(wait|head)/.test(req.url())) return route.continue();
		const res = await route.fetch().catch(() => null);
		if (!res) return route.abort().catch(() => undefined);
		await sleep(req.method() === 'GET' ? 2500 : 900);
		await route.fulfill({ response: res }).catch(() => undefined);
	});
}

type Scene = {
	id: 'review' | 'frage' | 'weitergeben';
	what: (title: string) => string;
	check: string;
	/** What the "before" strip shows (the fault), so before and after do not carry the same line. */
	checkBefore: string;
	/** Words for the two states of the frame caption: [state wanted after the action, old state]. */
	words: [string, string];
	open: (page: Page) => Promise<void>;
	target: (page: Page, title: string) => Locator;
	/** Is the old state (the entry, or the old person) still on screen? */
	old: (page: Page, title: string) => Promise<boolean>;
	act: (target: Locator) => Promise<void>;
	reads: RegExp;
	counter: (page: Page) => Promise<string>;
};

/** Is an entry matching `sel` with `title` on screen (not collapsed, not hidden); with `also`: its "Für …" line names `also`. */
const onScreen = (p: Page, sel: string, title: string, also = '') =>
	p.evaluate(
		([sel, title, also]) =>
			[...document.querySelectorAll<HTMLElement>(sel)].some(
				(e) => !!e.textContent?.includes(title) && (!also || !!e.querySelector('[data-testid=handover-line]')?.textContent?.includes(also)) && !e.closest('[data-gone]') && e.getBoundingClientRect().height > 4 && e.checkVisibility()
			),
		[sel, title, also] as const
	);

test('Flackern Filmstreifen', async ({ browser }) => {
	test.setTimeout(600_000);
	mkdirSync(OUT, { recursive: true });
	const page = await signedInPage(browser, 'Anna Bild');
	const me = (await call<{ id: string }>(page, 'get', '/v1/me')).id;
	const token = (await call<{ token: string }>(page, 'post', '/v1/invitations')).token;
	const ben = await signedInPage(browser, 'Ben Bild', token);
	const benID = (await call<{ id: string }>(ben, 'get', '/v1/me')).id;
	await ben.context().close();
	const projectID = (await call<{ id: string }>(page, 'post', '/v1/projects', { name: 'Website' })).id;
	await call(page, 'put', `/v1/projects/${projectID}/grants`, { principalType: 'person', principalID: benID, role: 'edit' });
	const prefs = await call<{ revision: number }>(page, 'get', `/v1/me/project-prefs/${projectID}`);
	await call(page, 'patch', `/v1/me/project-prefs/${projectID}`, { revision: prefs.revision, mode: 'management' });
	await page.setViewportSize({ width: 390, height: 844 });
	const task = async (title: string) => (await call<{ id: string }>(page, 'post', '/v1/tasks', { projectID, title })).id;
	const question = async (title: string, prompt: string) => {
		const q = await call<{ id: string }>(page, 'post', `/v1/tasks/${await task(title)}/questions`, { prompt, options: prompt.replace('?', '').split(' oder ') });
		await call(page, 'put', `/v1/questions/${q.id}/assignee`, { assigneeID: me });
	};
	const overview = (section: 'reviews' | 'questions') => async (p: Page) => {
		await p.goto(`/project/${projectID}/overview`);
		await p.getByTestId(`cc-section-${section}`).click();
	};
	const tabCount = (section: string) => async (p: Page) => `Zähler ${(await p.getByTestId(`cc-count-${section}`).textContent().catch(() => null))?.trim() || '0'}`;

	const scenes: Scene[] = [
		{
			id: 'review',
			what: (title) => `Review „${title}“ im Projekt-Überblick freigeben`,
			check: 'Der Eintrag geht einmal weg und kommt nicht wieder; der Zähler am Reiter „Reviews“ sinkt sofort mit.',
			checkBefore: 'Der Eintrag geht weg und taucht nach dem Tippen noch einmal auf (rot „wieder sichtbar“).',
			words: ['weg', 'sichtbar'],
			open: overview('reviews'),
			target: (p, title) => p.getByTestId('cc-reviews').getByTestId('review').filter({ hasText: title }),
			old: (p, title) => onScreen(p, '[data-testid=review]', title),
			act: (row) => row.getByTestId('review-accept').click(),
			reads: /\/v1\/reviews/,
			counter: tabCount('reviews')
		},
		{
			id: 'frage',
			what: (title) => `Frage „${title}“ unter „Für dich → Für mich“ beantworten`,
			check: 'Die Frage geht einmal weg und kommt nicht wieder.',
			checkBefore: 'Die Frage geht weg und taucht nach dem Tippen noch einmal auf (rot „wieder sichtbar“).',
			words: ['weg', 'sichtbar'],
			open: async (p) => {
				await p.goto('/for-you');
				await p.getByTestId('for-you-mine').click();
			},
			target: (p, title) => p.getByTestId('for-me').getByTestId('for-me-card').filter({ hasText: title }),
			old: (p, title) => onScreen(p, '[data-testid=for-me-card]', title),
			act: (c) => c.getByRole('button', { name: /^(Blau|Rot)$/ }).click(),
			reads: /\/v1\/(for-you|me\/for-me|questions)/,
			counter: async (p) => (await p.getByText(/\d+ warten auf dich/).first().textContent().catch(() => null))?.match(/\d+ warten auf dich/)?.[0] ?? '0 warten auf dich'
		},
		{
			id: 'weitergeben',
			what: (title) => `Frage „${title}“ im Projekt-Überblick an Ben weitergeben`,
			check: 'Unter der Frage steht gleich nach dem Tippen „Für Ben Bild“ und springt nicht zu „Anna Bild“ zurück.',
			checkBefore: 'Unter der Frage springt der Name nach dem Tippen zu „Anna Bild“ zurück (rot), erst später steht „Ben Bild“ da.',
			words: ['für Ben', 'für Anna'],
			open: overview('questions'),
			target: (p, title) => p.getByTestId('cc-questions').getByTestId('settle-slot').filter({ hasText: title }),
			old: async (p, title) => !(await onScreen(p, '[data-testid=settle-slot]', title, 'Ben Bild')),
			act: async (item) => {
				await item.getByRole('button', { name: 'Weitergeben', exact: true }).click();
				await item.getByRole('combobox', { name: 'Weitergeben an' }).selectOption({ label: 'Ben Bild' });
			},
			reads: /\/v1\/questions/,
			counter: tabCount('questions')
		}
	];

	for (const scene of scenes) {
		for (const scheme of ['light', 'dark'] as const) {
			const light = scheme === 'light';
			let title: string;
			if (scene.id === 'review') {
				title = light ? 'Impressum prüfen' : 'Kontaktseite prüfen';
				await call(page, 'post', `/v1/tasks/${await task(title)}/review`, { summary: 'Fertig zum Ansehen.', reviewerID: me });
				await call(page, 'post', `/v1/tasks/${await task(`Datenschutz prüfen ${light ? 'A' : 'B'}`)}/review`, { summary: 'Bleibt offen.', reviewerID: me });
			} else {
				title = scene.id === 'frage' ? (light ? 'Blau oder Grün?' : 'Rot oder Gelb?') : light ? 'Klein oder Groß?' : 'Früh oder Spät?';
				await question(`${title} klären`, title);
				await question(`Bleibt ${light ? 'A' : 'B'} ${scene.id}`, light ? 'Eins oder Zwei?' : 'Drei oder Vier?');
			}
			await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
			await page.unrouteAll({ behavior: 'ignoreErrors' });
			await scene.open(page);
			const target = scene.target(page, title);
			await expect(target).toBeVisible();
			await slow(page);
			const started = page.waitForRequest((r) => r.method() === 'GET' && scene.reads.test(r.url()), { timeout: 15_000 });
			await call(page, 'post', '/v1/tasks', { projectID, title: `Woanders ${scene.id} ${scheme}` });
			await started;
			await target.evaluate((el) => el.scrollIntoView({ block: 'center' }));
			const box = (await target.boundingBox())!;
			const frames: { png: string; old: boolean; counter: string }[] = [
				{ png: (await page.screenshot({ type: 'png' })).toString('base64'), old: true, counter: await scene.counter(page) }
			];
			const t0 = Date.now();
			await scene.act(target);
			for (const at of FRAMES_MS) {
				await sleep(Math.max(0, at - (Date.now() - t0)));
				const png = (await page.screenshot({ type: 'png' })).toString('base64');
				frames.push({ png, old: await scene.old(page, title), counter: await scene.counter(page) });
			}
			await page.unrouteAll({ behavior: 'ignoreErrors' });
			const sheet = await browser.newPage({ viewport: { width: (FRAMES_MS.length + 1) * (W + 10) + 40, height: 700 } });
			const label = PHASE === 'vorher' ? 'Vorher (vor dem Fix)' : 'Nachher (mit Fix)';
			const mark = `left:${box.x * SCALE}px;top:${box.y * SCALE}px;width:${box.width * SCALE}px;height:${box.height * SCALE}px`;
			// Frame 0 is the screen before the tap; frame i > 0 is FRAMES_MS[i - 1] after it.
			const caption = (i: number) => {
				const f = frames[i];
				if (i === 0) return `vor dem Tippen · <b>${scene.words[1]}</b><br><span style="color:#52525b">${f.counter}</span>`;
				const back = f.old && i > 1 && !frames[i - 1].old;
				const word = f.old ? (back ? `wieder ${scene.words[1]}` : scene.words[1]) : scene.words[0];
				const bad = f.old && (scene.id === 'weitergeben' || i > 1);
				return `${(FRAMES_MS[i - 1] / 1000).toFixed(1)} s · <b style="color:${back || bad ? '#b91c1c' : '#15803d'}">${word}</b><br><span style="color:#52525b">${f.counter}</span>`;
			};
			await sheet.setContent(`<body style="margin:0;padding:16px;font:15px system-ui;background:#f4f4f5">
				<div style="font-weight:600;margin-bottom:4px">${label}: ${scene.what(title)} (Handy, ${light ? 'hell' : 'dunkel'}). Server langsam, ein Nachladen läuft schon.</div>
				<div style="margin-bottom:10px">Hier prüfen: ${PHASE === 'vorher' ? scene.checkBefore : scene.check} Rot gestrichelt: die Stelle vor dem Tippen.</div>
				<div style="display:flex;gap:10px">${frames
					.map(
						(f, i) =>
							`<figure style="margin:0;width:${W}px"><div style="position:relative"><img src="data:image/png;base64,${f.png}" style="display:block;width:${W}px;border:1px solid #ccc"><div style="position:absolute;${mark};border:2px dashed #dc2626;box-sizing:border-box"></div></div><figcaption style="text-align:center;margin-top:4px">${caption(i)}</figcaption></figure>`
					)
					.join('')}</div></body>`);
			await sheet.screenshot({ path: `${OUT}/${PHASE}-${scene.id}-${light ? 'hell' : 'dunkel'}.png`, fullPage: true });
			await sheet.close();
		}
	}
});

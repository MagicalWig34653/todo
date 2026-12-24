import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type Locator, type Page } from './support/systemprotokolle';

// Needs a fresh backend database (bootstrap happens here). Run on its own:
//   scripts/web-check.sh card-question-first
// Card 0E2FB95E: on the phone an open question stands right under the title, then planning, then notes and attachments;
// a waiting question is yellow, and "low" priority is never louder than P2.
const BOOTSTRAP_TOKEN = process.env.BOOTSTRAP_TOKEN ?? 'dev-bootstrap-only';
const SHOTS = process.env.SHOTS_DIR ?? process.env.E2E_PICTURES ?? join(tmpdir(), 'card-question-first');
const PHONE = { width: 390, height: 844 };
const DESKTOP = { width: 1280, height: 800 };
test.describe.configure({ mode: 'serial' });

let page: Page;
let url = '';
let projectID = '';
const json = { headers: { 'Content-Type': 'application/json' } };

async function post<T>(path: string, data: unknown): Promise<T> {
	const r = await page.request.post(path, { ...json, data });
	expect(r.status(), `${path}: ${await r.text()}`).toBeLessThan(300);
	return (await r.json()) as T;
}
async function put(path: string, data: unknown) {
	const r = await page.request.put(path, { ...json, data });
	expect(r.status(), `${path}: ${await r.text()}`).toBeLessThan(300);
}
const dialog = () => page.getByTestId('card-dialog');
const top = async (l: Locator) => (await l.boundingBox())!.y;
const colourOf = (l: Locator, property: string) => l.evaluate((el, p) => getComputedStyle(el).getPropertyValue(p), property);
/** The computed value of a design token, in the same notation the elements report. */
const token = (name: string) =>
	page.evaluate((n) => {
		const probe = document.body.appendChild(document.createElement('i'));
		probe.style.color = `var(${n})`;
		const value = getComputedStyle(probe).color;
		probe.remove();
		return value;
	}, name);
async function open(size: typeof PHONE, scheme: 'light' | 'dark') {
	await page.setViewportSize(size);
	await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
	await page.goto(url);
	await expect(dialog().getByTestId('question')).toBeVisible();
	await expect(dialog().getByTestId('card-attachments')).toContainText('entwurf.png');
	await expect(dialog().getByTestId('card-latest-note')).toBeVisible();
	await page.evaluate(() => document.fonts.ready);
}

test.beforeAll(async ({ browser }) => {
	test.skip(browser.browserType().name() !== 'chromium', 'passkey needs the Chromium CDP virtual authenticator');
	mkdirSync(SHOTS, { recursive: true });
	page = await (await browser.newContext()).newPage();
	const cdp = await page.context().newCDPSession(page);
	await cdp.send('WebAuthn.enable');
	await cdp.send('WebAuthn.addVirtualAuthenticator', {
		options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true }
	});
	await page.goto('/setup');
	await page.getByLabel('Einrichtungs- oder Einladungscode').fill(BOOTSTRAP_TOKEN);
	await page.getByLabel('Anzeigename').fill('Karten Tester');
	await page.getByRole('button', { name: 'Passkey erstellen' }).click();
	await expect(page.getByTestId('account-menu')).toBeVisible();

	const project = await post<{ id: string }>('/v1/projects', { name: 'Online-Shop' });
	projectID = project.id;
	const task = await post<{ id: string }>('/v1/tasks', {
		projectID,
		title: 'Bestellbestätigung per E-Mail',
		description: 'Nach dem Kauf bekommt die Kundin eine E-Mail mit Artikeln, Summe und Lieferzeit.'
	});
	await put(`/v1/planning/tasks/${task.id}`, { dueAt: '2027-01-12T15:00:00Z', plannedAt: null, priority: 1, recurrence: null, reminders: [] });
	await post(`/v1/tasks/${task.id}/claim`, { agentName: 'Claude Code' });
	await post(`/v1/tasks/${task.id}/progress-notes`, { note: 'Vorlage der E-Mail steht, Versand ist noch offen.', percent: 40 });
	const body = readFileSync(new URL('../static/icon-192.png', import.meta.url));
	const cap = await post<{ attachmentID: string; uploadURL: string; token: string }>('/v1/attachments/begin', {
		taskID: task.id, filename: 'bestellmail-entwurf.png', role: 'reference', mediaType: 'image/png', size: body.length, checksum: createHash('sha256').update(body).digest('hex')
	});
	await page.evaluate(async ({ cap, bytes }) => {
		await fetch(cap.uploadURL, { method: 'PUT', credentials: 'omit', headers: { 'Content-Type': 'application/octet-stream', Authorization: `Bearer ${cap.token}` }, body: new Uint8Array(bytes) });
	}, { cap, bytes: Array.from(body) });
	await post(`/v1/attachments/${cap.attachmentID}/complete`, {});
	await post(`/v1/tasks/${task.id}/questions`, {
		prompt: 'Soll die Rechnung als PDF an der E-Mail hängen?',
		options: ['Ja, als PDF anhängen', 'Nein, nur ein Link'],
		blocking: true,
		agentName: 'Claude Code'
	});
	url = `/project/${projectID}/list?card=task:${task.id}`;
});
test.afterAll(async () => {
	await page?.context().close();
});

test('pictures: phone and desktop, light and dark', async () => {
	for (const scheme of ['light', 'dark'] as const) {
		for (const [name, size] of [['phone', PHONE], ['desktop', DESKTOP]] as const) {
			await open(size, scheme);
			await page.screenshot({ path: `${SHOTS}/${name}-${scheme}.png` });
		}
	}
});

test('phone: the question is right under the title and can be answered without scrolling', async () => {
	await open(PHONE, 'light');
	const question = dialog().getByTestId('question');
	const order = [
		dialog().getByTestId('card-title-row'),
		question,
		dialog().getByTestId('planning-side'),
		dialog().getByTestId('card-latest-note')
	];
	const tops = await Promise.all(order.map(top));
	expect(tops, 'title, question, planning, notes').toEqual([...tops].sort((a, b) => a - b));
	expect(await top(dialog().getByTestId('planning-side'))).toBeLessThan(await top(dialog().getByTestId('card-attachments')));
	for (const control of await question.getByTestId('question-option').all()) await expect(control).toBeInViewport({ ratio: 1 });
	await expect(question.getByTestId('question-answer')).toBeInViewport({ ratio: 1 });
});

test('a waiting question is yellow, not accent coloured, in light and dark', async () => {
	for (const scheme of ['light', 'dark'] as const) {
		await open(PHONE, scheme);
		const question = dialog().getByTestId('question');
		const signal = await token('--signal');
		expect(await colourOf(question, 'outline-style'), `${scheme}: the card has a ring`).toBe('solid');
		expect(await colourOf(question, 'outline-color'), `${scheme}: ring of the card`).toBe(signal);
		const status = question.locator('[data-slot="status"][data-state-name="waiting"]');
		expect(await colourOf(status, 'background-color'), `${scheme}: status`).toBe(signal);
		const handover = question.getByTestId('handover').getByRole('button');
		expect(await colourOf(handover, 'color'), `${scheme}: handover is no accent`).toBe(await token('--text'));
	}
});

test('"low" priority takes no accent and is not louder than P2', async () => {
	for (const scheme of ['light', 'dark'] as const) {
		await open(DESKTOP, scheme);
		const flag = dialog().getByTestId('side-priority').locator('svg.lucide-flag');
		expect(await colourOf(flag, 'color'), scheme).toBe(await token('--muted-foreground'));
	}
});

test('answering on the phone', async () => {
	await open(PHONE, 'light');
	await dialog().getByTestId('question-option').first().click();
	await expect(dialog().getByTestId('card-answer').or(dialog().getByTestId('question'))).toBeVisible();
	await expect(dialog().getByTestId('question')).toHaveCount(0);
});

/** A fresh task with open questions; returns the address of the question view of each one. */
async function askOn(title: string, ...prompts: string[]) {
	const task = await post<{ id: string }>('/v1/tasks', { projectID, title });
	const urls: string[] = [];
	for (const prompt of prompts) {
		const q = await post<{ id: string }>(`/v1/tasks/${task.id}/questions`, { prompt, options: ['Ja', 'Nein'], agentName: 'Claude Code' });
		urls.push(`/project/${projectID}/list?card=question:${q.id}`);
	}
	return urls;
}
/** The answered block as the server has it: only that one carries the conversation of the question. */
const answered = () => dialog().getByTestId('card-answer').filter({ has: page.getByTestId('card-conversation') });
/** Distance to the title, so that scrolling to the button does not count as movement. */
const belowTitle = async (l: Locator) => (await top(l)) - (await top(dialog().getByTestId('card-title-static')));

test('question view: the answer stays where the question stood, also for the second of two', async () => {
	for (const size of [PHONE, DESKTOP]) {
		const [, second] = await askOn(`Versand ${size.width}`, 'Versand mit DHL?', 'Auch nach Österreich liefern?');
		await page.setViewportSize(size);
		await page.goto(second);
		const own = dialog().getByTestId('question').filter({ hasText: 'Österreich' });
		await expect(dialog().getByTestId('card-conversation')).toHaveCount(3);
		const before = await belowTitle(own);
		await own.getByTestId('question-option').first().click();
		await expect(answered()).toBeVisible();
		expect(Math.abs((await belowTitle(answered())) - before), `${size.width}px: moved`).toBeLessThanOrEqual(2);
		expect(await top(answered())).toBeLessThan(await top(dialog().getByTestId('card-tabarea')));
	}
});

test('pictures: question view before and after the answer', async () => {
	for (const scheme of ['light', 'dark'] as const) {
		for (const [name, size] of [['phone', PHONE], ['desktop', DESKTOP]] as const) {
			const [view] = await askOn('Lieferzeit im Shop anzeigen', 'Soll die Lieferzeit schon im Warenkorb stehen?');
			await page.setViewportSize(size);
			await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
			await page.goto(view);
			await expect(dialog().getByTestId('card-conversation')).toHaveCount(2);
			await page.screenshot({ path: `${SHOTS}/${name}-${scheme}-question-before.png` });
			await dialog().getByTestId('question-option').first().click();
			await expect(answered()).toBeVisible();
			await page.waitForTimeout(2000);
			await page.screenshot({ path: `${SHOTS}/${name}-${scheme}-question-after.png` });
		}
	}
});

import { expect, test, type Page } from './support/systemprotokolle';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { waitingTotal } from './support/nowLine';
import { waitForStableVisuals } from './support/visuals';

// Tab "Chat" of a project (card 1E22D7E9, concept 10.3). Needs a fresh backend database (bootstrap happens here); run on its own:
//   E2E_BASE_URL=... npx playwright test e2e/project-chat.spec.ts --project=chromium
// Two accounts: A (owner) and B (guest, role changed step by step).
const BOOTSTRAP_TOKEN = process.env.BOOTSTRAP_TOKEN ?? 'dev-bootstrap-only';

test.describe.configure({ mode: 'serial' });
let a: Page;
let b: Page;
let bID = '';
let projectID = '';
let taskID = '';

async function virtualAuthenticator(page: Page) {
	const cdp = await page.context().newCDPSession(page);
	await cdp.send('WebAuthn.enable');
	await cdp.send('WebAuthn.addVirtualAuthenticator', {
		options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true }
	});
}
async function api(page: Page, method: 'post' | 'put' | 'get' | 'patch' | 'delete', url: string, data?: unknown) {
	const res = await page.request[method](url, method === 'get' ? undefined : { ...(method === 'delete' ? {} : { data: data ?? {} }), headers: { 'Content-Type': 'application/json' } });
	expect(res.ok(), `${method} ${url}: ${await res.text()}`).toBeTruthy();
	return res.status() === 204 ? null : res.json();
}
const grant = (role: 'read' | 'comment' | 'edit') => api(a, 'put', `/v1/projects/${projectID}/grants`, { principalType: 'person', principalID: bID, role });
const chat = (p: Page) => p.getByTestId('project-chat');
async function openChatTab(p: Page) {
	await p.goto(`/project/${projectID}/chat`);
	await expect(chat(p)).toBeVisible();
}
async function send(p: Page, text: string) {
	await p.getByTestId('chat-input').fill(text);
	await p.getByTestId('chat-input').press('Enter');
}
// The project chat row may quote a card title in its last message, so card rows are the ones without the words "Projekt-Chat".
const thread = (p: Page, name: string | RegExp) =>
	name === 'Projekt-Chat' ? p.getByTestId('chat-thread').filter({ hasText: name }) : p.getByTestId('chat-thread').filter({ hasText: name }).filter({ hasNotText: 'Projekt-Chat' });

test.beforeAll(async ({ browser }) => {
	test.skip(browser.browserType().name() !== 'chromium', 'passkey needs the Chromium CDP virtual authenticator');
	a = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
	await virtualAuthenticator(a);
	await a.goto('/setup');
	await a.getByLabel('Einrichtungs- oder Einladungscode').fill(BOOTSTRAP_TOKEN);
	await a.getByLabel('Anzeigename').fill('Anna Eigentum');
	await a.getByRole('button', { name: 'Passkey erstellen' }).click();
	await expect(a.getByTestId('account-menu')).toBeVisible();

	const { token } = (await api(a, 'post', '/v1/invitations')) as { token: string };
	b = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
	await virtualAuthenticator(b);
	await b.goto(`/setup?token=${token}`);
	await b.getByLabel('Anzeigename').fill('Ben Gast');
	await b.getByRole('button', { name: 'Passkey erstellen' }).click();
	await expect(b.getByTestId('account-menu')).toBeVisible();
	bID = ((await (await b.request.get('/v1/me')).json()) as { id: string }).id;

	projectID = ((await api(a, 'post', '/v1/projects', { name: 'Chatraum' })) as { id: string }).id;
	taskID = ((await api(a, 'post', '/v1/tasks', { projectID, title: 'Deploy prüfen' })) as { id: string }).id;
	await grant('edit');
});
test.afterAll(async () => {
	await a?.context().close();
	await b?.context().close();
});

test('the tab Chat is there in classic mode, the old header button is gone', async () => {
	await a.goto(`/project/${projectID}`);
	await expect(a.getByTestId('project-tab-chat')).toBeVisible();
	const order = await a.getByRole('tab').allTextContents();
	expect(order.map((x) => x.trim()).filter(Boolean).slice(0, 2).concat(order.at(-1)?.trim() ?? '')).toEqual(['Aufgaben', 'Chat', 'Deploy']);
	await expect(a.getByTestId('project-comments-open')).toHaveCount(0);
	await a.getByTestId('project-tab-chat').click();
	await expect(a).toHaveURL(new RegExp(`/project/${projectID}/chat$`));
	await expect(a.getByTestId('chat-empty')).toContainText('Noch keine Nachrichten in diesem Projekt');
});

test('old comment addresses lead to the tab', async () => {
	for (const old of ['comments', 'kommentare']) {
		await a.goto(`/project/${projectID}/${old}`);
		await expect(a).toHaveURL(new RegExp(`/project/${projectID}/chat$`));
		await expect(chat(a)).toBeVisible();
	}
});

test('send and read in the project chat', async () => {
	await openChatTab(a);
	await send(a, 'Hallo Team');
	const msg = a.getByTestId('chat-message').filter({ hasText: 'Hallo Team' });
	await expect(msg).toBeVisible();
	await expect(msg.getByTestId('chat-author')).toContainText('Du');
	await expect(a.getByTestId('chat-sent')).toContainText('Gesendet');
	await expect(thread(a, 'Projekt-Chat')).toContainText('Du: Hallo Team');
	// Shift+Enter makes a new line instead of sending.
	await a.getByTestId('chat-input').fill('Zeile 1');
	await a.getByTestId('chat-input').press('Shift+Enter');
	await a.getByTestId('chat-input').type('Zeile 2');
	await expect(a.getByTestId('chat-message')).toHaveCount(1);
	await a.getByTestId('chat-input').press('Enter');
	await expect(a.getByTestId('chat-message')).toHaveCount(2);
});

test('read state: B sees "2 neu" in the sidebar, opens the chat, the number goes', async () => {
	await b.goto('/');
	const row = b.getByTestId('project-chat-new');
	await expect(row).toHaveAttribute('data-count', '2');
	await expect(row).toContainText('2 neu');
	await b.getByRole('button', { name: /^Chatraum/ }).first().click();
	await b.getByTestId('project-tab-chat').click();
	await expect(b.getByTestId('chat-message')).toHaveCount(2);
	await expect(b.getByTestId('project-chat-new')).toHaveCount(0);
	await expect(b.getByTestId('project-chat-tab-new')).toHaveCount(0);
});

test('card conversation: write at the card, appears for the other side', async () => {
	await openChatTab(a);
	await send(a, 'Gespräch am Anfang');
	// The card conversation appears in the list once a comment hangs on the card.
	await api(a, 'post', `/v1/tasks/${taskID}/comments`, { body: 'Bitte Deploy ansehen' });
	await a.reload();
	await thread(a, 'Deploy prüfen').click();
	await expect(a.getByTestId('chat-title')).toHaveText('Deploy prüfen');
	await expect(a.getByTestId('chat-open-card')).toBeVisible();
	await send(a, 'Ich schaue morgen');
	await expect(a.getByTestId('chat-message').filter({ hasText: 'Ich schaue morgen' })).toBeVisible();
	await expect(a.getByTestId('chat-sent')).toContainText('Der Agent liest das bei seinem nächsten Schritt.');
	await a.getByTestId('chat-open-card').click();
	await expect(a).toHaveURL(new RegExp(`card=task:${taskID}`));
});

test('# reference becomes a chip that opens the card', async () => {
	await openChatTab(a);
	await thread(a, 'Projekt-Chat').click();
	const field = a.getByTestId('chat-input');
	await field.fill('Siehe #Dep');
	await expect(a.getByTestId('chat-picker')).toContainText('Deploy prüfen');
	await field.press('Enter');
	await expect(field).toHaveValue(new RegExp(`#\\[Deploy prüfen\\]\\(task:${taskID}\\) `));
	await field.press('Enter');
	const chip = a.getByTestId('chat-chip-card').first();
	await expect(chip).toHaveText('#Deploy prüfen');
	await expect(a.getByTestId('chat-body').last()).not.toContainText(taskID);
	await chip.click();
	await expect(a).toHaveURL(new RegExp(`card=task:${taskID}`));
});

test('roles: read, comment, edit', async () => {
	await grant('read');
	await openChatTab(b);
	await expect(b.getByTestId('chat-hint')).toHaveText('Du kannst hier mitlesen. Zum Schreiben brauchst du die Rolle ‚Bearbeiten‘.');
	await expect(b.getByTestId('chat-input')).toHaveCount(0);
	await expect(thread(b, 'Projekt-Chat').getByTestId('chat-thread-readonly')).toBeVisible();
	await thread(b, 'Deploy prüfen').click();
	await expect(b.getByTestId('chat-hint')).toHaveText('Du kannst hier mitlesen. Zum Schreiben an Karten brauchst du die Rolle ‚Kommentieren‘.');
	await expect(b.getByTestId('chat-input')).toHaveCount(0);

	await grant('comment');
	await openChatTab(b);
	await expect(b.getByTestId('chat-hint')).toContainText('Im Projekt-Chat liest du mit. Hier schreibt, wer die Rolle ‚Bearbeiten‘ hat.');
	await expect(b.getByTestId('chat-input')).toHaveCount(0);
	await expect(thread(b, 'Projekt-Chat').getByTestId('chat-thread-readonly')).toBeVisible();
	await thread(b, 'Deploy prüfen').click();
	await expect(b.getByTestId('chat-hint')).toHaveCount(0);
	await expect(b.getByTestId('chat-input')).toBeVisible();
	await expect(thread(b, 'Deploy prüfen').getByTestId('chat-thread-readonly')).toHaveCount(0);

	await grant('edit');
	await openChatTab(b);
	await expect(b.getByTestId('chat-input')).toBeVisible();
	await expect(b.getByTestId('chat-hint')).toHaveCount(0);
	await send(b, 'Danke, passt');
	await expect(b.getByTestId('chat-message').filter({ hasText: 'Danke, passt' })).toBeVisible();
});

test('the chip in the project header stays at the chat tab and keeps its choice per project', async () => {
	await openChatTab(a);
	// One place only: the chat tab has no second copy of the choice (Abnahme B6).
	await expect(a.getByTestId('chat-notify-details')).toHaveCount(0);
	await expect(a.getByTestId('project-notify-open')).toContainText('Mitteilungen: Wie Konto');
	await a.getByTestId('project-notify-open').click();
	await expect(a.getByTestId('notify-status')).toContainText('wie bei deinem Konto');
	await a.getByTestId('notify-mode-mine').check();
	await expect(a.getByTestId('notify-status')).toContainText('Eigene Wahl');
	await a.keyboard.press('Escape');
	await expect(a.getByTestId('project-notify-open')).toContainText('Mitteilungen: Nur was mich betrifft');
	await a.reload();
	await a.getByTestId('project-notify-open').click();
	await expect(a.getByTestId('notify-mode-mine')).toBeChecked();
	await a.keyboard.press('Escape');
	// Per project: another project of the same person keeps the account setting.
	const otherID = ((await api(a, 'post', '/v1/projects', { name: 'Zweitraum' })) as { id: string }).id;
	await a.goto(`/project/${otherID}/chat`);
	await expect(a.getByTestId('project-notify-open')).toContainText('Mitteilungen: Wie Konto');
	// Back to the account setting for the following steps.
	await openChatTab(a);
	await a.getByTestId('project-notify-open').click();
	await a.getByTestId('notify-reset').click();
	await expect(a.getByTestId('notify-status')).toContainText('wie bei deinem Konto');
	await a.keyboard.press('Escape');
});

test('message header has a blank before the dot, the project chat names who reads along (B8, B9)', async () => {
	await openChatTab(a);
	await expect(a.getByTestId('chat-author').first()).toHaveText(/^Du · (Heute|Gestern|[A-Z][a-z]\.)/);
	await expect(a.getByTestId('chat-conversation').getByText(/^Alle \d+ Personen mit Zugriff lesen mit$/)).toBeVisible();
});

test('question head: "deine" only for the addressed person, a person asking is no agent (B1, B2)', async () => {
	// Anna (a person) asks at the card. Nobody is addressed yet: Ben reads "eine Entscheidung".
	const asked = await api(a, 'post', `/v1/tasks/${taskID}/questions`, { prompt: 'Welche Reihenfolge nehmen wir?', options: ['Zuerst Server', 'Zuerst App'] });
	await openChatTab(b);
	await thread(b, 'Deploy prüfen').click();
	const head = b.getByTestId('chat-question').filter({ hasText: 'Welche Reihenfolge' }).locator('p').first();
	await expect(head).toHaveText('Rückfrage von Anna Eigentum · wartet auf eine Entscheidung');
	await expect(b.getByTestId('chat-conversation')).not.toContainText('(Agent)');
	// The card is handed to Ben: now the question is his.
	await api(a, 'put', `/v1/questions/${asked.id}/assignee`, { assigneeID: bID });
	await b.reload();
	await thread(b, 'Deploy prüfen').click();
	await expect(b.getByTestId('chat-question').filter({ hasText: 'Welche Reihenfolge' }).locator('p').first()).toHaveText('Rückfrage von Anna Eigentum · wartet auf deine Entscheidung');
	// Anna herself is not addressed.
	await openChatTab(a);
	await thread(a, 'Deploy prüfen').click();
	await expect(a.getByTestId('chat-question').filter({ hasText: 'Welche Reihenfolge' }).locator('p').first()).toHaveText('Rückfrage von Anna Eigentum · wartet auf eine Entscheidung');
});

test('event lines in the project chat and "Karte ohne Zugriff" for a card of a foreign project (B4)', async () => {
	await api(a, 'post', `/v1/tasks/${taskID}/review`, { summary: 'Bitte ansehen' });
	const secret = ((await api(a, 'post', '/v1/projects', { name: 'Verschlusssache' })) as { id: string }).id;
	const hidden = ((await api(a, 'post', '/v1/tasks', { projectID: secret, title: 'Geheime Karte' })) as { id: string }).id;
	await api(a, 'post', `/v1/projects/${projectID}/comments`, { body: `Siehe #[Geheime Karte](task:${hidden}) und #[Deploy prüfen](task:${taskID})` });
	await openChatTab(b);
	await thread(b, 'Projekt-Chat').click();
	await expect(b.getByTestId('chat-event').filter({ hasText: 'hat ein Review angefragt: #Deploy prüfen' })).toBeVisible();
	await expect(b.getByTestId('chat-event').filter({ hasText: 'hat eine Rückfrage gestellt: #Deploy prüfen' })).toBeVisible();
	await expect(b.getByTestId('chat-chip-denied')).toHaveText('Karte ohne Zugriff');
	await expect(b.getByTestId('chat-conversation')).not.toContainText('Geheime Karte');
	await expect(b.getByTestId('chat-chip-card').filter({ hasText: 'Deploy prüfen' }).first()).toBeVisible();
	// The owner may read it: a normal chip.
	await openChatTab(a);
	await thread(a, 'Projekt-Chat').click();
	await expect(a.getByTestId('chat-chip-card').filter({ hasText: 'Geheime Karte' })).toBeVisible();
	await expect(a.getByTestId('chat-chip-denied')).toHaveCount(0);
});

test('a done card gets one done line after take over, review and accept (6CE66748)', async () => {
	const project = ((await api(a, 'post', '/v1/projects', { name: 'Umzug' })) as { id: string }).id;
	const card = ((await api(a, 'post', '/v1/tasks', { projectID: project, title: 'Kartons packen' })) as { id: string }).id;
	await api(a, 'post', `/v1/projects/${project}/comments`, { body: 'Heute packen wir die Kartons für den Umzug.' });
	// Event times have second precision: keep the steps apart, as they are in real use.
	await api(a, 'post', `/v1/tasks/${card}/claim`, {});
	await a.waitForTimeout(1100);
	await api(a, 'post', `/v1/tasks/${card}/review`, { summary: 'Bitte ansehen' });
	await a.waitForTimeout(1100);
	await api(a, 'post', `/v1/tasks/${card}/review/decision`, { decision: 'accept' });
	const out = resolve(dirname(fileURLToPath(import.meta.url)), '../../docs/screenshots/6ce66748-done-line');
	mkdirSync(out, { recursive: true });
	for (const [device, width, height] of [['desktop', 1280, 900], ['handy', 390, 844]] as const) {
		await a.setViewportSize({ width, height });
		await a.goto(`/project/${project}/chat`);
		// The phone shows the list first.
		if (width < 600) await thread(a, 'Projekt-Chat').click();
		await expect(a.getByTestId('chat-event').filter({ hasText: 'hat ein Review angefragt' })).toBeVisible();
		await expect(a.getByTestId('chat-event').filter({ hasText: 'hat die Karte erledigt: #Kartons packen' })).toHaveCount(1);
		for (const [scheme, name] of [['light', 'hell'], ['dark', 'dunkel']] as const) {
			await a.emulateMedia({ colorScheme: scheme });
			await waitForStableVisuals(a);
			await a.screenshot({ path: `${out}/eine-erledigt-zeile-${device}-${name}.png` });
		}
	}
	await a.setViewportSize({ width: 1280, height: 900 });
	await a.emulateMedia({ colorScheme: 'light' });
});

/** The number at "Für dich" (sidebar, phone tab bar) as the owner sees it after a reload; 0 when there is no mark. */
async function forYouNumber(p: Page): Promise<number> {
	const badgeInputs = Promise.all([
		p.waitForResponse((r) => new URL(r.url()).pathname === '/v1/me/chat/unread'),
		p.waitForResponse((r) => new URL(r.url()).pathname === '/v1/command-center')
	]);
	await p.reload();
	await Promise.all((await badgeInputs).map((r) => r.finished()));
	await expect(p.getByRole('main')).toBeVisible();
	const mark = p.getByTestId(/^(nav-mark-forYou|tab-attention)$/).first();
	await waitForStableVisuals(p);
	return (await mark.count()) === 0 ? 0 : Number(((await mark.innerText()).match(/\d+/) ?? ['0'])[0]);
}

/** The total in "Jetzt · n warten auf dich" (or "1 Frage und 2 Reviews warten auf dich") on the open page "Für dich"; 0 when the line is absent. */
async function nowLineNumber(p: Page): Promise<number> {
	const line = p.getByTestId('now-entry-waiting');
	return (await line.count()) === 0 ? 0 : waitingTotal(await line.innerText());
}
/** R4: mark (sidebar / tab bar) and the "Jetzt" line of the open page show one number. */
async function markNumber(p: Page): Promise<number> {
	const mark = p.getByTestId(/^(nav-mark-forYou|tab-attention)$/).first();
	return (await mark.count()) === 0 ? 0 : Number(((await mark.innerText()).match(/\d+/) ?? ['0'])[0]);
}

test('a blocked role has a way forward: "Rolle anfragen" (B3)', async () => {
	await grant('read');
	const before = await forYouNumber(a);
	await openChatTab(b);
	await expect(b.getByTestId('chat-role-request')).toHaveText('Rolle ‚Bearbeiten‘ anfragen');
	await thread(b, 'Deploy prüfen').click();
	await expect(b.getByTestId('chat-role-request')).toHaveText('Rolle ‚Kommentieren‘ anfragen');
	await b.getByTestId('chat-role-request').click();
	await expect(b.getByTestId('chat-role-asked')).toContainText('Angefragt: Rolle ‚Kommentieren‘');
	await b.reload();
	await thread(b, 'Deploy prüfen').click();
	await expect(b.getByTestId('chat-role-asked')).toBeVisible();
	await thread(b, 'Projekt-Chat').click();
	// N5: a reader sees the same head as the owner.
	await expect(b.getByTestId('chat-conversation').getByText(/^Alle \d+ Personen mit Zugriff lesen mit$/)).toBeVisible();
	await b.getByTestId('chat-role-request').click();
	await expect(b.getByTestId('chat-role-asked')).toContainText('Rolle ‚Bearbeiten‘');
	// The owner sees who asked in the project activity.
	const feed = (await api(a, 'get', `/v1/activity?projectID=${projectID}`)) as { items: { kind: string; actorID: string }[] };
	expect(feed.items.some((i) => i.kind === 'role.requested' && i.actorID.toLowerCase() === bID.toLowerCase())).toBeTruthy();
	// R1: the open request counts at "Für dich" (sidebar / tab bar) and in "n warten auf dich", not only inside the list.
	await expect.poll(() => forYouNumber(a), { message: 'number at "Für dich" with an open role request' }).toBeGreaterThan(before);
	const counted = await forYouNumber(a);
	expect(counted).toBe(before + 1);
	// N1: the owner finds the request under "Für dich" in words and grants the role with one click.
	await a.goto('/for-you');
	const ask = a.getByTestId('role-ask').filter({ hasText: 'Ben Gast bittet um die Rolle ‚Bearbeiten‘' });
	await expect(ask).toBeVisible();
	await expect(ask).toContainText('in Chatraum');
	// R4: with the open request the mark and "Jetzt · n warten auf dich" on the same page show the same number.
	await expect.poll(() => nowLineNumber(a), { message: 'Jetzt line counts the open request' }).toBe(counted);
	expect(await markNumber(a)).toBe(counted);
	await ask.getByTestId('role-ask-grant').click();
	await expect(a.getByTestId('role-ask')).toHaveCount(0);
	// Granted: one less than with the open request (other numbers, e.g. read chats, may have moved in between).
	await expect.poll(() => forYouNumber(a), { message: 'granted: the request no longer counts' }).toBeLessThan(counted);
	await a.goto('/for-you');
	await expect.poll(async () => (await nowLineNumber(a)) === (await markNumber(a)), { message: 'after the grant mark and Jetzt line agree' }).toBe(true);
	const after = (await api(b, 'get', `/v1/projects/${projectID}/chat/role-request`)) as { role?: string | null };
	expect(after.role ?? null).toBeNull();
	// Granted: the button is gone and writing works.
	await openChatTab(b);
	await expect(b.getByTestId('chat-role-request')).toHaveCount(0);
	await expect(b.getByTestId('chat-input')).toBeVisible();
});

test('phone: list first, tap opens the conversation, back leads to the list', async () => {
	await b.setViewportSize({ width: 390, height: 800 });
	try {
		await openChatTab(b);
		await expect(b.getByTestId('chat-thread').first()).toBeVisible();
		await expect(b.getByTestId('chat-conversation')).toHaveCount(0);
		await thread(b, 'Projekt-Chat').click();
		await expect(b.getByTestId('chat-conversation')).toBeVisible();
		await b.getByTestId('chat-back').click();
		await expect(b.getByTestId('chat-conversation')).toHaveCount(0);
		await thread(b, 'Projekt-Chat').click();
		await b.goBack();
		await expect(b.getByTestId('chat-conversation')).toHaveCount(0);
	} finally {
		await b.setViewportSize({ width: 1280, height: 900 });
	}
});

// Pictures for the acceptance (card 1E22D7E9, Nachforderung f-5270e5cd): real screens in a fresh project with realistic content
// (every message exists once, B6), 390 and 1280 px wide, light and dark, including the states: counters, "Nur neue", pickers, empty,
// loading, send error, no connection, roles with the request button.
const SHOTS = resolve(dirname(fileURLToPath(import.meta.url)), '../../docs/screenshots/1e22d7e9-nachbesserung');
test('pictures: tab Chat in all states', async () => {
	test.setTimeout(900_000);
	mkdirSync(SHOTS, { recursive: true });
	const grantIn = (pid: string, role: 'read' | 'comment' | 'edit') => api(a, 'put', `/v1/projects/${pid}/grants`, { principalType: 'person', principalID: bID, role });
	const fresh = async (name: string, role: 'read' | 'comment' | 'edit' = 'edit') => {
		const pid = ((await api(a, 'post', '/v1/projects', { name })) as { id: string }).id;
		await grantIn(pid, role);
		return pid;
	};
	const garden = await fresh('Gartenfest');
	const card = ((await api(a, 'post', '/v1/tasks', { projectID: garden, title: 'Einladungen verschicken' })) as { id: string }).id;
	const second = ((await api(a, 'post', '/v1/tasks', { projectID: garden, title: 'Getränke bestellen' })) as { id: string }).id;
	const empty = await fresh('Leerraum');
	const question = (await api(a, 'post', `/v1/tasks/${card}/questions`, { prompt: 'Soll ich die Einladungen per Post oder per Mail schicken?', options: ['Per Post', 'Per Mail'] })) as { id: string };
	// A card of a project Ben may not read, mentioned in the project chat: "Karte ohne Zugriff".
	const secret = ((await api(a, 'post', '/v1/projects', { name: 'Vorstandssitzung' })) as { id: string }).id;
	const hidden = ((await api(a, 'post', '/v1/tasks', { projectID: secret, title: 'Kassenprüfung' })) as { id: string }).id;
	await api(a, 'post', `/v1/tasks/${second}/review`, { summary: 'Liste der Getränke ist fertig' });
	await api(a, 'post', `/v1/projects/${garden}/comments`, { body: 'Guten Morgen! Das Fest steht, wir treffen uns am Samstag um 15 Uhr.' });
	await api(a, 'post', `/v1/projects/${garden}/comments`, { body: `Zum Kassenstand siehe #[Kassenprüfung](task:${hidden}) und zur Einladung #[Einladungen verschicken](task:${card}).` });
	await api(a, 'post', `/v1/tasks/${card}/comments`, { body: `Bitte bis Mittwoch prüfen, @[Ben Gast](user:${bID}) danke.` });
	await api(a, 'post', `/v1/tasks/${second}/comments`, { body: 'Die Liste liegt im Anhang.' });

	const names = ['Vereinsfeier', 'Umzug', 'Schulfest', 'Urlaubsplanung', 'Renovierung', 'Flohmarkt', 'Wandertag', 'Nachbarschaftsfest'];
	let round = 0;
	const sizes = [{ n: 'desktop', w: 1280, h: 900 }, { n: 'handy', w: 390, h: 844 }];
	const shot = async (p: Page, name: string, scheme: 'light' | 'dark', size: { n: string; w: number; h: number }) => {
		await p.emulateMedia({ colorScheme: scheme });
		await waitForStableVisuals(p);
		await p.screenshot({ path: `${SHOTS}/${name}-${size.n}-${scheme === 'light' ? 'hell' : 'dunkel'}.png` });
	};
	/** The message that holds `inner` with some room around it: its own picture, not a second copy of the whole page (R3). */
	const shotMessage = async (p: Page, inner: string, name: string, scheme: 'light' | 'dark', size: { n: string; w: number; h: number }) => {
		await p.emulateMedia({ colorScheme: scheme });
		const msg = p.getByTestId('chat-message').filter({ has: p.getByTestId(inner) }).first();
		await msg.scrollIntoViewIfNeeded();
		await waitForStableVisuals(p);
		const box = (await msg.boundingBox())!;
		// R6: room at the sides and above only; below the message the next row starts closer than 16 px, so it must not be cut in half.
		const x = Math.max(0, box.x - 16), y = Math.max(0, box.y - 8);
		await p.screenshot({ path: `${SHOTS}/${name}-${size.n}-${scheme === 'light' ? 'hell' : 'dunkel'}.png`, clip: { x, y, width: Math.min(size.w - x, box.width + 32), height: Math.min(size.h - y, box.height + 8 + 2) } });
	};
	const open = async (p: Page, pid: string) => {
		await p.goto(`/project/${pid}/chat`);
		await expect(chat(p)).toBeVisible();
		await expect(p.getByTestId('chat-thread').first()).toBeVisible();
	};
	for (const scheme of ['light', 'dark'] as const) {
		for (const size of sizes) {
			const phone = size.n === 'handy';
			for (const p of [a, b]) await p.setViewportSize({ width: size.w, height: size.h });
			await a.emulateMedia({ colorScheme: scheme });
			await b.emulateMedia({ colorScheme: scheme });

			// B has not read anything yet: counters at the tab, at the conversation, in the sidebar and in "Für dich".
			await b.goto('/for-you');
			await expect(b.getByTestId('chat-for-you')).toBeVisible();
			await shot(b, 'fuer-dich-summe-und-neue-nachrichten', scheme, size);
			await b.goto('/projects');
			await expect(b.getByTestId('project-chat-new').first()).toBeVisible();
			await expect.poll(() => b.getByTestId('project-name').evaluateAll((els) => els.filter((e) => e.scrollWidth > e.clientWidth).map((e) => e.textContent)), { message: 'no project name is cut in the shared rows' }).toEqual([]);
			await shot(b, 'projektliste-geteilt-lesbar', scheme, size);
			await open(b, garden);
			await expect(b.getByTestId('project-chat-tab-new')).toBeVisible();
			await expect(b.getByTestId('chat-thread-new').first()).toBeVisible();
			await shot(b, 'zaehler-am-reiter-und-gespraechen', scheme, size);
			await b.getByRole('button', { name: 'Ungelesen', exact: true }).click();
			await shot(b, 'nur-neue', scheme, size);
			await b.getByRole('button', { name: 'Alle', exact: true }).click();

			// Owner: project chat with event lines, card conversation with the question, pickers.
			await open(a, garden);
			await thread(a, 'Projekt-Chat').click();
			await expect(a.getByTestId('chat-event').first()).toBeVisible();
			await shot(a, 'projekt-chat-ereigniszeilen', scheme, size);
			await a.getByTestId('chat-input').fill('Siehe #Einl');
			await expect(a.getByTestId('chat-picker')).toBeVisible();
			await shot(a, 'kartensuche-offen', scheme, size);
			await a.getByTestId('chat-input').fill('Danke @Be');
			await expect(a.getByTestId('chat-picker')).toContainText('Ben Gast');
			await shot(a, 'at-wahl-offen', scheme, size);
			await a.getByTestId('chat-input').fill('');
			if (phone) await a.getByTestId('chat-back').click();
			await thread(a, 'Einladungen verschicken').click();
			await expect(a.getByTestId('chat-question')).toBeVisible();
			await shot(a, 'kartengespraech-rueckfrage', scheme, size);

			// Roles of B: asking for the role at the project chat and at the card.
			for (const role of ['read', 'comment'] as const) {
				await grantIn(garden, role);
				await open(b, garden);
				await thread(b, 'Projekt-Chat').click();
				await expect(b.getByTestId('chat-role-request')).toBeVisible();
				await shot(b, `rolle-${role === 'read' ? 'lesen' : 'kommentieren'}-projekt-chat`, scheme, size);
				if (role === 'read') {
					await expect(b.getByTestId('chat-chip-denied').first()).toBeVisible();
					await shotMessage(b, 'chat-chip-denied', 'karte-ohne-zugriff', scheme, size);
				}
				if (phone) await b.getByTestId('chat-back').click();
				await thread(b, 'Einladungen verschicken').click();
				if (role === 'read') {
					await expect(b.getByTestId('chat-role-request')).toHaveText('Rolle ‚Kommentieren‘ anfragen');
					await expect(b.getByTestId('chat-question')).toBeVisible();
					await shot(b, 'rolle-lesen-kartengespraech-rueckfrage', scheme, size);
					// Asked: the sentence after the click, and what the owner sees under "Für dich".
					await b.getByTestId('chat-role-request').click();
					await expect(b.getByTestId('chat-role-asked')).toContainText('Angefragt: Rolle ‚Kommentieren‘');
					await shot(b, 'rolle-angefragt', scheme, size);
					await a.goto('/for-you');
					await expect(a.getByTestId('role-ask')).toBeVisible();
					await shot(a, 'rollenanfrage-verwaltung', scheme, size);
					await api(a, 'delete', `/v1/projects/${garden}/role-requests/${bID}`);
				}
			}
			await grantIn(garden, 'edit');
			// The question is handed to Ben: "wartet auf deine Entscheidung".
			await api(a, 'put', `/v1/questions/${question.id}/assignee`, { assigneeID: bID });
			await open(b, garden);
			await thread(b, 'Einladungen verschicken').click();
			await expect(b.getByTestId('chat-question').locator('p').first()).toContainText('wartet auf deine Entscheidung');
			await shot(b, 'rueckfrage-an-dich', scheme, size);
			await api(a, 'put', `/v1/questions/${question.id}/assignee`, { assigneeID: null });

			// Empty project (own one per picture: nothing was written there).
			await a.goto(`/project/${empty}/chat`);
			if (size.w < 600) await a.getByTestId('chat-thread').first().click();
			await expect(a.getByTestId('chat-empty')).toBeVisible();
			await shot(a, 'leer', scheme, size);

			// Loading: the answer of the list is held back.
			let release!: () => void;
			const gate = new Promise<void>((r) => { release = r; });
			await a.route('**/v1/projects/*/chat/threads*', async (route) => { await gate; await route.continue().catch(() => undefined); });
			await a.goto(`/project/${garden}/chat`);
			await expect(a.getByTestId('chat-loading')).toBeVisible();
			await shot(a, 'laden', scheme, size);
			release();
			await expect(a.getByTestId('chat-thread').first()).toBeVisible();
			await a.unroute('**/v1/projects/*/chat/threads*');

			// Send error and no connection in a project of their own, so no half-sent message lands in the Gartenfest.
			const probe = await fresh(names[round++ % names.length]);
			const packed = ((await api(a, 'post', '/v1/tasks', { projectID: probe, title: 'Kartons packen' })) as { id: string }).id;
			await api(a, 'post', `/v1/projects/${probe}/comments`, { body: 'Wir starten mit der Planung.' });
			await api(a, 'patch', `/v1/tasks/${packed}`, { version: 1, status: 'done' });
			await open(a, probe);
			await thread(a, 'Projekt-Chat').click();
			await expect(a.getByTestId('chat-event').filter({ hasText: 'hat die Karte erledigt: #Kartons packen' })).toBeVisible();
			await shot(a, 'ereigniszeile-karte-erledigt', scheme, size);
			await a.route('**/v1/projects/*/comments', (route) => (route.request().method() === 'POST' ? route.abort('failed') : route.continue()));
			await send(a, 'Ich bringe die Lampions mit.');
			await expect(a.locator('[data-testid=chat-outgoing][data-state=failed]')).toBeVisible();
			await shot(a, 'fehler-beim-senden', scheme, size);
			await a.unroute('**/v1/projects/*/comments');
			await a.getByTestId('chat-discard').click();
			await a.context().setOffline(true);
			await expect(a.getByTestId('chat-offline')).toBeVisible();
			// N3: on the phone the open conversation covers the list, so it carries the notice itself.
			if (phone) await expect(a.getByTestId('chat-offline-conversation')).toBeVisible();
			await send(a, 'Ich melde mich gleich wieder.');
			await expect(a.locator('[data-testid=chat-outgoing][data-state=waiting]')).toBeVisible();
			await shot(a, 'keine-verbindung', scheme, size);
			await a.context().setOffline(false);
			await expect(a.getByTestId('chat-outgoing')).toHaveCount(0);

			// Read again for the next round: B comes back with fresh news.
			await api(a, 'post', `/v1/tasks/${second}/comments`, { body: `Noch eine Frage an @[Ben Gast](user:${bID}): reichen 40 Flaschen?` });
		}
	}
	for (const p of [a, b]) { await p.setViewportSize({ width: 1280, height: 900 }); await p.emulateMedia({ colorScheme: 'light' }); }
});

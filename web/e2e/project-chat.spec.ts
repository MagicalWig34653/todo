import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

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
async function api(page: Page, method: 'post' | 'put' | 'get', url: string, data?: unknown) {
	const res = await page.request[method](url, method === 'get' ? undefined : { data: data ?? {}, headers: { 'Content-Type': 'application/json' } });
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

test('notification switch for all project chat messages', async () => {
	await openChatTab(a);
	const box = a.getByTestId('chat-notify');
	await expect(box).not.toBeChecked();
	await expect(a.getByText('@-Erwähnungen kommen immer.')).toBeVisible();
	await box.check();
	await a.reload();
	await expect(a.getByTestId('chat-notify')).toBeChecked();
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

// Pictures for the acceptance (card 1E22D7E9): real screens of the finished flow, 390 and 1280 px wide, light and dark.
const SHOTS = resolve(dirname(fileURLToPath(import.meta.url)), '../../docs/screenshots/1e22d7e9');
test('pictures: tab Chat, card conversation with question, roles, new messages', async () => {
	test.setTimeout(300_000);
	mkdirSync(SHOTS, { recursive: true });
	await api(a, 'post', `/v1/tasks/${taskID}/questions`, { prompt: 'Soll ich zuerst den Server oder die App prüfen?', options: ['Server', 'App'] });
	const sizes = [{ n: 'desktop', w: 1280, h: 900 }, { n: 'handy', w: 390, h: 844 }];
	const shot = async (p: Page, name: string, scheme: 'light' | 'dark', size: { n: string; w: number; h: number }) => {
		await p.emulateMedia({ colorScheme: scheme });
		await p.waitForTimeout(400);
		await p.screenshot({ path: `${SHOTS}/${name}-${size.n}-${scheme === 'light' ? 'hell' : 'dunkel'}.png` });
	};
	for (const scheme of ['light', 'dark'] as const) {
		for (const size of sizes) {
			const phone = size.n === 'handy';
			for (const p of [a, b]) await p.setViewportSize({ width: size.w, height: size.h });
			// B has not looked yet: "n neu" next to the project outside of it.
			await grant('edit');
			await api(a, 'post', `/v1/projects/${projectID}/comments`, { body: 'Guten Morgen, heute geht der Chat live.' });
			await api(a, 'post', `/v1/tasks/${taskID}/comments`, { body: `Bitte vor dem Mittag prüfen, @[Ben Gast](user:${bID}) danke.` });
			await b.goto('/for-you');
			await expect(b.getByTestId('chat-for-you')).toBeVisible();
			// No sidebar on the phone: the number sits on the tab "Projekte" there.
			if (phone) await expect(b.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('button', { name: /neu Projekte/ })).toBeVisible();
			else await expect(b.getByTestId('project-chat-new').first()).toBeVisible();
			await shot(b, 'neu-fuer-dich', scheme, size);
			await b.goto('/projects');
			await expect(b.getByTestId('project-chat-new').first()).toBeVisible();
			await shot(b, 'neu-projekte', scheme, size);
			// Owner: list and project chat, then the card conversation with the open question.
			await openChatTab(a);
			if (phone) await shot(a, 'liste', scheme, size);
			await thread(a, 'Projekt-Chat').click();
			await shot(a, 'projekt-chat', scheme, size);
			if (phone) await a.getByTestId('chat-back').click();
			await thread(a, 'Deploy prüfen').click();
			await expect(a.getByTestId('chat-question')).toBeVisible();
			await shot(a, 'kartengespraech-rueckfrage', scheme, size);
			// Roles of B.
			for (const role of ['comment', 'read'] as const) {
				await grant(role);
				await openChatTab(b);
				await thread(b, 'Projekt-Chat').click();
				await shot(b, `rolle-${role === 'read' ? 'lesen' : 'kommentieren'}-projekt-chat`, scheme, size);
				if (phone) await b.getByTestId('chat-back').click();
				await thread(b, 'Deploy prüfen').click();
				await shot(b, `rolle-${role === 'read' ? 'lesen' : 'kommentieren'}-kartengespraech`, scheme, size);
			}
		}
	}
	for (const p of [a, b]) { await p.setViewportSize({ width: 1280, height: 900 }); await p.emulateMedia({ colorScheme: 'light' }); }
	await grant('edit');
});

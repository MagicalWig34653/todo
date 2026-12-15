import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { signedInPage } from './support/session';

// Card 0261A61C: "Rückgängig" for an answered question, in the shared toast and with Cmd+Z / Ctrl+Z, never in text fields.
// Needs a backend with a fresh database (bootstrap happens here). Run on its own, from the repository root:
//   scripts/web-check.sh undo-everywhere
// Screenshots (light and dark, desktop and phone) go to $UNDO_SHOTS (default docs/screenshots/rueckgaengig) in the Chromium run.
const SHOTS = process.env.UNDO_SHOTS ?? '../docs/screenshots/rueckgaengig';
test.describe.configure({ mode: 'serial' });
let page: Page;
const json = { headers: { 'Content-Type': 'application/json' } };
let project: { id: string };
const UNDO = 'ControlOrMeta+z';

test.beforeAll(async ({ browser }) => {
	if (test.info().project.name === 'chromium') mkdirSync(SHOTS, { recursive: true });
	page = await signedInPage(browser, 'Undo Tester');
	await page.setViewportSize({ width: 1280, height: 900 });
	project = await (await page.request.post('/v1/projects', { ...json, data: { name: 'Rueckgaengigprojekt' } })).json();
});
test.afterAll(async () => {
	await page?.context().close();
});

async function question(title: string, prompt: string, options: string[] = ['Ja', 'Nein']): Promise<{ task: string; id: string }> {
	const task = (await (await page.request.post('/v1/tasks', { ...json, data: { projectID: project.id, title } })).json()).id as string;
	const q = await page.request.post(`/v1/tasks/${task}/questions`, { ...json, data: { prompt, options } });
	expect(q.status()).toBe(201);
	return { task, id: (await q.json()).id as string };
}
async function state(id: string): Promise<string> {
	return (await (await page.request.get(`/v1/questions/${id}`)).json()).state as string;
}
async function openAll() {
	await page.goto('/for-you');
	await expect(page.getByTestId('needs-you')).toBeVisible();
	const all = page.getByTestId('for-you-all');
	if (await all.isVisible()) await all.click();
}
const needs = (prompt: string) => page.getByTestId('needs-card').filter({ hasText: prompt });
async function shot(name: string) {
	if (test.info().project.name !== 'chromium') return;
	for (const scheme of ['light', 'dark'] as const) {
		await page.emulateMedia({ colorScheme: scheme });
		await page.waitForTimeout(600);
		await page.screenshot({ path: join(SHOTS, `${name}-${scheme}.png`), animations: 'disabled' });
	}
	await page.emulateMedia({ colorScheme: 'light' });
}

test('answer a question, press "Rückgängig": the question is open again for the agent and for the person', async () => {
	const q = await question('Knopfaufgabe', 'Knopffrage?');
	await openAll();
	await needs('Knopffrage?').getByRole('button', { name: 'Ja', exact: true }).click();
	const toast = page.getByTestId('undo-toast');
	await expect(toast).toBeVisible();
	await expect(toast.getByTestId('undo-message')).toContainText('Beantwortet: „Ja“');
	await expect(toast.getByTestId('undo-time')).toContainText('noch 0:');
	await expect.poll(() => state(q.id)).toBe('answered');
	await expect(needs('Knopffrage?')).toHaveCount(0);
	await shot('toast-desktop');
	await toast.getByTestId('undo-button').click();
	await expect.poll(() => state(q.id)).toBe('open');
	await expect(toast).toHaveCount(0);
	// The question is back on the page without reloading it, with its options, and the agent-facing list shows it open.
	await expect(needs('Knopffrage?')).toBeVisible();
	await expect(needs('Knopffrage?').getByRole('button', { name: 'Ja', exact: true })).toBeEnabled();
	const open = await (await page.request.get(`/v1/questions?projectID=${project.id}&state=open`)).json();
	expect((open as { id: string }[]).some((o) => o.id === q.id)).toBe(true);
	// And it can be answered again, differently.
	await needs('Knopffrage?').getByRole('button', { name: 'Nein', exact: true }).click();
	await expect.poll(() => state(q.id)).toBe('answered');
	await expect(page.getByTestId('undo-toast')).toBeVisible();
});

test('Cmd+Z / Ctrl+Z takes the answer back, outside text fields', async () => {
	const q = await question('Tastenaufgabe', 'Tastenfrage?');
	await openAll();
	await needs('Tastenfrage?').getByRole('button', { name: 'Ja', exact: true }).click();
	await expect(page.getByTestId('undo-toast')).toBeVisible();
	await expect.poll(() => state(q.id)).toBe('answered');
	await page.keyboard.press(UNDO);
	await expect.poll(() => state(q.id)).toBe('open');
	await expect(page.getByTestId('undo-toast')).toHaveCount(0);
	await expect(needs('Tastenfrage?')).toBeVisible();
	// Nothing left to undo: the key does nothing (and does not throw a notice).
	await page.keyboard.press(UNDO);
	await expect(page.getByTestId('notice')).toHaveCount(0);
});

test('Cmd+Z in a text field changes only the text, the answer stays', async () => {
	const answered = await question('Feldaufgabe A', 'Feldfrage A?');
	await question('Feldaufgabe B', 'Feldfrage B?');
	await openAll();
	await needs('Feldfrage A?').getByRole('button', { name: 'Ja', exact: true }).click();
	await expect(page.getByTestId('undo-toast')).toBeVisible();
	await expect.poll(() => state(answered.id)).toBe('answered');
	const field = needs('Feldfrage B?').getByTestId('question-answer');
	await field.click();
	await field.pressSequentially('Mein Text');
	await expect(field).toHaveValue('Mein Text');
	await page.keyboard.press(UNDO);
	// The browser's own undo took the typing back; the question stayed answered and the toast is still there.
	await expect(field).not.toHaveValue('Mein Text');
	expect(await state(answered.id)).toBe('answered');
	await expect(page.getByTestId('undo-toast')).toBeVisible();
	// Leaving the field, the same key takes the answer back.
	await page.keyboard.press('Escape');
	await page.locator('body').click({ position: { x: 5, y: 5 } });
	await page.keyboard.press(UNDO);
	await expect.poll(() => state(answered.id)).toBe('open');
});

test('inside the card window the toast sits in the window and works there', async () => {
	const q = await question('Fensteraufgabe', 'Fensterfrage?');
	await page.goto(`/for-you?card=task:${q.task}`);
	const dialog = page.getByTestId('card-dialog');
	await expect(dialog).toBeVisible();
	await dialog.getByRole('button', { name: 'Ja', exact: true }).first().click();
	const toast = dialog.getByTestId('undo-toast');
	await expect(toast).toBeVisible();
	await expect.poll(() => state(q.id)).toBe('answered');
	await toast.getByTestId('undo-button').click();
	await expect.poll(() => state(q.id)).toBe('open');
	await expect(dialog.getByRole('button', { name: 'Ja', exact: true }).first()).toBeVisible();
});

test('finishing a card is taken back with Cmd+Z, and a title edit with the toast (step 2)', async () => {
	const id = (await (await page.request.post('/v1/tasks', { ...json, data: { projectID: project.id, title: 'Zaunaufgabe' } })).json()).id as string;
	const status = async () => ((await (await page.request.get(`/v1/tasks/${id}/context`)).json()).task.status as string);
	await page.goto(`/project/${project.id}`);
	const row = page.getByTestId('task-item').filter({ hasText: 'Zaunaufgabe' });
	await row.getByRole('checkbox', { name: 'Erledigt' }).click();
	const toast = page.getByTestId('undo-toast');
	await expect(toast.getByTestId('undo-message')).toContainText('Erledigt: „Zaunaufgabe“');
	await expect.poll(status).toBe('done');
	await page.keyboard.press(UNDO);
	await expect.poll(status).toBe('open');
	await expect(toast).toHaveCount(0);
	await expect(row.getByRole('checkbox', { name: 'Erledigt' })).not.toBeChecked();
	// Title edited in the card window: the toast inside the window offers the old title back.
	await page.goto(`/project/${project.id}?card=task:${id}`);
	const dialog = page.getByTestId('card-dialog');
	await expect(dialog).toBeVisible();
	await dialog.getByTestId('card-title').click();
	await page.keyboard.press('ControlOrMeta+a');
	await page.keyboard.type('Neuer Zaun');
	await page.keyboard.press('Enter');
	await expect(dialog.getByTestId('undo-message')).toContainText('Titel geändert');
	await dialog.getByTestId('undo-button').click();
	await expect.poll(async () => ((await (await page.request.get(`/v1/tasks/${id}/context`)).json()).task.title as string)).toBe('Zaunaufgabe');
});

test('phone: the toast sits above the tab bar and fits the screen', async () => {
	const q = await question('Handyaufgabe', 'Handyfrage mit einem etwas längeren Text?');
	await page.setViewportSize({ width: 375, height: 760 });
	await openAll();
	await needs('Handyfrage').getByRole('button', { name: 'Ja', exact: true }).click();
	const toast = page.getByTestId('undo-toast');
	await expect(toast).toBeVisible();
	const box = (await toast.boundingBox())!;
	expect(box.x).toBeGreaterThanOrEqual(0);
	expect(box.x + box.width).toBeLessThanOrEqual(375);
	await shot('toast-phone');
	await toast.getByTestId('undo-button').click();
	await expect.poll(() => state(q.id)).toBe('open');
	await page.setViewportSize({ width: 1280, height: 900 });
});

// Last on purpose: the fake clock stays installed in this page for the rest of the run.
test('after the window the toast is gone and the answer stays', async () => {
	const q = await question('Fristaufgabe', 'Fristfrage?');
	await openAll();
	// Move the page clock past the 30 s window instead of waiting for it.
	await page.clock.install();
	await needs('Fristfrage?').getByRole('button', { name: 'Ja', exact: true }).click();
	await expect(page.getByTestId('undo-toast')).toBeVisible();
	await page.clock.runFor(31_000);
	await expect(page.getByTestId('undo-toast')).toHaveCount(0);
	expect(await state(q.id)).toBe('answered');
});

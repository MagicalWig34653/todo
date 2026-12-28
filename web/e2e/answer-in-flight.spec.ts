import { expect, test, type Page } from './support/systemprotokolle';
import { signedInPage } from './support/session';
import { bringUp, SENT } from './support/stack';

// Card 2ECC9F8C: an answer counts from the tap on. While the server still works, no view offers the question again, and a
// reload afterwards does not start from the old counter.
// Needs a backend with a fresh database. Run from the repository root: scripts/web-check.sh answer-in-flight
test.describe.configure({ mode: 'serial' });
let page: Page;
const json = { headers: { 'Content-Type': 'application/json' } };
let project: string;

test.beforeAll(async ({ browser }) => {
	page = await signedInPage(browser, 'Flight Tester');
	await page.setViewportSize({ width: 1280, height: 900 });
	project = (await (await page.request.post('/v1/projects', { ...json, data: { name: 'Flugprojekt' } })).json()).id;
	for (const name of ['A', 'B', 'C']) {
		const task = (await (await page.request.post('/v1/tasks', { ...json, data: { projectID: project, title: `Flugaufgabe ${name}` } })).json()).id;
		expect((await page.request.post(`/v1/tasks/${task}/questions`, { ...json, data: { prompt: `Flugfrage ${name}?`, options: ['Ja', 'Nein'], harmless: true } })).status()).toBe(201);
	}
});
test.afterAll(async () => {
	await page?.context().close();
});

const mark = () => page.getByTestId('project-item').filter({ hasText: 'Flugprojekt' }).getByTestId('project-attention');

test('while the answer is on its way no other view offers the question, and a reload keeps the counter', async () => {
	// Every view once, so each has a last state that still holds the question.
	await page.goto(`/project/${project}/board`);
	await expect(page.getByRole('button', { name: 'Frage beantworten' })).toHaveCount(3);
	await page.getByTestId('area-now').click();
	await expect(page.getByTestId('now-view').getByTestId('now-waiting-item').filter({ hasText: 'Flugfrage A?' }).first()).toBeVisible();
	await page.getByTestId('area-home').click();
	await expect(page.getByTestId('dashboard')).toBeVisible();
	await page.getByTestId('area-forYou').click();
	const card = await bringUp(page, { hasText: 'Flugfrage A?' });

	let release!: () => void;
	const held = new Promise<void>((r) => (release = r));
	await page.route('**/v1/questions/*/answer', async (route) => {
		await held;
		await route.continue();
	});
	const sent = page.waitForRequest('**/v1/questions/*/answer', SENT);
	await card.getByTestId('decision-yes').click();
	await sent;
	await expect(mark()).toHaveAttribute('data-count', '2');

	await page.getByTestId('area-now').click();
	const now = page.getByTestId('now-view');
	await expect(now.getByTestId('now-waiting-item').filter({ hasText: 'Flugfrage B?' }).first()).toBeVisible();
	await expect(now.getByText('Flugfrage A?')).toHaveCount(0);
	await expect(now.locator('#nb-waiting')).toContainText('(2)');
	await page.getByTestId('area-home').click();
	await expect(page.getByTestId('dashboard')).toBeVisible();
	await expect(page.getByTestId('dash-for-you-item').filter({ hasText: 'Flugfrage A?' })).toHaveCount(0);
	await page.getByTestId('project-item').filter({ hasText: 'Flugprojekt' }).first().click();
	await expect(page.getByRole('button', { name: 'Frage beantworten' })).toHaveCount(2);

	const answered = page.waitForResponse((r) => r.url().includes('/answer'));
	release();
	await answered;
	await page.unroute('**/v1/questions/*/answer');

	// The counters of the server never arrive again: what a reload shows comes from the copy on the device.
	await page.getByTestId('area-forYou').click();
	await expect(mark()).toHaveAttribute('data-count', '2');
	await page.waitForTimeout(1500);
	await page.route('**/v1/command-center**', () => undefined);
	await page.reload();
	await expect(mark()).toHaveAttribute('data-count', '2');
	await page.unroute('**/v1/command-center**');
});

// Second round of the acceptance: the counters around several answers, and the card window.
let second: string;
const secondMark = () => page.getByTestId('project-item').filter({ hasText: 'Zweitprojekt' }).getByTestId('project-attention');
const slow = async () => {
	await page.route(
		(url) => url.pathname.startsWith('/v1/') && url.pathname !== '/v1/sync/wait',
		async (route) => {
			await new Promise((r) => setTimeout(r, 2000));
			await route.continue().catch(() => undefined);
		}
	);
};
/** Every number the mark of the second project shows from now on. */
const recordMarks = () =>
	page.evaluate(() => {
		const w = window as unknown as { __marks: number[] };
		const read = () => {
			const item = [...document.querySelectorAll('[data-testid="project-item"]')].find((e) => e.textContent?.includes('Zweitprojekt'));
			const n = Number(item?.querySelector('[data-testid="project-attention"]')?.getAttribute('data-count') ?? 0);
			if (w.__marks.at(-1) !== n) w.__marks.push(n);
		};
		w.__marks = [];
		read();
		new MutationObserver(read).observe(document.body, { subtree: true, childList: true, attributes: true });
	});
const marks = () => page.evaluate(() => (window as unknown as { __marks: number[] }).__marks);
const serverCount = async () => {
	// SQLite answers 500 "database is locked" now and then while the app writes; such a read is repeated.
	let answer = await page.request.get('/v1/command-center?scope=account&view=list&limit=1&updatesLimit=1');
	for (let attempt = 0; answer.status() === 500 && attempt < 5; attempt++) {
		await page.waitForTimeout(300);
		answer = await page.request.get('/v1/command-center?scope=account&view=list&limit=1&updatesLimit=1');
	}
	expect(answer.status(), await answer.text()).toBe(200);
	const { summary } = await answer.json();
	const e = summary.concerningByProject.find((x: { projectID: string }) => x.projectID.toLowerCase() === second.toLowerCase());
	return e ? e.questions + e.reviews : 0;
};

test('a review accepted and a question answered after a reload are each counted once', async () => {
	// Two decisions that wait 8 s each before they are sent.
	test.setTimeout(90_000);
	second = (await (await page.request.post('/v1/projects', { ...json, data: { name: 'Zweitprojekt' } })).json()).id;
	for (const name of ['D', 'E', 'F', 'G']) {
		const task = (await (await page.request.post('/v1/tasks', { ...json, data: { projectID: second, title: `Flugaufgabe ${name}` } })).json()).id;
		expect((await page.request.post(`/v1/tasks/${task}/questions`, { ...json, data: { prompt: `Flugfrage ${name}?`, options: ['Ja', 'Nein'], harmless: true } })).status()).toBe(201);
	}
	const reviewed = (await (await page.request.post('/v1/tasks', { ...json, data: { projectID: second, title: 'Fluganstrich' } })).json()).id;
	expect((await page.request.post(`/v1/tasks/${reviewed}/review`, { ...json, data: { harmless: true, summary: 'Anstrich ist fertig.', agentName: 'Claude Code' } })).status()).toBeLessThan(300);

	await page.goto('/for-you');
	await expect(secondMark()).toHaveAttribute('data-count', '5');
	await slow();
	await recordMarks();
	await (await bringUp(page, { hasText: 'Fluganstrich' })).getByTestId('decision-yes').click();
	// Leaving the view sends what still waits.
	await page.getByTestId('area-now').click();
	await page.waitForTimeout(9000);
	expect(await serverCount()).toBe(4);
	expect(await marks()).toEqual([5, 4]);

	await page.getByTestId('area-forYou').click();
	await page.waitForTimeout(3000);
	// The counters take longer than the answer: asked before the tap, they are computed after it.
	await page.route('**/v1/command-center**', async (route) => {
		await new Promise((r) => setTimeout(r, 4000));
		await route.continue().catch(() => undefined);
	});
	const asked = page.waitForRequest('**/v1/command-center**');
	await page.reload();
	await expect(secondMark()).toHaveAttribute('data-count', '4');
	await asked;
	await recordMarks();
	const answerSent = page.waitForResponse((r) => r.url().includes('/answer'), SENT);
	await (await bringUp(page, { hasText: 'Flugfrage D?' })).getByTestId('decision-yes').click();
	await answerSent;
	await page.waitForTimeout(9000);
	expect(await serverCount()).toBe(3);
	expect(await marks()).toEqual([4, 3]);
	await page.unroute('**/v1/command-center**');
});

test('"Antworten" opens a filled window, and the answer replaces the question at once', async () => {
	await page.goto('/now');
	await page.waitForTimeout(12_000);
	const entry = page.getByTestId('now-view').getByTestId('now-waiting-item').filter({ hasText: 'Flugfrage E?' }).first();
	await entry.getByRole('button', { name: 'Antworten' }).click();
	const window = page.getByRole('dialog');
	await expect(window.getByTestId('question-option').first()).toBeVisible({ timeout: 700 });

	await window.getByRole('button', { name: 'Ja', exact: true }).click();
	await expect(window.getByTestId('question-answered')).toHaveText('Ja', { timeout: 700 });
	await expect(window.getByTestId('question-option')).toHaveCount(0);
});

test('a refused answer says which answer to which question was not saved', async () => {
	await page.goto('/for-you');
	await page.route('**/v1/questions/*/answer', (route) => route.fulfill({ status: 500, contentType: 'application/json', body: '{"error":true,"reason":"x"}' }));
	await (await bringUp(page, { hasText: 'Flugfrage F?' })).getByTestId('decision-no').click();
	await expect(page.getByText(/Deine Antwort „Nein“ auf „Flugfrage F\?“ wurde nicht gespeichert/).first()).toBeVisible({ timeout: 15_000 });
});

// Card 2ECC9F8C, rest: the window stays still after the confirmation, and a refusal is named wherever the person is.
// `read`: the window has been open long enough for its chats to be there. A quick tap meets them still loading.
for (const [name, size, question, read] of [
	['desktop', { width: 1280, height: 900 }, 'Flugfrage G?', true],
	['phone, answered at once', { width: 390, height: 844 }, 'Flugfrage H?', false]
] as const) {
	test(`the question window does not move when the server confirms the answer (${name})`, async () => {
		await page.setViewportSize(size);
		await page.unroute('**/v1/questions/*/answer');
		// A question of its own: an answer sent by an earlier test stays saved, also when that test left the page at once.
		if (question === 'Flugfrage H?') {
			const task = (await (await page.request.post('/v1/tasks', { ...json, data: { projectID: second, title: 'Flugaufgabe H' } })).json()).id;
			expect((await page.request.post(`/v1/tasks/${task}/questions`, { ...json, data: { prompt: question, options: ['Ja', 'Nein'] } })).status()).toBe(201);
		}
		await page.goto('/now');
		await page.waitForTimeout(12_000);
		await page.getByTestId('now-view').getByTestId('now-waiting-item').filter({ hasText: question }).first().getByRole('button', { name: 'Antworten' }).click();
		const window = page.getByRole('dialog');
		await expect(window.getByTestId('question-option').first()).toBeVisible();
		if (read) {
			await expect(window.getByRole('textbox').last()).toBeVisible();
			await page.waitForTimeout(6000);
		}
		await window.getByRole('button', { name: 'Ja', exact: true }).click();
		await expect(window.getByTestId('question-answered')).toHaveText('Ja');
		// Every frame for ten seconds: where the question, the answer and the input fields stand. One state only.
		const states = await page.evaluate(async () => {
			const seen: string[] = [];
			const end = performance.now() + 10_000;
			while (performance.now() < end) {
				const state = [...document.querySelectorAll<HTMLElement>('[role="dialog"] :is([data-testid="question-prompt"], [data-testid="question-answered"], textarea)')]
					.map((e) => `${e.dataset.testid ?? e.tagName}@${Math.round(e.getBoundingClientRect().y)}`)
					.join(' ');
				if (seen.at(-1) !== state) seen.push(state);
				await new Promise((r) => requestAnimationFrame(r));
			}
			return seen;
		});
		expect(states).toHaveLength(1);
	});
}

test('a refusal after the window is closed stays named and in sight on a scrolled page', async () => {
	await page.setViewportSize({ width: 1280, height: 420 });
	await page.goto('/now');
	await page.waitForTimeout(12_000);
	await page.route('**/v1/questions/*/answer', async (route) => {
		await new Promise((r) => setTimeout(r, 2000));
		await route.fulfill({ status: 500, contentType: 'application/json', body: '{"error":true,"reason":"x"}' });
	});
	await page.getByTestId('now-view').getByTestId('now-waiting-item').filter({ hasText: 'Flugfrage F?' }).first().getByRole('button', { name: 'Antworten' }).click();
	const window = page.getByRole('dialog');
	await window.getByRole('button', { name: 'Nein', exact: true }).click();
	await page.keyboard.press('Escape');
	await expect(window).toHaveCount(0);
	await page.mouse.wheel(0, 2000);
	expect(await page.evaluate(() => scrollY)).toBeGreaterThan(50);
	const named = page.getByTestId('notice').filter({ hasText: 'Deine Antwort „Nein“ auf „Flugfrage F?“ wurde nicht gespeichert' });
	await expect(named).toBeInViewport({ timeout: 15_000 });
	// Longer than the reloads that follow the refusal.
	await page.waitForTimeout(8000);
	await expect(named).toBeInViewport();
});

// Acceptance of the rest round: small things on the phone, seen on the same way through.
test('phone: two chats are told apart, "Schließen" is big enough, the day gauge keeps its words to itself', async () => {
	await page.unroute('**/v1/questions/*/answer');
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto('/now');
	const gauge = page.getByTestId('phone-dock-day').getByTestId('day-meter');
	await expect(gauge).toContainText('nichts fällig');
	// The words stay inside the gauge; wider ones ran under the microphone beside it.
	expect(await gauge.locator('> span').first().evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0);

	await page.route('**/v1/questions/*/answer', (route) => route.fulfill({ status: 500, contentType: 'application/json', body: '{"error":true,"reason":"x"}' }));
	await page.getByTestId('now-view').getByTestId('now-waiting-item').filter({ hasText: 'Flugfrage F?' }).first().getByRole('button', { name: 'Antworten' }).click();
	const window = page.getByRole('dialog');
	await expect(window.getByTestId('card-conversation').locator('h3')).toHaveText(['Unterhaltung zur Frage', 'Unterhaltung zur Aufgabe']);
	await window.getByRole('button', { name: 'Nein', exact: true }).click();
	await page.keyboard.press('Escape');
	const close = page.getByTestId('notice').getByRole('button', { name: 'Schließen' });
	expect((await close.boundingBox())!.height).toBeGreaterThanOrEqual(28);
	await page.unroute('**/v1/questions/*/answer');
});

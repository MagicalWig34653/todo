import { expect, test, type Page } from './support/systemprotokolle';
import { forgetPages } from './support/device';
import { chooseMode } from './support/project';
import { signedInPage } from './support/session';
import { waitForStableVisuals } from './support/visuals';

// Card 2D66CC0A: the decision stack stands on "Für dich" only and can be switched off there, the list then takes the same
// decisions; the overview of a project lists its questions and reviews again. Invented data only. Needs a fresh backend
// database. Pictures: E2E_PICTURES=<dir>.
test.describe.configure({ mode: 'serial', timeout: 120_000 });

const json = { headers: { 'Content-Type': 'application/json' } };
const HOURS = 'Sollen die Öffnungszeiten auf die Startseite?';
const HEADING = 'Wie soll die Überschrift über der Reservierung heißen?';
const REVIEW = 'Die Reservierung passt jetzt auf ein Handy.';
let page: Page;
let projectID: string;
let serial = 0;

async function post<T>(url: string, data: unknown): Promise<T> {
	const response = await page.request.post(url, { ...json, data });
	expect(response.ok(), `${url}: ${response.status()} ${await response.text()}`).toBeTruthy();
	return (await response.json()) as T;
}
async function read<T>(url: string): Promise<T> {
	return (await (await page.request.get(url)).json()) as T;
}
const task = async (title: string) => (await post<{ id: string }>('/v1/tasks', { projectID, title: `${title} ${++serial}` })).id;
/** One question with options, one for free text and one review wait for a decision. */
async function threeDecisions() {
	const hours = (await post<{ id: string }>(`/v1/tasks/${await task('Startseite')}/questions`, { prompt: HOURS, options: ['Ja', 'Nein'], agentName: 'Claude' })).id;
	const heading = (await post<{ id: string }>(`/v1/tasks/${await task('Überschrift')}/questions`, { prompt: HEADING, agentName: 'Claude' })).id;
	const taskID = await task('Reservierung am Handy');
	await post(`/v1/tasks/${taskID}/review`, { summary: REVIEW, agentName: 'Claude' });
	return { hours, heading, taskID };
}
const answer = async (id: string) => (await read<{ answer?: string }>(`/v1/questions/${id}`)).answer;
const taskStatus = async (taskID: string) => (await read<{ task: { status: string } }>(`/v1/tasks/${taskID}/context`)).task.status;
const stored = async () => (await read<{ forYou?: { decisionStack: boolean } }>('/v1/me/preferences')).forYou?.decisionStack;
const toggle = (p: Page) => p.getByTestId('for-you-stack-switch');
const entry = (p: Page, text: string) => p.getByTestId('needs-card').filter({ hasText: text });
const fits = async (p: Page, what: string) => expect(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), what).toBe(true);

test.beforeAll(async ({ browser }) => {
	page = await signedInPage(browser, 'Kim Beispiel');
	projectID = (await post<{ id: string }>('/v1/projects', { name: 'Gartencafé Website' })).id;
	// The overview is a view of "Projektmanagement".
	await page.goto(`/project/${projectID}`);
	await chooseMode(page, 'management');
});
test.afterAll(async () => {
	await page?.context().close();
});

test('the switch turns "Für dich" into the list, which takes the same decisions; the account remembers it', async ({ browser }) => {
	const open = await threeDecisions();
	await page.goto('/for-you');
	await expect(toggle(page)).toBeChecked();
	await expect(page.getByTestId('decision-stack').getByTestId('decision-card')).toBeVisible();
	await expect(page.getByTestId('needs-card')).toHaveCount(0);

	await toggle(page).click();
	await expect(toggle(page)).not.toBeChecked();
	await expect(page.getByTestId('decision-stack')).toHaveCount(0);
	for (const text of [HOURS, HEADING, REVIEW]) await expect(entry(page, text)).toBeVisible();
	await expect.poll(stored).toBe(false);
	await entry(page, HOURS).getByRole('button', { name: 'Ja', exact: true }).click();
	await expect(entry(page, HOURS)).toHaveCount(0);
	await expect.poll(() => answer(open.hours)).toBe('Ja');

	// Another device of the same account: it has no local state, only the sign-in.
	const { cookies } = await page.context().storageState();
	const other = await browser.newContext({ storageState: { cookies, origins: [] }, viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
	const phone = await other.newPage();
	await phone.goto('/for-you');
	await expect(toggle(phone)).not.toBeChecked();
	await expect(phone.getByTestId('decision-stack')).toHaveCount(0);
	await entry(phone, HEADING).getByRole('textbox').fill('Dein Tisch');
	await entry(phone, HEADING).getByRole('button', { name: 'Senden' }).click();
	await expect.poll(() => answer(open.heading)).toBe('Dein Tisch');
	await entry(phone, REVIEW).getByRole('button', { name: 'Freigeben', exact: true }).click();
	await expect.poll(() => taskStatus(open.taskID)).toBe('done');
	await toggle(phone).click();
	await expect(toggle(phone)).toBeChecked();
	// Everything is decided; what happened stays below as news.
	await expect(phone.getByTestId('posts')).toBeVisible();
	await expect(phone.getByTestId('needs-card')).toHaveCount(0);
	await expect(phone.getByTestId('decision-card')).toHaveCount(0);
	await expect.poll(stored).toBe(true);
	await other.close();

	// The first device takes the newer choice over when the page is opened again.
	await forgetPages(page); // leaves the app
	await page.goto('/for-you');
	await expect(toggle(page)).toBeChecked();
});

test('the overview of a project has the tabs "Fragen" and "Reviews" with lists and counts, and no stack', async () => {
	const open = await threeDecisions();
	await page.goto(`/project/${projectID}/overview`);
	await expect(page.getByTestId('cc-count-questions')).toHaveText('2');
	await expect(page.getByTestId('cc-count-reviews')).toHaveText('1');
	await expect(page.getByTestId('cc-section-decide')).toHaveCount(0);

	await page.getByTestId('cc-section-questions').click();
	const questions = page.getByTestId('cc-questions');
	await expect(questions.locator(':scope > li')).toHaveCount(2);
	await questions.getByRole('button', { name: 'Nein', exact: true }).click();
	await expect(questions.locator(':scope > li')).toHaveCount(1);
	await expect.poll(() => answer(open.hours)).toBe('Nein');
	await expect(page.getByTestId('cc-count-questions')).toHaveText('1');

	await page.getByTestId('cc-section-reviews').click();
	const row = page.getByTestId('review-row').filter({ hasText: REVIEW });
	await row.getByTestId('review-accept').click();
	await expect(row).toHaveCount(0);
	await expect.poll(() => taskStatus(open.taskID)).toBe('done');
	await expect(page.getByTestId('decision-stack')).toHaveCount(0);
});

test('a list of the overview that cannot be loaded says so and loads again on request', async ({ browser }) => {
	await threeDecisions();
	const context = await browser.newContext({ storageState: await page.context().storageState(), serviceWorkers: 'block' });
	const p = await context.newPage();
	await forgetPages(p); // a kept list would be painted instead
	for (const [tab, list] of [['questions', 'cc-questions'], ['reviews', 'cc-reviews']] as const) {
		const route = `**/v1/${tab}?**`;
		await p.route(route, (r) => r.fulfill({ status: 500, json: { error: true, reason: 'boom' } }));
		await p.goto(`/project/${projectID}/overview`);
		await p.getByTestId(`cc-section-${tab}`).click();
		await expect(p.getByTestId('cc-list-failed')).toBeVisible();
		await expect(p.getByTestId('cc-loading')).toHaveCount(0);
		await p.unroute(route);
		await p.getByTestId('cc-list-failed').getByRole('button').click();
		await expect(p.getByTestId(list).locator(':scope > li').first()).toBeVisible();
		await expect(p.getByTestId('cc-list-failed')).toHaveCount(0);
	}
	await context.close();
});

test('200 % text on a phone: the switch stays reachable in both views', async ({ browser }) => {
	await threeDecisions();
	const context = await browser.newContext({ storageState: await page.context().storageState(), viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
	const phone = await context.newPage();
	await phone.goto('/for-you');
	await phone.addStyleTag({ content: 'html { font-size: 200% !important; }' });
	for (const stack of [true, false]) {
		await expect(toggle(phone)).toBeChecked({ checked: stack });
		await expect(stack ? phone.getByTestId('decision-card') : entry(phone, HEADING).first()).toBeVisible();
		const box = (await toggle(phone).boundingBox())!;
		expect(box.x >= 0 && box.x + box.width <= 390, `switch in view: ${JSON.stringify(box)}`).toBe(true);
		await fits(phone, `${stack ? 'stack' : 'list'} at 200 %`);
		if (process.env.E2E_PICTURES) await phone.screenshot({ path: `${process.env.E2E_PICTURES}/text200-${stack ? 'stapel' : 'liste'}-handy.png`, animations: 'disabled' });
		await toggle(phone).click();
	}
	await expect.poll(stored).toBe(true);
	// The list of reviews in the overview: nothing runs out of the side, "Freigeben" stays whole.
	await phone.goto(`/project/${projectID}/overview`);
	await phone.addStyleTag({ content: 'html { font-size: 200% !important; }' });
	await phone.getByTestId('cc-section-reviews').click();
	const accept = phone.getByTestId('review-accept').first();
	await expect(accept).toBeVisible();
	await fits(phone, 'reviews at 200 %');
	const whole = (await accept.boundingBox())!;
	expect(whole.x >= 0 && whole.x + whole.width <= 390, `accept in view: ${JSON.stringify(whole)}`).toBe(true);
	await context.close();
});

test('pictures: both views of "Für dich" and both lists of the overview, light and dark, phone and computer', async ({ browser }) => {
	const dir = process.env.E2E_PICTURES;
	const storageState = await page.context().storageState();
	for (const [device, viewport] of [['handy', { width: 390, height: 844 }], ['rechner', { width: 1280, height: 900 }]] as const) {
		for (const colorScheme of ['light', 'dark'] as const) {
			const context = await browser.newContext({ storageState, viewport, colorScheme, serviceWorkers: 'block' });
			const p = await context.newPage();
			const shot = async (name: string) => {
				await waitForStableVisuals(p);
				await fits(p, `${name} ${device}`);
				if (dir) await p.screenshot({ path: `${dir}/schalter-${name}-${device}-${colorScheme === 'light' ? 'hell' : 'dunkel'}.png`, animations: 'disabled' });
			};
			await p.goto('/for-you');
			await expect(p.getByTestId('decision-card')).toBeVisible();
			await shot('fuer-dich-stapel');
			await toggle(p).click();
			await expect(entry(p, HEADING).first()).toBeVisible();
			await shot('fuer-dich-liste');
			await toggle(p).click();
			await expect.poll(stored).toBe(true);
			await p.goto(`/project/${projectID}/overview`);
			await p.getByTestId('cc-section-questions').click();
			await expect(p.getByTestId('cc-questions')).toBeVisible();
			await shot('projekt-fragen');
			await p.getByTestId('cc-section-reviews').click();
			await expect(p.getByTestId('review-row').first()).toBeVisible();
			await shot('projekt-reviews');
			await context.close();
		}
	}
});

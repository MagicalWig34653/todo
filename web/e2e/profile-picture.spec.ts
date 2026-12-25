import { readFileSync } from 'node:fs';
import { inProjectMenu } from './support/project';
import { expect, test, type Locator, type Page } from './support/systemprotokolle';

// Profile picture instead of initials (card B03E21B4, contract docs/PROFILBILD-API.md). Needs a fresh backend database:
// scripts/web-check.sh profile-picture
// Optional: PROFILE_SHOTS=<dir> writes the pictures; PROFILE_IMAGE=<png> uploads that file instead of the drawn one.
const BOOTSTRAP_TOKEN = process.env.BOOTSTRAP_TOKEN ?? 'dev-bootstrap-only';
const SHOTS = process.env.PROFILE_SHOTS;
const DESKTOP = { width: 1280, height: 800 };
const TABLET = { width: 820, height: 1180 };
const PHONE = { width: 390, height: 844 };
// The desktop window at 200 % browser zoom has half its CSS size.
const ZOOMED = { width: 640, height: 400 };
const DEVICE = new Map([[DESKTOP, 'desktop'], [TABLET, 'tablet'], [PHONE, 'phone'], [ZOOMED, 'zoom200']]);

// Longer than the default: two tabs, the live refresh and the pictures.
test.describe.configure({ mode: 'serial', timeout: 120_000 });
let page: Page;
let other: Page;
let userID: string;
let projectID: string;
let taskID: string;
let picture: Buffer;

const json = { 'Content-Type': 'application/json' };

test.beforeAll(async ({ browser }) => {
	test.skip(browser.browserType().name() !== 'chromium', 'passkey needs the Chromium CDP virtual authenticator');
	const context = await browser.newContext({ viewport: DESKTOP, locale: 'de-DE' });
	page = await context.newPage();
	const cdp = await context.newCDPSession(page);
	await cdp.send('WebAuthn.enable');
	await cdp.send('WebAuthn.addVirtualAuthenticator', {
		options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true }
	});
	await page.goto('/setup');
	await page.getByLabel('Einrichtungs- oder Einladungscode').fill(BOOTSTRAP_TOKEN);
	await page.getByLabel('Anzeigename').fill('Anna Admin');
	await page.getByRole('button', { name: 'Passkey erstellen' }).click();
	await expect(page.getByTestId('account-menu')).toBeVisible();
	userID = ((await (await page.request.get('/v1/me')).json()) as { id: string }).id;
	const project = await page.request.post('/v1/projects', { data: { name: 'Gartenhaus' }, headers: json });
	expect(project.ok(), await project.text()).toBeTruthy();
	projectID = ((await project.json()) as { id: string }).id;
	const task = await page.request.post('/v1/tasks', { data: { projectID, title: 'Dach abdichten' }, headers: json });
	expect(task.ok(), await task.text()).toBeTruthy();
	taskID = ((await task.json()) as { id: string }).id;
	const assigned = await page.request.put(`/v1/tasks/${taskID}/assignee`, { data: { assigneeID: userID }, headers: json });
	expect(assigned.ok(), await assigned.text()).toBeTruthy();
	const comment = await page.request.post(`/v1/tasks/${taskID}/comments`, { data: { body: 'Die Bahn liegt im Schuppen.' }, headers: json });
	expect(comment.ok(), await comment.text()).toBeTruthy();

	// A recognisable, invented picture: a dark bird on a warm background, 640 x 480.
	const drawn = await page.evaluate(() => {
		const c = document.createElement('canvas');
		c.width = 640;
		c.height = 480;
		const g = c.getContext('2d')!;
		g.fillStyle = '#e8b04b';
		g.fillRect(0, 0, 640, 480);
		g.fillStyle = '#1f2430';
		const blob = (x: number, y: number, rx: number, ry: number) => {
			g.beginPath();
			g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
			g.fill();
		};
		blob(320, 320, 150, 130);
		blob(350, 170, 95, 90);
		g.beginPath();
		g.moveTo(420, 150);
		g.lineTo(530, 190);
		g.lineTo(420, 210);
		g.fill();
		g.fillStyle = '#ffffff';
		blob(378, 150, 16, 16);
		return c.toDataURL('image/png').split(',')[1];
	});
	picture = process.env.PROFILE_IMAGE ? readFileSync(process.env.PROFILE_IMAGE) : Buffer.from(drawn, 'base64');
});
test.afterAll(async () => {
	await other?.context().close();
	await page?.context().close();
});

async function shot(target: Page, name: string) {
	if (SHOTS) await target.screenshot({ path: `${SHOTS}/${name}.png` });
}
const centre = (target: Locator) => target.evaluate((element) => element.scrollIntoView({ block: 'center' }));
/** Light and dark pictures at each size; `show` is scrolled into view first. Leaves the desktop size behind. */
async function shots(name: string, { sizes = [DESKTOP, TABLET], show }: { sizes?: (typeof DESKTOP)[]; show?: Locator } = {}) {
	if (!SHOTS) return;
	for (const size of sizes) {
		await page.setViewportSize(size);
		if (show) await centre(show);
		for (const colorScheme of ['light', 'dark'] as const) {
			await page.emulateMedia({ colorScheme });
			await page.waitForTimeout(300);
			await shot(page, `${name}-${DEVICE.get(size)}-${colorScheme}`);
		}
	}
	await page.emulateMedia({ colorScheme: 'light' });
	await page.setViewportSize(DESKTOP);
}
/** At 200 % zoom nothing is cut off sideways and the control can be reached by scrolling. */
async function zoomed(name: string, control: Locator) {
	await page.setViewportSize(ZOOMED);
	// Centred: at this height the floating bottom bar covers the lower edge.
	await centre(control);
	await expect(control).toBeInViewport({ ratio: 1 });
	expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
	await shots(name, { sizes: [ZOOMED], show: control });
}
/** As in the approved draft: 36 px, left of name and text. */
async function expectPictureBesideComment() {
	const comment = page.getByTestId('comment');
	const badge = (await comment.getByTestId('avatar').boundingBox())!;
	expect(Math.round(badge.width)).toBe(36);
	for (const part of [comment.getByTestId('comment-author'), comment.locator('p')])
		expect((await part.boundingBox())!.x).toBeGreaterThanOrEqual(badge.x + badge.width);
}
const profile = () => page.getByTestId('profile-picture');
async function openProfile() {
	await page.goto('/settings');
	await page.getByTestId('settings-link-konto').click();
	await expect(profile()).toBeVisible();
}

test('choose, crop and save with the keyboard alone; the picture replaces the initials without a reload', async () => {
	other = await page.context().newPage();
	await other.goto('/for-you');
	await expect(other.getByTestId('side-panel')).toContainText('AA');

	// The second tab is in front now; a file chooser only opens for the front one.
	await page.bringToFront();
	await openProfile();
	await expect(profile()).toContainText('AA');
	await expect(page.getByTestId('picture-remove')).toHaveCount(0);
	await shots('1-profile-initials', { sizes: [DESKTOP, TABLET, PHONE] });
	await zoomed('1-profile-initials', page.getByTestId('picture-change'));

	// On a phone, choosing a file brings the crop with its buttons into view.
	await page.setViewportSize(PHONE);
	await page.getByTestId('picture-file').setInputFiles({ name: 'rabe.png', mimeType: 'image/png', buffer: picture });
	await expect(page.getByTestId('picture-save')).toBeInViewport({ ratio: 1 });
	await shots('2b-profile-chosen', { sizes: [PHONE] });
	await page.setViewportSize(PHONE);
	await page.getByTestId('picture-cancel').click();
	await page.setViewportSize(DESKTOP);

	await page.getByTestId('picture-change').focus();
	await expect(page.getByTestId('picture-change')).toBeFocused();
	// Enter can arrive before the browser intercepts the file dialog; press again until the chooser is there.
	await expect(async () => {
		const chooser = page.waitForEvent('filechooser', { timeout: 3_000 });
		await page.keyboard.press('Enter');
		await (await chooser).setFiles({ name: 'rabe.png', mimeType: 'image/png', buffer: picture });
	}).toPass({ timeout: 30_000 });
	const frame = page.getByTestId('image-crop');
	await expect(frame).toBeVisible();
	await expect(frame.locator('img')).toHaveJSProperty('complete', true);
	await frame.focus();
	for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowLeft');
	await expect(frame).toHaveAttribute('data-x', '-0.060');
	const size = page.getByRole('slider', { name: 'Größe' });
	await size.focus();
	for (let i = 0; i < 20; i++) await page.keyboard.press('ArrowRight');
	await expect(size).toHaveValue('1.2');
	await shots('2-profile-crop', { sizes: [DESKTOP, TABLET, PHONE], show: page.getByTestId('picture-save') });
	await zoomed('2-profile-crop', page.getByTestId('picture-save'));
	await page.setViewportSize(DESKTOP);
	// Hold the upload back to see the state while saving.
	let release!: () => void;
	const gate = new Promise<void>((resolve) => (release = resolve));
	await page.route('**/v1/me/avatar', async (route) => {
		if (route.request().method() === 'PUT') await gate;
		await route.continue();
	});
	await page.getByTestId('picture-save').focus();
	await page.keyboard.press('Enter');
	await expect(page.getByTestId('picture-save')).toBeDisabled();
	await shots('2c-profile-saving', { sizes: [DESKTOP, TABLET, PHONE], show: page.getByTestId('picture-save') });
	release();

	await expect(frame).toHaveCount(0);
	await expect(profile().getByTestId('avatar-picture')).toBeVisible();
	await expect(page.getByTestId('side-panel').getByTestId('avatar-picture')).toBeVisible();
	await expect(page.getByTestId('picture-remove')).toBeVisible();
	// The second tab learns about it through the live refresh.
	await expect(other.getByTestId('side-panel').getByTestId('avatar-picture')).toBeVisible({ timeout: 40_000 });
	await page.unroute('**/v1/me/avatar');
	await shots('3-profile-saved', { sizes: [DESKTOP, TABLET, PHONE] });
});

test('the picture stands wherever the initials stood', async () => {
	await page.setViewportSize(DESKTOP);
	await page.goto(`/project/${projectID}/list`);
	await expect(page.getByTestId('assignee-chip').getByTestId('avatar-picture').first()).toBeVisible();
	await shots('4-list-assignee');
	await (await inProjectMenu(page, 'share-open')).click();
	await expect(page.getByTestId('owner-row').getByTestId('avatar-picture')).toBeVisible();
	await shots('4b-sharing');
	await page.goto(`/project/${projectID}/list?task=${taskID}`);
	await expect(page.getByTestId('comment').getByTestId('avatar-picture')).toBeVisible();
	await expect(page.getByTestId('comment-composer').getByTestId('avatar-picture')).toBeVisible();
	await expectPictureBesideComment();
	await shots('5-card-comments', { sizes: [DESKTOP, TABLET, PHONE], show: page.getByTestId('comment') });
	await zoomed('5-card-comments', page.getByTestId('comment'));
	await page.setViewportSize(DESKTOP);
	await page.goto('/settings');
	await page.getByTestId('settings-link-verwaltung-konten').click();
	await expect(page.getByTestId(`admin-account-${userID}`).getByTestId('avatar-picture')).toBeVisible();
	await shots('6-admin-accounts');
	await page.setViewportSize(PHONE);
	await page.goto('/for-you');
	await expect(page.getByTestId('account-menu').getByTestId('avatar-picture')).toBeVisible();
	await shots('7-bottom-bar', { sizes: [PHONE] });
});

test('a file that is no picture is refused, and removing brings the initials back', async () => {
	await page.setViewportSize(DESKTOP);
	await openProfile();
	await page.getByTestId('picture-file').setInputFiles({ name: 'x.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg/>') });
	await expect(page.getByRole('alert')).toContainText('Erlaubt sind JPEG, PNG und WebP');
	await page.getByTestId('picture-file').setInputFiles({ name: 'kaputt.png', mimeType: 'image/png', buffer: Buffer.from('kein Bild') });
	await expect(page.getByRole('alert')).toContainText('nicht als Bild lesen');
	await expect(page.getByTestId('image-crop')).toHaveCount(0);
	await expect(page.getByRole('alert')).toBeInViewport({ ratio: 1 });
	await shots('8-profile-error', { sizes: [DESKTOP, TABLET, PHONE], show: page.getByRole('alert') });

	await page.getByTestId('picture-remove').focus();
	await page.keyboard.press('Enter');
	await expect(profile().getByTestId('avatar-picture')).toHaveCount(0);
	await expect(profile()).toContainText('AA');
	await expect(page.getByTestId('side-panel').getByTestId('avatar-picture')).toHaveCount(0);
	await expect(page.getByTestId('side-panel')).toContainText('AA');
	await expect(other.getByTestId('side-panel').getByTestId('avatar-picture')).toHaveCount(0, { timeout: 40_000 });

	// Without a picture the initials stand at the same place beside the comment.
	await page.goto(`/project/${projectID}/list?task=${taskID}`);
	await expect(page.getByTestId('comment')).toContainText('AA');
	await expectPictureBesideComment();
	await shots('9-comment-initials', { sizes: [DESKTOP, TABLET, PHONE], show: page.getByTestId('comment') });
});

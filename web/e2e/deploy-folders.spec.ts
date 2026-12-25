import { expect as playwrightExpect, test } from './support/systemprotokolle';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Locator, Page } from '@playwright/test';
import { signedInPage } from './support/session';
import { chooseMode, openView } from './support/project';

// Card 95F4A4B2: the comparison by folders, against a real SFTP server and a GitHub stand-in (scripts/deploy-folders-e2e.sh).
// All names and files are invented.
const sftpHost = process.env.E2E_FOLDERS_SFTP_HOST;
const sftpPort = process.env.E2E_FOLDERS_SFTP_PORT;
const healthURL = process.env.E2E_FOLDERS_HEALTH_URL;
const shots = process.env.E2E_FOLDERS_SHOTS;
const expect = playwrightExpect.configure({ timeout: 30_000 });
const WIDTHS = [1280, 820, 390];
const SCHEMES = ['light', 'dark'] as const;

/** The server as rclone sees it (remote `e2e:` from the environment of the script). */
const rclone = (...args: string[]) => execFileSync('rclone', args, { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
const serverFiles = () => rclone('lsf', '-R', '--files-only', 'e2e:site').split('\n').filter(Boolean).sort();
const serverFolders = () => rclone('lsf', '-R', '--dirs-only', 'e2e:site').split('\n').filter(Boolean).sort();
const serverText = (path: string) => rclone('cat', `e2e:site/${path}`);

test('mark whole folders, confirm once, undo; more than 500 files in one click', async ({ browser }) => {
	test.skip(!sftpPort || !sftpHost, 'needs scripts/deploy-folders-e2e.sh');
	test.setTimeout(900_000);
	const page = await signedInPage(browser, 'Deploy Tester');
	page.setDefaultTimeout(60_000);
	const api = page.request;
	const project = await (await api.post('/v1/projects', { data: { name: 'Website' } })).json();
	await page.goto('/settings/github');
	await page.getByTestId('github-connect').click();
	await page.getByRole('link', { name: /^Als alice / }).click();
	await expect(page.getByTestId('github-return-status')).toHaveAttribute('data-phase', 'done');
	const { connections } = await (await api.get('/v1/github')).json();
	const mapped = await api.post(`/v1/projects/${project.id}/github-repositories`, {
		data: { connectionID: connections[0].id, repository: 'alice/site' }
	});
	expect(mapped.ok(), await mapped.text()).toBe(true);
	const made = await api.post(`/v1/projects/${project.id}/deploy-targets`, {
		data: {
			name: 'Test', stage: 'test', protocol: 'sftp', host: sftpHost, port: Number(sftpPort),
			basePath: 'site', username: 'deploy', password: 'local-e2e-password', healthURLs: [healthURL]
		}
	});
	expect(made.ok(), await made.text()).toBe(true);
	const target = await made.json();
	const offered = await (await api.post(`/v1/deploy-targets/${target.id}/test`, { data: {} })).json();
	const trusted = await api.post(`/v1/deploy-targets/${target.id}/host-key`, { data: { fingerprint: offered.offeredHostKey.fingerprint } });
	expect(trusted.ok(), await trusted.text()).toBe(true);

	await page.goto(`/project/${project.id}`);
	await chooseMode(page, 'management');
	await openView(page, 'deploy');
	const view = page.getByTestId('deploy-tab');
	const folder = (path: string) => view.locator(`[data-testid="deploy-sync-folder"][data-path="${path}"]`);
	const file = (path: string) => view.locator(`[data-testid="deploy-sync-file"][data-path="${path}"]`);
	const transfer = view.getByTestId('deploy-transfer');
	const approval = view.getByTestId('deploy-approval');
	const confirm = view.getByTestId('deploy-approval-confirm');
	const result = view.getByTestId('deploy-result');
	const refresh = view.getByRole('button', { name: 'Neu vergleichen' });
	const settled = async () => { await expect(refresh).toBeEnabled({ timeout: 120_000 }); };
	const press = (path: string, value: string) => folder(path).getByTestId(`deploy-folder-${value}`);
	await expect(folder('alte-seite')).toBeVisible({ timeout: 90_000 });
	await settled();
	const before = serverFiles();
	const oldSite = before.filter((path) => path.startsWith('alte-seite/'));
	expect(oldSite).toHaveLength(13);

	// The folder rows: name, count, conflicts, protected files; server-only folders say so.
	await expect(folder('alte-seite')).toContainText('Nur Server');
	await expect(folder('alte-seite')).toContainText('13 Dateien · 1 geschützt, bleibt');
	await expect(folder('css')).toContainText('2 Dateien · 1 Konflikt');
	await expect(press('alte-seite', 'delete')).toBeVisible();
	await expect(press('bilder', 'delete')).toHaveCount(0);
	// It starts as the approved sketch does: only the top folders with a decision are open.
	const expanded = (path: string) => folder(path).getByTestId('deploy-folder-toggle');
	for (const path of ['alte-seite', 'css', 'js']) await expect(expanded(path)).toHaveAttribute('aria-expanded', 'true');
	for (const path of ['alte-seite/bilder', 'alte-seite/js', 'bilder', 'aktion', 'logos']) await expect(expanded(path)).toHaveAttribute('aria-expanded', 'false');
	// A folder with nothing but a conflict offers no key that would change nothing.
	await expect(folder('js').getByRole('group')).toHaveCount(0);
	await expect(folder('js')).toContainText('Konflikt: je Datei wählen');
	await capture(page, 'vergleich', { entry: '#a', part: view });

	// On a tablet too, file names in open subfolders stay whole words.
	await expanded('alte-seite/js').click();
	await expanded('aktion').click();
	const desktop = page.viewportSize()!;
	for (const width of WIDTHS) {
		await page.setViewportSize({ width, height: desktop.height });
		for (const path of ['alte-seite/js/jquery.js', 'alte-seite/js/slider.js', 'aktion/banner.webp', 'aktion/flyer.webp']) {
			const name = file(path).getByText(path.slice(path.lastIndexOf('/') + 1), { exact: true });
			await expect.configure({ soft: true }).poll(() => name.evaluate((node) => {
				const range = document.createRange();
				range.selectNodeContents(node);
				return new Set([...range.getClientRects()].map((rect) => Math.round(rect.top))).size;
			}), { message: `${path} on one line at ${width} px`, timeout: 5_000 }).toBe(1);
		}
	}
	await page.setViewportSize(desktop);
	await capture(page, 'unterordner', { part: view });
	await expanded('alte-seite/js').click();
	await expanded('aktion').click();

	// Mixed folders with an empty place (no fetch, no upload): no thumb anywhere.
	await expanded('aktion').click();
	await expanded('logos').click();
	await file('aktion/flyer.webp').getByTestId('deploy-action-skip').click();
	await file('logos/alt-1.png').getByTestId('deploy-action-fetch').click();
	await expect(press('aktion', 'fetch')).toHaveCount(0);
	await expect(press('logos', 'upload')).toHaveCount(0);
	for (const path of ['aktion', 'logos']) await expect(folder(path).locator('.slide-thumb')).toHaveCount(0);
	await capture(page, 'luecken', { part: view });
	await press('aktion', 'skip').click();
	await press('logos', 'skip').click();
	await expanded('aktion').click();
	await expanded('logos').click();

	// Keyboard: close and open with Enter, then Tab to the slider of the folder and press Space on delete.
	const toggle = folder('alte-seite').getByTestId('deploy-folder-toggle');
	await toggle.focus();
	await page.keyboard.press('Enter');
	await expect(toggle).toHaveAttribute('aria-expanded', 'false');
	await expect(file('alte-seite/index.html')).toHaveCount(0);
	await page.keyboard.press('Enter');
	await expect(toggle).toHaveAttribute('aria-expanded', 'true');
	for (let step = 0; step < 3; step++) await page.keyboard.press('Tab');
	await expect(press('alte-seite', 'delete')).toBeFocused();
	await page.keyboard.press('Space');
	await expect(press('alte-seite', 'delete')).toHaveAttribute('aria-pressed', 'true');
	await folder('alte-seite/js').getByTestId('deploy-folder-toggle').click();
	await expect(file('alte-seite/js/jquery.js').getByTestId('deploy-action-delete')).toHaveAttribute('aria-pressed', 'true');
	// What VoiceOver reads: a group named after the folder, keys that say they mean the whole folder.
	const group = folder('alte-seite').getByRole('group', { name: 'Aktion für alte-seite/' });
	await expect(group.getByRole('button', { name: 'Auf dem Server löschen (ganzer Ordner)', pressed: true })).toBeVisible();
	await expect(folder('alte-seite').getByRole('button', { name: 'Ordner alte-seite zuklappen', expanded: true })).toBeVisible();
	// One file afterwards: the folder is mixed, no key pressed, the chosen signs light up.
	await file('alte-seite/index.html').getByTestId('deploy-action-skip').click();
	await expect(press('alte-seite', 'delete')).toHaveAttribute('aria-pressed', 'mixed');
	await expect(press('alte-seite', 'skip')).toHaveAttribute('aria-pressed', 'mixed');
	await capture(page, 'gemischt', { part: view });
	await press('alte-seite', 'delete').click();

	// Only the old site: everything else stays as it is.
	await press('aktion', 'skip').click();
	await press('bilder', 'skip').click();
	await press('css', 'skip').click();
	await file('index.html').getByTestId('deploy-action-skip').click();
	await transfer.click();
	await expect(approval.getByRole('heading')).toHaveText('12 Dateien auf dem Server löschen?');
	await expect(approval.getByTestId('deploy-delete-folders')).toContainText('alte-seite/: 12 Dateien');
	await expect(approval.getByTestId('deploy-delete-folders')).toContainText('1 geschützte Datei bleibt, der Ordner deshalb auch.');
	await expect(confirm).toHaveText('12 Dateien löschen');
	await expect(approval.getByTestId('deploy-approval-source')).toHaveCount(0);
	await capture(page, 'rueckfrage', { entry: '#b', part: view });
	expect(serverFiles()).toEqual(before);
	await confirm.click();
	await expect(result.getByRole('status')).toContainText('synchronisiert', { timeout: 120_000 });
	await settled();
	expect(serverFiles()).toEqual(before.filter((path) => !path.startsWith('alte-seite/') || path === 'alte-seite/zugang.env'));
	expect(serverFolders()).not.toContain('alte-seite/bilder/');
	expect(serverFolders()).not.toContain('alte-seite/js/');
	expect(serverFolders()).toContain('alte-seite/');
	await capture(page, 'geloescht', { part: view });
	await result.getByRole('button', { name: 'Rückgängig', exact: true }).click();
	await expect(result.getByRole('status')).toContainText('zurückgenommen', { timeout: 120_000 });
	await settled();
	expect(serverFiles()).toEqual(before);

	// Upload by folder: files that exist only on the server stay, the conflict is not decided by the folder.
	const conflictBefore = serverText('css/styles.css');
	await page.reload();
	await expect(folder('bilder')).toBeVisible({ timeout: 90_000 });
	await settled();
	await press('aktion', 'skip').click();
	await press('bilder', 'skip').click();
	await file('index.html').getByTestId('deploy-action-skip').click();
	await press('css', 'skip').click();
	await press('bilder', 'upload').click();
	await press('css', 'upload').click();
	await expect(file('css/styles.css').getByTestId('deploy-action-skip')).toHaveAttribute('aria-pressed', 'true');
	await expect(transfer).toHaveText('3 Änderungen mit Test synchronisieren');
	await transfer.click();
	await expect(result.getByRole('status')).toContainText('synchronisiert', { timeout: 120_000 });
	await settled();
	expect(serverText('bilder/kopf.webp')).toBe('neues Kopfbild\n');
	expect(serverText('bilder/team.webp')).toBe('neues Teambild\n');
	expect(serverText('bilder/kopf-alt.jpg')).toBe('altes Kopfbild\n');
	expect(serverText('css/styles.css')).toBe(conflictBefore);

	// Fetch by folder: one click, one pull request.
	await press('aktion', 'skip').click();
	await press('alte-seite', 'fetch').click();
	await file('index.html').getByTestId('deploy-action-skip').click();
	await transfer.click();
	await expect(view.getByTestId('deploy-branch-result')).toContainText('Pull Request #1', { timeout: 120_000 });
	await settled();
	// Nothing is selected afterwards: the bar does not count "0 hochladen".
	await expect.soft(view.getByTestId('deploy-action-bar')).not.toContainText('0 hochladen');
	await capture(page, 'geholt', { part: view });

	// More than 500 files (two passes of the server): one click, one question, one undo.
	const many = mkdtempSync(join(tmpdir(), 'folders-many-'));
	try {
		for (let index = 0; index < 520; index++) {
			const sub = join(many, `jahr-${2020 + (index % 4)}`);
			mkdirSync(sub, { recursive: true });
			writeFileSync(join(sub, `bild-${String(index).padStart(3, '0')}.txt`), `Bild ${index}\n`);
		}
		rclone('copy', many, 'e2e:site/archiv');
	} finally {
		rmSync(many, { recursive: true, force: true });
	}
	const full = serverFiles();
	await page.reload();
	await expect(folder('archiv')).toContainText('520 Dateien', { timeout: 120_000 });
	await settled();
	await expect(folder('archiv').getByTestId('deploy-folder-toggle')).toHaveAttribute('aria-expanded', 'false');
	await press('aktion', 'skip').click();
	await press('bilder', 'skip').click();
	// Only the conflict is left below css: no slider any more, the folder says to decide per file.
	await expect(folder('css')).toContainText('Konflikt: je Datei wählen');
	await file('index.html').getByTestId('deploy-action-skip').click();
	await press('archiv', 'delete').click();
	await transfer.click();
	await expect(confirm).toHaveText('520 Dateien löschen', { timeout: 180_000 });
	await capture(page, 'gross-rueckfrage', { part: view });
	await confirm.click();
	await expect(result.getByRole('status')).toContainText('synchronisiert', { timeout: 300_000 });
	await settled();
	expect(serverFiles()).toEqual(full.filter((path) => !path.startsWith('archiv/')));
	expect(serverFolders().filter((path) => path.startsWith('archiv/'))).toEqual([]);
	expect(serverText('css/styles.css')).toBe(conflictBefore);
	expect(serverFiles()).toContain('alte-seite/zugang.env');
	await result.getByRole('button', { name: 'Rückgängig', exact: true }).click();
	await expect(result.getByRole('status')).toContainText('zurückgenommen', { timeout: 300_000 });
	await settled();
	expect(serverFiles()).toEqual(full);

	// A search narrows what a folder touches, and the page says so.
	await view.getByRole('textbox', { name: 'Datei suchen' }).fill('foto');
	await expect(view.getByTestId('deploy-folder-narrowed')).toBeVisible();
	await capture(page, 'suche', { part: view });
});

/**
 * Pictures of this state: the whole page in both sizes and schemes, and the built part beside the approved design
 * (`entry`: the section of the design that shows the same state).
 */
async function capture(page: Page, name: string, { entry, part }: { entry?: string; part: Locator }) {
	if (!shots) return;
	mkdirSync(shots, { recursive: true });
	const style = await page.addStyleTag({ content: '*, *::before, *::after { transition: none !important; animation: none !important; }' });
	const viewport = page.viewportSize()!;
	for (const width of WIDTHS) {
		for (const colorScheme of SCHEMES) {
			await page.setViewportSize({ width, height: width < 600 ? 844 : 900 });
			await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
			await expect(page.locator('html')).toHaveClass(colorScheme === 'dark' ? /\bdark\b/ : /^(?!.*\bdark\b)/);
			const height = await page.evaluate(() => document.documentElement.scrollHeight);
			await page.setViewportSize({ width, height: Math.max(height, width < 600 ? 844 : 900) });
			await page.evaluate(() => window.scrollTo(0, 0));
			await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
			const suffix = `${width}-${colorScheme}`;
			await page.screenshot({ path: join(shots, `${name}-${suffix}.png`), fullPage: true, animations: 'disabled' });
			if (entry) await beside(page, entry, await part.screenshot({ animations: 'disabled' }), width, colorScheme, join(shots, `entwurf-neben-bau-${name}-${suffix}.png`));
		}
	}
	await style.evaluate((node) => (node as HTMLElement).remove());
	await page.setViewportSize(viewport);
}

async function beside(page: Page, entry: string, built: Buffer, width: number, colorScheme: 'light' | 'dark', path: string) {
	const font = readFileSync('node_modules/@fontsource-variable/geist/files/geist-latin-wght-normal.woff2').toString('base64');
	const context = await page.context().browser()!.newContext({ viewport: { width, height: 900 }, colorScheme });
	try {
		const design = await context.newPage();
		await design.setContent(readFileSync('../docs/skizzen/deploy-folders.html', 'utf8'));
		await design.addStyleTag({ content: `@font-face { font-family: 'Geist'; src: url(data:font/woff2;base64,${font}) format('woff2'); font-weight: 100 900; }` });
		await design.evaluate((dark) => {
			document.body.style.background = dark ? '#111214' : '#eceef1';
			document.body.style.color = dark ? '#f3f3f1' : '#15161a';
			for (const block of document.querySelectorAll('.tl')) block.classList.toggle('light', !dark);
		}, colorScheme === 'dark');
		await design.evaluate(() => document.fonts.ready);
		const drawn = await design.locator(entry).screenshot();
		const sheet = await context.newPage();
		await sheet.setViewportSize({ width: width * 2 + 72, height: 900 });
		const column = (label: string, image: Buffer) =>
			`<figure style="margin:0;width:${width}px"><figcaption style="font:600 18px system-ui;margin-bottom:10px">${label}</figcaption><img style="display:block;max-width:${width}px" src="data:image/png;base64,${image.toString('base64')}"></figure>`;
		await sheet.setContent(`<body style="margin:24px;background:#8a8d94;color:#000;display:flex;gap:24px;align-items:flex-start">${column('Entwurf', drawn)}${column('Gebaut', built)}</body>`);
		await sheet.screenshot({ path, fullPage: true });
	} finally {
		await context.close();
	}
}

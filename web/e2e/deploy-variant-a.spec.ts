import { expect as playwrightExpect, test } from './support/systemprotokolle';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { textContrast } from './support/contrast';
import { signedInPage } from './support/session';

const sftpPort = process.env.E2E_VARIANT_SFTP_PORT;
const site = process.env.E2E_VARIANT_SITE;
const screenshots = process.env.E2E_VARIANT_SHOTS;
const sftpContainer = process.env.E2E_VARIANT_SFTP_CONTAINER;
const bare = process.env.E2E_VARIANT_BARE;
// The disposable SFTP server and the local GitHub fixture can be slow on a busy runner.
const expect = playwrightExpect.configure({ timeout: 30_000 });

test('testSelectedNewFileIsUploaded: transfer the selected PHP files and undo a failed HTTP check', async ({ browser, request }) => {
	test.skip(!sftpPort || !site, 'needs scripts/deploy-variant-a-e2e.sh');
	test.setTimeout(600_000);
	const page = await signedInPage(browser, 'Deploy Tester');
	const api = page.request;
	const project = await (await api.post('/v1/projects', { data: { name: 'Beispielprojekt' } })).json();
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
			name: 'Test', stage: 'test', protocol: 'sftp', host: '127.0.0.1', port: Number(sftpPort),
			basePath: 'site', username: 'deploy', password: 'local-e2e-password', healthURLs: [new URL('/api/status.php', site).href, site]
		}
	});
	expect(made.status(), await made.text()).toBe(201);
	const { id } = await made.json();
	const connection = await (await api.post(`/v1/deploy-targets/${id}/test`, { data: {} })).json();
	const confirmed = await api.post(`/v1/deploy-targets/${id}/host-key`, {
		data: { fingerprint: connection.offeredHostKey.fingerprint }
	});
	expect(confirmed.ok(), await confirmed.text()).toBe(true);

	await page.goto(`/project/${project.id}`);
	await page.getByTestId('display-menu').click();
	await page.getByTestId('mode-management').click();
	await page.keyboard.press('Escape');
	await expect(page.getByTestId('project-tabs').getByRole('tab')).toHaveText(['Aufgaben', 'Überblick', 'Chat', 'Deploy']);
	const view = page.getByTestId('deploy-tab');
	const mainPage = page;
	const transfer = view.getByTestId('deploy-transfer');
	const result = view.getByTestId('deploy-result');
	const refresh = view.getByRole('button', { name: 'Neu vergleichen' });
	const dependency = view.locator('[data-testid="deploy-sync-file"][data-path="z/feature.php"]');
	async function capture(name: string, widths = [390, 1280], contrast = false, page = mainPage) {
		if (!screenshots) return;
		mkdirSync(screenshots, { recursive: true });
		// No colour transition may be caught half way (abnahme f-84961703, B2).
		await page.addStyleTag({ content: '*, *::before, *::after { transition: none !important; animation: none !important; }' });
		for (const width of widths) {
			for (const colorScheme of ['light', 'dark'] as const) {
				const base = width < 600 ? 844 : 900;
				await page.setViewportSize({ width, height: base });
				await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
				await expect(page.locator('html')).toHaveClass(colorScheme === 'dark' ? /\bdark\b/ : /^(?!.*\bdark\b)/);
				await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
				// Grow the window to the content (also on the computer, so the sidebar reaches down, B8) and never past it (B3).
				const height = await page.evaluate(() => document.documentElement.scrollHeight);
				if (height > base) await page.setViewportSize({ width, height });
				const after = await page.evaluate(() => document.documentElement.scrollHeight);
				console.log(`BILD ${name}-${width}-${colorScheme}: ${height} px, danach ${after} px`);
				expect.soft(after, `${name} ${width}px grows with the window`).toBeLessThanOrEqual(Math.max(height, base) + 2);
				await page.evaluate(() => window.scrollTo(0, 0));
				await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
				if (contrast) {
					const ratio = await textContrast(view.getByTestId('deploy-approval-confirm'));
					expect(ratio).toBeGreaterThanOrEqual(4.5);
					console.log(`KONTRAST Wiederherstellen ${width}px ${colorScheme} ${ratio.toFixed(2)}:1`);
				}
				await page.screenshot({ path: join(screenshots, `${name}-${width}-${colorScheme}.png`), fullPage: true, animations: 'disabled' });
			}
		}
	}
	// Card 3B419B1C: a guarded and a silenced include are no prerequisite. Own project and folder, so nothing else is on screen.
	{
		const form = await (await api.post('/v1/projects', { data: { name: 'Website' } })).json();
		const mappedForm = await api.post(`/v1/projects/${form.id}/github-repositories`, {
			data: { connectionID: connections[0].id, repository: 'alice/site' }
		});
		expect(mappedForm.ok(), await mappedForm.text()).toBe(true);
		const formPage = new URL('/formular/bewerbung-form/dialog.php', site).href;
		const formTarget = await (await api.post(`/v1/projects/${form.id}/deploy-targets`, {
			data: {
				name: 'Test', stage: 'test', protocol: 'sftp', host: '127.0.0.1', port: Number(sftpPort),
				basePath: 'site/formular', username: 'deploy', password: 'local-e2e-password', healthURLs: [formPage]
			}
		})).json();
		const offered = await (await api.post(`/v1/deploy-targets/${formTarget.id}/test`, { data: {} })).json();
		const trusted = await api.post(`/v1/deploy-targets/${formTarget.id}/host-key`, {
			data: { fingerprint: offered.offeredHostKey.fingerprint }
		});
		expect(trusted.ok(), await trusted.text()).toBe(true);
		// Without a limit a missing control hangs the whole run instead of naming itself.
		page.setDefaultTimeout(60_000);
		await page.goto(`/project/${form.id}`);
		await page.getByTestId('display-menu').click();
		await page.getByTestId('mode-management').click();
		await page.keyboard.press('Escape');
		await page.getByRole('tab', { name: 'Deploy' }).click();
		// The first comparison (default branch) has to finish, or its arrival closes "Stand ändern" again.
		await expect(view.getByTestId('deploy-sync-source')).toHaveText('Lokal: GitHub alice/site, main');
		await expect(refresh).toBeEnabled();
		await view.getByText('Stand ändern', { exact: true }).click();
		await view.getByTestId('deploy-source-branch').selectOption('formular');
		await refresh.click();
		await expect(view.getByTestId('deploy-sync-source')).toHaveText('Lokal: GitHub alice/site, formular');
		const row = view.locator('[data-testid="deploy-sync-file"][data-path="bewerbung-form/dialog.php"]');
		await expect(row).toBeVisible();
		await capture('formular-frei');
		await expect(view).not.toContainText('Benötigt auf dem Server');
		await expect(view).not.toContainText('jobs-quelle.local.php');
		await expect(view.getByRole('alert')).toHaveCount(0);
		await expect(transfer).toHaveText('1 Änderung mit Test synchronisieren');
		await expect(transfer).toBeEnabled();
		await transfer.click();
		await expect(result.getByRole('status')).toContainText('Die geprüften Seiten sind erreichbar', { timeout: 75_000 });
		expect(await (await request.get(formPage)).text()).toBe('Formular mit API');
		await expect(refresh).toBeEnabled({ timeout: 30_000 });
		await capture('formular-hochgeladen');
	}
	await page.goto(`/project/${project.id}`);
	await expect(page.getByTestId('project-tabs').getByRole('tab')).toHaveText(['Aufgaben', 'Überblick', 'Chat', 'Deploy']);

	// Hold the real compare request so the browser can inspect step 2 before the server answers.
	const compareURL = `**/v1/deploy-targets/${id}/compare`;
	const pendingCompare = Promise.withResolvers<void>();
	await page.route(compareURL, async (route) => {
		await pendingCompare.promise;
		await route.continue();
	}, { times: 1 });
	await page.getByRole('tab', { name: 'Deploy' }).click();
	const loading = view.getByTestId('deploy-compare-loading');
	try {
		await expect(loading).toContainText('Schritt 2 von 2');
		const progress = loading.getByRole('progressbar');
		expect.soft(await progress.evaluate((bar: HTMLProgressElement) => bar.position), 'ongoing step 2 must not look complete').toBeLessThan(1);
		await capture('laden');
	} finally {
		pendingCompare.resolve();
	}
	await expect(loading).toHaveCount(0);
	await expect(dependency).toHaveAttribute('data-status', 'new');
	await expect(dependency).toContainText('Geändert am');
	const exclusions = view.getByText('1 Datei ausgeschlossen', { exact: true });
	await exclusions.click();
	await expect(view.getByText('docs/example.txt', { exact: true })).toBeVisible();
	await exclusions.click();
	await expect(transfer).toHaveText('5 Änderungen mit Test synchronisieren');

	// Plan and request one real new file, then open the same proposal from the history.
	const planned = await api.post(`/v1/deploy-targets/${id}/plans`, {
		data: { repository: 'alice/site', ref: 'main', only: ['z/output.php'], note: 'Ausgabe für die Startseite ergänzen' }
	});
	expect(planned.ok(), await planned.text()).toBe(true);
	const { plan: proposal } = await planned.json();
	const requested = await api.post(`/v1/deploy-plans/${proposal.id}/request`, { data: {} });
	expect(requested.ok(), await requested.text()).toBe(true);
	await view.getByRole('button', { name: 'Verlauf', exact: true }).click();
	await view.getByTestId('deploy-plans-back').click();
	const pending = view.getByTestId('deploy-pending');
	const reviewButton = pending.getByRole('button', { name: 'Vorschlag prüfen' });
	await expect(reviewButton).toBeVisible();
	const comparePath = view.getByRole('button', { name: /^z\/output\.php ·/ });
	const compareChip = view.locator('[data-testid="deploy-sync-file"][data-path="z/output.php"]').getByText('Neu', { exact: true });
	const compareFont = await comparePath.evaluate((node) => getComputedStyle(node).fontFamily);
	const compareChipBackground = await compareChip.evaluate((node) => getComputedStyle(node).backgroundColor);
	const compareButtonBackground = await reviewButton.evaluate((node) => getComputedStyle(node).backgroundColor);
	await capture('vorschlag-abgleich');

	await view.getByRole('button', { name: 'Verlauf', exact: true }).click();
	const history = view.getByTestId('deploy-plans');
	const proposed = history.locator(`[data-plan-id="${proposal.id}"]`);
	const plannedFile = proposed.getByTestId('deploy-plan-file');
	const fileHeading = proposed.locator('summary').filter({ hasText: 'Dateien (1)' });
	const historyButton = proposed.getByRole('button', { name: 'Vorschlag prüfen' });
	await expect(plannedFile).toContainText('z/output.php');
	expect.soft(await plannedFile.getByText('z/output.php', { exact: true }).evaluate((node) => getComputedStyle(node).fontFamily)).toBe(compareFont);
	expect.soft(await fileHeading.evaluate((node) => getComputedStyle(node).textTransform)).toBe('none');
	const chip = plannedFile.getByText(/^neu$/i);
	expect.soft(await chip.textContent()).toBe('Neu');
	expect.soft(await chip.evaluate((node) => getComputedStyle(node).backgroundColor)).toBe(compareChipBackground);
	expect.soft(await historyButton.evaluate((node) => getComputedStyle(node).backgroundColor)).toBe(compareButtonBackground);
	await capture('verlauf-vorschlag');
	await historyButton.focus();
	await page.keyboard.press('Enter');
	await expect(view.getByTestId('deploy-approval').getByRole('heading')).toBeFocused();
	await view.getByTestId('deploy-approval-cancel').click();
	await expect(proposed.getByTestId('deploy-plan-state')).toHaveText('abgebrochen');
	await view.getByTestId('deploy-plans-back').click();
	if (screenshots) {
		const index = view.locator('[data-testid="deploy-sync-file"][data-path="index.php"]');
		await index.getByTestId('deploy-sync-open').click();
		await expect(view.getByTestId('deploy-diff')).toContainText('Grün kommt auf den Server');
		await capture('abgleich', [320, 390, 1280]);
		await view.getByTestId('deploy-diff-close').click();
	}

	const action = dependency.getByRole('combobox');
	await action.selectOption('skip');
	await expect(transfer).toBeDisabled();
	await expect(view.getByRole('alert')).toContainText('z/feature.php');
	await capture('fehlende-abhaengigkeit-sftp');
	expect(await (await request.get(site)).text()).toBe('before');
	await action.selectOption('upload');
	await transfer.click();
	await expect(result.getByRole('status')).toContainText('Die geprüften Seiten sind erreichbar', { timeout: 75_000 });
	expect(await (await request.get(site)).text()).toBe('ready');
	await expect(view.getByTestId('deploy-sync-source')).toHaveText('Lokal: GitHub alice/site, main');
	await expect(refresh).toBeEnabled({ timeout: 30_000 });
	await capture('http-200');
	await view.getByText('Stand ändern', { exact: true }).click();
	const branch = view.getByTestId('deploy-source-branch');
	await branch.selectOption('broken', { timeout: 10_000 });
	await expect(branch).toHaveValue('broken');
	await refresh.click();
	await expect(view.getByTestId('deploy-sync-source')).toHaveText('Lokal: GitHub alice/site, broken');
	await expect(transfer).toHaveText('1 Änderung mit Test synchronisieren');
	await transfer.click();
	await expect(result.getByRole('alert')).toContainText('HTTP 500', { timeout: 75_000 });
	expect((await request.get(site)).status()).toBe(500);
	const healthyPage = new URL('/api/status.php', site).href;
	expect((await request.get(healthyPage)).status()).toBe(200);
	const affected = result.getByRole('link', { name: 'Seite öffnen' });
	await expect(affected).toHaveAttribute('href', site);
	const [failedPage] = await Promise.all([page.waitForEvent('popup'), affected.click()]);
	await failedPage.waitForLoadState();
	expect(failedPage.url()).toBe(site);
	await failedPage.close();
	console.log('LINKZIEL Erste Prüfadresse antwortet 200, „Seite öffnen“ öffnet die zweite Adresse mit 500.');
	await expect(refresh).toBeEnabled({ timeout: 30_000 });
	await capture('http-500');
	await view.getByRole('button', { name: 'Rückgängig', exact: true }).click();
	await expect(result.getByRole('status')).toContainText('zurückgenommen', { timeout: 75_000 });
	expect(await (await request.get(site)).text()).toBe('ready');
	await expect(refresh).toBeEnabled({ timeout: 30_000 });
	await expect(view.getByText('Wegen eines Seitenfehlers zurückgenommen.', { exact: false })).toBeVisible();
	await expect(transfer).toHaveText('Nichts zu synchronisieren');
	await expect(view.getByRole('button', { name: 'Zurückgenommenen Stand wiederherstellen' })).toBeVisible();
	await capture('rueckweg');
	await view.getByRole('button', { name: 'Zurückgenommenen Stand wiederherstellen' }).click();
	await expect(view.getByTestId('deploy-approval')).toContainText('Zurückgenommenen Stand auf Test wiederherstellen?');
	await expect(view.getByTestId('deploy-approval').getByRole('heading')).toBeFocused();
	const source = view.getByTestId('deploy-approval-source');
	expect.soft(await source.innerText()).toMatch(/^Stand: [0-9a-f]{7} · Kontaktseite aktualisieren$/);
	expect.soft(await view.getByTestId('deploy-approval').getByText(/Geplant von/).count()).toBe(0);
	await capture('wiederherstellen-bestaetigen', [390, 1280], true);
	await view.getByRole('button', { name: 'Abbrechen' }).click();
	await expect(view.getByTestId('deploy-approval')).toHaveCount(0);
	expect(await (await request.get(site)).text()).toBe('ready');

	// Card 2A6C8D83: really restore it. The result has to say „wiederhergestellt“ and offer „Rückgängig“, and one step further
	// back it says „zurückgenommen“ again. `.ok` lets the restored page answer 200, only for this round trip.
	const flag = (command: 'touch' | 'rm') => execFileSync('docker', ['exec', sftpContainer!, command, '/home/deploy/site/.ok']);
	const approve = page.getByTestId('deploy-approval-confirm');
	await view.getByRole('button', { name: 'Zurückgenommenen Stand wiederherstellen' }).click();
	await expect(approve).toHaveText('Freigeben: auf Test wiederherstellen');
	flag('touch');
	await approve.click();
	await expect(result.getByRole('status')).toContainText('Änderungen auf Test wiederhergestellt.', { timeout: 75_000 });
	await expect(refresh).toBeEnabled({ timeout: 30_000 });
	await expect(result.getByRole('button', { name: 'Zurückgenommenen Stand wiederherstellen' })).toHaveCount(0);
	await capture('wiederhergestellt');
	await result.getByRole('button', { name: 'Rückgängig', exact: true }).click();
	await expect(view.getByTestId('deploy-approval')).not.toContainText('wiederherstellen?');
	await approve.click();
	await expect(result.getByRole('status')).toContainText('Änderungen auf Test zurückgenommen.', { timeout: 75_000 });
	await expect(result.getByRole('button', { name: 'Zurückgenommenen Stand wiederherstellen' })).toBeVisible();
	await expect(refresh).toBeEnabled({ timeout: 30_000 });
	flag('rm');
	expect(await (await request.get(site)).text()).toBe('ready');

	await view.getByText('Stand ändern', { exact: true }).click();
	await branch.selectOption('partial');
	await refresh.click();
	await expect(view.getByTestId('deploy-sync-source')).toHaveText('Lokal: GitHub alice/site, partial');
	const css = view.locator('[data-testid="deploy-sync-file"][data-path="style.css"]');
	await css.getByTestId('deploy-sync-open').click();
	const diff = view.getByTestId('deploy-diff');
	await diff.getByRole('button', { name: 'CSS-Regeln' }).click();
	await expect(diff.getByRole('button', { name: 'CSS-Regeln' })).toHaveAttribute('aria-pressed', 'true');
	await expect(diff).toContainText('body { color: green; }');
	await capture('css-regeln');
	await diff.getByRole('button', { name: 'Zeilen' }).click();
	await diff.getByRole('button', { name: 'Nur diesen Abschnitt übernehmen' }).click();
	await expect(css).toContainText('Ein Abschnitt ausgewählt');
	await capture('abschnitt-ausgewaehlt');
	await transfer.click();
	await expect(result.getByRole('status')).toContainText('Die geprüften Seiten sind erreichbar', { timeout: 75_000 });
	const transferredCSS = await (await request.get(new URL('/style.css', site).href)).text();
	expect(transferredCSS).toContain('body { color: green; }');
	expect(transferredCSS).toContain('footer { color: red; }');

	const unchecked = await api.patch(`/v1/deploy-targets/${id}`, { data: { healthURLs: [] } });
	expect(unchecked.ok(), await unchecked.text()).toBe(true);
	await page.reload();
	await expect(view).toContainText('Ohne Prüfadresse prüft Todolino');
	await view.getByText('Stand ändern', { exact: true }).click();
	await branch.selectOption('partial');
	await refresh.click();
	await expect(transfer).toHaveText('1 Änderung mit Test synchronisieren');
	await transfer.click();
	await expect(result.getByRole('status')).toContainText('Ohne Prüfadresse prüft Todolino', { timeout: 75_000 });
	expect(await (await request.get(new URL('/style.css', site).href)).text()).toContain('footer { color: green; }');

	await page.reload();
	await expect(view.getByTestId('deploy-sync-source')).toHaveText('Lokal: GitHub alice/site, main');
	await css.getByRole('combobox').selectOption('fetch');
	await transfer.click();
	const pull = view.getByTestId('deploy-branch-result');
	await expect(pull).toContainText('Pull Request #1', { timeout: 75_000 });
	await expect(pull.getByRole('link', { name: /Prüfkarte/ })).toBeVisible();
	await capture('holen-pull-request-sftp');

	// Card 6D52838B: what the repository knows locks nothing; a newer proposal replaces the older one. A designer changed index.php
	// on the server; the change was merged into the branch "historie", which then went on. dialog/index.php was changed on the
	// server by somebody else and is nowhere in the repository.
	if (sftpContainer && bare) {
		const work = mkdtempSync(join(tmpdir(), 'historie-'));
		const git = (...args: string[]) => execFileSync('git', ['-C', work, '-c', 'user.name=E2E', '-c', 'user.email=e2e@example.invalid', ...args]);
		execFileSync('git', ['clone', '-q', '-b', 'main', bare, work]);
		git('switch', '-q', '-c', 'historie');
		writeFileSync(join(work, 'index.php'), "<?php echo 'Designer';\n");
		git('commit', '-qam', 'Server-Änderung übernommen');
		writeFileSync(join(work, 'index.php'), "<?php echo 'Designer und neu';\n");
		git('commit', '-qam', 'weiter');
		git('push', '-q', 'origin', 'historie');
		rmSync(work, { recursive: true, force: true });
		const onServer = (script: string) => execFileSync('docker', ['exec', sftpContainer, 'sh', '-c', script]).toString();
		onServer("cd /home/deploy/site && printf \"<?php echo 'Designer';\\n\" > index.php");
		const propose = async (note: string) => {
			const made = await api.post(`/v1/deploy-targets/${id}/plans`, { data: { repository: 'alice/site', ref: 'historie', note } });
			expect(made.ok(), await made.text()).toBe(true);
			const { plan } = await made.json();
			const asked = await api.post(`/v1/deploy-plans/${plan.id}/request`, { data: {} });
			expect(asked.ok(), await asked.text()).toBe(true);
			return { id: plan.id as string, replaced: (await asked.json()).replaced as string[] | undefined };
		};
		// Normal case: the server only holds what the repository knows. The proposal replaces it without a lock.
		const older = await propose('Erster Vorschlag');
		await view.getByRole('button', { name: 'Verlauf', exact: true }).click();
		const replacedCard = history.locator(`[data-plan-id="${older.id}"]`);
		await expect(replacedCard.getByTestId('deploy-plan-state')).toHaveText('wartet auf Freigabe');
		await expect(replacedCard.getByTestId('deploy-plan-file').filter({ has: page.getByText('index.php', { exact: true }) })).toContainText('Ersetzt alten Stand');
		await expect(replacedCard.getByTestId('deploy-plan-locked')).toHaveCount(0);
		await capture('normalfall-ohne-sperre');
		await view.getByTestId('deploy-plans-back').click();

		// Somebody else changes dialog/index.php directly on the server: the next proposal replaces the first and is locked.
		onServer("printf 'fremd vom Server\\n' > /home/deploy/site/dialog/index.php");
		const newer = await propose('Zweiter Vorschlag');
		expect(newer.replaced).toEqual([older.id]);
		// The compare view says that the waiting proposal is locked and by what (abnahme f-84961703, B1).
		await view.getByRole('button', { name: 'Verlauf', exact: true }).click();
		await view.getByTestId('deploy-plans-back').click();
		await expect(pending.getByTestId('deploy-pending-locked')).toHaveText('Gesperrt: 1 Server-Änderung, steht nicht im Repo');
		await expect(pending.getByRole('listitem')).toHaveCount(1);
		await capture('abgleich-wartet-gesperrt');

		await view.getByRole('button', { name: 'Verlauf', exact: true }).click();
		const card = history.locator(`[data-plan-id="${newer.id}"]`);
		await expect(replacedCard.getByTestId('deploy-plan-state')).toHaveText('überholt');
		await expect(replacedCard.getByTestId('deploy-plan-superseded')).toHaveText(/^Ersetzt durch den neueren Vorschlag von Deploy Tester \(\d{2}\.\d{2}\.\d{2}, \d{2}:\d{2}\)\.$/);
		await expect(replacedCard.getByRole('button', { name: 'Vorschlag prüfen' })).toHaveCount(0);
		await expect(card.getByTestId('deploy-plan-state')).toHaveText('wartet auf Freigabe');
		// The merged designer change is a known state: no lock, it is simply replaced.
		await expect(card.getByTestId('deploy-plan-file').filter({ has: page.getByText('index.php', { exact: true }) })).toContainText('Ersetzt alten Stand');
		// The foreign change locks and is explained in plain words, with the diff and a way to keep it. One name: Server-Änderung (B6).
		await expect(card.getByTestId('deploy-plan-blocker')).toHaveCount(1);
		await expect(card.getByTestId('deploy-plan-blocker')).toContainText('dialog/index.php: Server-Änderung, steht nicht im Repo');
		await expect(card.getByTestId('deploy-plan-file').filter({ has: page.getByText('dialog/index.php', { exact: true }) })).toContainText('Server-Änderung');
		await expect(card.getByTestId('deploy-plan-explain-what')).toHaveText('Jemand hat dialog/index.php direkt auf dem Server geändert. Diese Fassung steht nirgends im Repo, auch nicht in älteren Ständen.');
		await expect(card.getByTestId('deploy-plan-explain-loss')).toContainText('Geht verloren? Beim Überschreiben ja');
		await expect(card.getByTestId('deploy-plan-explain-advice')).toContainText('Empfehlung: Hol die Änderung als Pull Request ins Repo');
		// The way to overwrite is named and sits on the same card (B4).
		await expect(card.getByTestId('deploy-plan-explain-override')).toHaveText('Soll die Änderung weg: „Vorschlag prüfen“ öffnen, dort „Server-Änderung überschreiben“ anhaken und freigeben.');
		await expect(card.getByRole('button', { name: 'Vorschlag prüfen' })).toBeVisible();
		// "Unterschied ansehen" is a button with a frame and a 44 px target on the phone (B5).
		await page.setViewportSize({ width: 390, height: 844 });
		// The phone layout needs a moment after the resize; measuring at once gave the desktop height (36 px) on a slow runner.
		await expect.poll(async () => (await card.getByTestId('deploy-plan-diff').boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
		expect(await card.getByTestId('deploy-plan-diff').evaluate((node) => getComputedStyle(node).borderTopWidth)).not.toBe('0px');
		await capture('vorschlag-ueberholt-sperre');
		await card.getByTestId('deploy-plan-diff').click();
		await expect(card.getByTestId('deploy-diff')).toContainText('fremd vom Server');
		// One difference: nothing to jump to, no "Nächster Unterschied" (abnahme R2, B3).
		await expect(card.getByTestId('deploy-diff-count')).toHaveText('Unterschiede: 1');
		await expect(card.getByTestId('deploy-diff-next')).toHaveCount(0);
		await capture('sperre-unterschied');
		await card.getByTestId('deploy-plan-diff').click();

		// The standard way: compare view, "Vorschlag prüfen", approval. It explains the same and offers the same (B1).
		await view.getByTestId('deploy-plans-back').click();
		await pending.getByRole('button', { name: 'Vorschlag prüfen' }).click();
		const approvalBox = view.getByTestId('deploy-approval');
		const lock = approvalBox.getByTestId('deploy-plan-locked');
		await expect(lock.getByTestId('deploy-plan-explain-what')).toHaveText('Jemand hat dialog/index.php direkt auf dem Server geändert. Diese Fassung steht nirgends im Repo, auch nicht in älteren Ständen.');
		await expect(lock.getByTestId('deploy-plan-explain-loss')).toContainText('Todolino sichert sie vorher');
		await expect(lock.getByTestId('deploy-plan-explain-override')).toHaveText('Soll die Änderung weg: unten „Server-Änderung überschreiben“ anhaken und freigeben.');
		await expect(lock.getByTestId('deploy-plan-diff')).toBeVisible();
		await expect(lock.getByTestId('deploy-plan-fetch')).toBeVisible();
		await expect(lock.getByTestId('deploy-plan-override')).toBeVisible();
		await expect(approvalBox.getByTestId('deploy-approval-confirm')).toBeDisabled();
		await capture('freigabe-gesperrt');
		await lock.getByTestId('deploy-plan-diff').click();
		await expect(lock.getByTestId('deploy-diff')).toContainText('fremd vom Server');
		await capture('freigabe-gesperrt-unterschied', [390]);
		await lock.getByTestId('deploy-plan-diff').click();

		// "Als Pull Request holen" takes the foreign change into the repository; nothing is written to the server.
		await lock.getByTestId('deploy-plan-fetch').click();
		await expect(approvalBox).toHaveCount(0);
		await expect(pull).toContainText('Pull Request #2', { timeout: 75_000 });
		// Abnahme R2, B1: the waiting proposal names the pull request and the next step.
		await expect(pending.getByTestId('deploy-pending-locked')).toHaveText('Gesperrt: Server-Änderung liegt im Pull Request #2. Zusammenführen, dann neu vorschlagen');
		await capture('nach-pull-request');
		expect(onServer('cat /home/deploy/site/dialog/index.php /home/deploy/site/index.php')).toBe("fremd vom Server\n<?php echo 'Designer';\n");

		// The lock with the pull request open: a link to #2 instead of a second fetch, the next step and who takes it.
		await pending.getByRole('button', { name: 'Vorschlag prüfen' }).click();
		const prLock = approvalBox.getByTestId('deploy-plan-locked');
		await expect(prLock.getByTestId('deploy-plan-inpr')).toHaveText('Im Pull Request #2');
		await expect(prLock.getByTestId('deploy-plan-inpr')).toHaveAttribute('href', /\/pull\/2$/);
		await expect(prLock.getByTestId('deploy-plan-fetch')).toHaveCount(0);
		await expect(prLock.getByTestId('deploy-plan-explain-advice')).toHaveText('Nächster Schritt: Pull Request #2 auf GitHub zusammenführen. Das macht, wer im Repo schreiben darf. Danach hier „Neu vorschlagen“ (wer das Projekt bearbeiten darf): Der neue Vorschlag ist dann ohne Sperre.');
		await expect(prLock.getByTestId('deploy-plan-repropose')).toHaveText('Zusammengeführt? Neu vorschlagen');
		// B2: the same chips as the history; B4: each button says what it does.
		const approvalFiles = approvalBox.getByTestId('deploy-approval-file');
		await expect(approvalFiles.filter({ has: page.getByText('index.php', { exact: true }) })).toContainText('Ersetzt alten Stand');
		await expect(approvalFiles.filter({ has: page.getByText('dialog/index.php', { exact: true }) })).toContainText('Server-Änderung');
		await expect(approvalBox.getByTestId('deploy-approval-later')).toHaveText('Später entscheiden');
		await expect(approvalBox.getByTestId('deploy-approval-cancel')).toHaveText('Vorschlag zurückziehen');
		await capture('freigabe-pr-offen');
		await approvalBox.getByTestId('deploy-approval-later').click();
		await expect(approvalBox).toHaveCount(0);
		await view.getByRole('button', { name: 'Verlauf', exact: true }).click();
		await expect(card.getByTestId('deploy-plan-inpr')).toHaveText('Im Pull Request #2');
		await expect(card.getByTestId('deploy-plan-fetch')).toHaveCount(0);
		await expect(card.getByTestId('deploy-plan-repropose')).toBeVisible();
		await capture('verlauf-pr-offen');

		// Card DE32C0E7: closed without merging, the old proposal says so instead of naming a request nobody can merge.
		execFileSync('git', ['-C', bare, 'update-ref', 'refs/closed/2', 'main']);
		await page.reload();
		await view.getByRole('button', { name: 'Verlauf', exact: true }).click();
		await expect(card.getByTestId('deploy-plan-inpr')).toHaveCount(0);
		await expect(card.getByTestId('deploy-plan-closed-pr')).toContainText('Pull Request #2 wurde geschlossen');
		await capture('verlauf-pr-geschlossen');
		execFileSync('git', ['-C', bare, 'update-ref', '-d', 'refs/closed/2']);

		// Look only (the decision itself is tested against the server in DeployProposalTests): the hint on a taken-over file.
		await page.route('**/v1/deploy-targets/*/plans*', async (route) => {
			const response = await route.fetch();
			const body = await response.json();
			for (const plan of body.items) for (const file of plan.files) file.takenOverIn = 3;
			await route.fulfill({ response, json: body });
		});
		await page.reload();
		await view.getByRole('button', { name: 'Verlauf', exact: true }).click();
		await expect(card.getByTestId('deploy-taken-over').first()).toHaveText('Übernommen in #3');
		await capture('verlauf-uebernommen');
		// Wait for a handler still in route.fetch(): a plain unroute lets its request go on and the late fulfill throws.
		await page.unrouteAll({ behavior: 'wait' });

		// Pull request #2 is really merged into main (abnahme f-84961703 R3, N1): the request branch goes into main with a merge commit,
		// and the feature branch "historie" has landed there too. The proposal came from "historie", the merge is only in main.
		const merge = mkdtempSync(join(tmpdir(), 'merge-'));
		const gitMerge = (...args: string[]) => execFileSync('git', ['-C', merge, '-c', 'user.name=E2E', '-c', 'user.email=e2e@example.invalid', ...args]);
		const requestBranch = execFileSync('git', ['-C', bare, 'for-each-ref', '--sort=-committerdate', '--format=%(refname:short)', 'refs/heads'])
			.toString().split('\n').find((name) => name && name !== 'main' && name !== 'historie');
		expect(requestBranch, 'the branch of pull request #2').toBeTruthy();
		execFileSync('git', ['clone', '-q', '-b', 'main', bare, merge]);
		gitMerge('merge', '-q', '--no-ff', '-m', 'Merge pull request #2', `origin/${requestBranch}`);
		gitMerge('merge', '-q', '--no-ff', '-m', 'Merge branch historie', 'origin/historie');
		gitMerge('push', '-q', 'origin', 'main');
		rmSync(merge, { recursive: true, force: true });
		// The merged request is not waiting any more: no link, no "Zusammenführen" line; the way on is "Neu vorschlagen" (N1).
		await page.reload();
		await view.getByRole('button', { name: 'Verlauf', exact: true }).click();
		await expect(card.getByTestId('deploy-plan-inpr')).toHaveCount(0);
		await expect(card.getByTestId('deploy-plan-explain-advice')).not.toContainText('zusammenführen');
		await expect(card.getByTestId('deploy-plan-repropose')).toBeVisible();
		await capture('nach-merge-verlauf');
		await view.getByTestId('deploy-plans-back').click();
		await expect(pending.getByTestId('deploy-pending-locked')).not.toContainText('Pull Request #2');
		await view.getByRole('button', { name: 'Verlauf', exact: true }).click();
		await card.getByTestId('deploy-plan-repropose').click();
		await expect(approvalBox.getByRole('heading')).toBeFocused();
		await expect(approvalBox.getByTestId('deploy-plan-locked')).toHaveCount(0);
		await expect(approvalBox.getByTestId('deploy-approval-confirm')).toBeEnabled();
		await expect(approvalFiles.filter({ has: page.getByText('index.php', { exact: true }) })).toContainText('Ersetzt alten Stand');
		await capture('nach-merge-neu-vorgeschlagen');
		await approvalBox.getByTestId('deploy-approval-confirm').click();
		await expect(approvalBox).toHaveCount(0);
		await expect(card.getByTestId('deploy-plan-state')).toHaveText('überholt');
		const freshCard = history.locator('[data-plan-id]').first();
		await expect(freshCard.getByTestId('deploy-plan-state')).toHaveText('ausgeführt', { timeout: 60_000 });
		expect(onServer('cat /home/deploy/site/dialog/index.php /home/deploy/site/index.php')).toBe("fremd vom Server\n<?php echo 'Designer und neu';\n");
		await capture('nach-merge-hochgeladen');

		// Card 378144D4: planning alone replaces the older planned proposal; the requested one waits for the next request.
		onServer("cd /home/deploy/site && printf \"<?php echo 'Designer';\\n\" > index.php");
		const planOnly = async (note: string) => {
			const made = await api.post(`/v1/deploy-targets/${id}/plans`, { data: { repository: 'alice/site', ref: 'historie', note } });
			expect(made.ok(), await made.text()).toBe(true);
			return (await made.json()).plan.id as string;
		};
		const waiting = await propose('Wartet auf Freigabe');
		const early = await planOnly('Erster Plan');
		const late = await planOnly('Zweiter Plan');
		await page.reload();
		await view.getByRole('button', { name: 'Verlauf', exact: true }).click();
		const planCard = (planID: string) => history.locator(`[data-plan-id="${planID}"]`);
		await expect(planCard(early).getByTestId('deploy-plan-state')).toHaveText('überholt');
		await expect(planCard(early).getByTestId('deploy-plan-superseded')).toHaveText(/^Ersetzt durch den neueren Vorschlag von Deploy Tester \(\d{2}\.\d{2}\.\d{2}, \d{2}:\d{2}\)\.$/);
		await expect(planCard(late).getByTestId('deploy-plan-state')).toHaveText('geplant');
		await expect(planCard(waiting.id).getByTestId('deploy-plan-state')).toHaveText('wartet auf Freigabe');
		await capture('geplant-ersetzt-beantragt-bleibt');

		// Without edit rights (role "Lesen"): no compare, no proposals, nothing to fetch; the tab names the missing right.
		const { token } = await (await api.post('/v1/invitations', { data: {} })).json();
		const reader = await signedInPage(browser, 'Lea Lesen', token);
		const readerID = (await (await reader.request.get('/v1/me')).json()).id;
		const granted = await api.put(`/v1/projects/${project.id}/grants`, { data: { principalType: 'person', principalID: readerID, role: 'read' } });
		expect(granted.ok(), await granted.text()).toBe(true);
		await reader.goto(`/project/${project.id}`);
		await reader.getByTestId('display-menu').click();
		await reader.getByTestId('mode-management').click();
		await reader.keyboard.press('Escape');
		await reader.getByRole('tab', { name: 'Deploy' }).click();
		const readerView = reader.getByTestId('deploy-tab');
		await expect(readerView).toContainText('Zum Vergleichen brauchst du das Recht „Bearbeiten“.');
		await expect(readerView.getByTestId('deploy-plan-fetch')).toHaveCount(0);
		await expect(readerView.getByRole('button', { name: 'Verlauf', exact: true })).toHaveCount(0);
		await capture('ohne-bearbeitungsrecht', [390, 1280], false, reader);
		await reader.context().close();
	}
	await page.context().close();
});

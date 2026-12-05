import { expect as playwrightExpect, test } from '@playwright/test';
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
	await expect(page.getByTestId('project-tabs').getByRole('tab')).toHaveText(['Aufgaben', 'Überblick', 'Deploy']);
	const view = page.getByTestId('deploy-tab');
	const transfer = view.getByTestId('deploy-transfer');
	const result = view.getByTestId('deploy-result');
	const refresh = view.getByRole('button', { name: 'Neu vergleichen' });
	const dependency = view.locator('[data-testid="deploy-sync-file"][data-path="z/feature.php"]');
	async function capture(name: string, widths = [390, 1280], contrast = false) {
		if (!screenshots) return;
		mkdirSync(screenshots, { recursive: true });
		for (const width of widths) {
			for (const colorScheme of ['light', 'dark'] as const) {
				await page.setViewportSize({ width, height: width < 600 ? 1280 : 900 });
				await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
				await expect(page.locator('html')).toHaveClass(colorScheme === 'dark' ? /\bdark\b/ : /^(?!.*\bdark\b)/);
				const height = await page.evaluate(() => document.documentElement.scrollHeight);
				if (width < 600 && height > 1280) await page.setViewportSize({ width, height });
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
		onServer("cd /home/deploy/site && printf \"<?php echo 'Designer';\\n\" > index.php && printf 'fremd vom Server\\n' > dialog/index.php");
		const propose = async (note: string) => {
			const made = await api.post(`/v1/deploy-targets/${id}/plans`, { data: { repository: 'alice/site', ref: 'historie', note } });
			expect(made.ok(), await made.text()).toBe(true);
			const { plan } = await made.json();
			const asked = await api.post(`/v1/deploy-plans/${plan.id}/request`, { data: {} });
			expect(asked.ok(), await asked.text()).toBe(true);
			return { id: plan.id as string, replaced: (await asked.json()).replaced as string[] | undefined };
		};
		const older = await propose('Erster Vorschlag');
		const newer = await propose('Zweiter Vorschlag');
		expect(newer.replaced).toEqual([older.id]);
		await page.setViewportSize({ width: 1280, height: 900 });
		await view.getByRole('button', { name: 'Verlauf', exact: true }).click();
		const replacedCard = history.locator(`[data-plan-id="${older.id}"]`);
		const card = history.locator(`[data-plan-id="${newer.id}"]`);
		await expect(replacedCard.getByTestId('deploy-plan-state')).toHaveText('überholt');
		await expect(replacedCard.getByTestId('deploy-plan-superseded')).toHaveText(/^Ersetzt durch den neueren Vorschlag von Deploy Tester \(\d{2}\.\d{2}\.\d{2}, \d{2}:\d{2}\)\.$/);
		await expect(replacedCard.getByRole('button', { name: 'Vorschlag prüfen' })).toHaveCount(0);
		await expect(card.getByTestId('deploy-plan-state')).toHaveText('wartet auf Freigabe');
		// The merged designer change is a known state: no lock, it is simply replaced.
		await expect(card.getByTestId('deploy-plan-file').filter({ has: page.getByText('index.php', { exact: true }) })).toContainText('ersetzt alten Stand');
		// The foreign change locks and is explained in plain words, with the diff and a way to keep it.
		await expect(card.getByTestId('deploy-plan-blocker')).toHaveCount(1);
		await expect(card.getByTestId('deploy-plan-blocker')).toContainText('dialog/index.php: auf dem Server geändert, steht nicht im Repo');
		await expect(card.getByTestId('deploy-plan-explain-what')).toHaveText('Jemand hat dialog/index.php direkt auf dem Server geändert. Diese Fassung steht nirgends im Repo, auch nicht in älteren Ständen.');
		await expect(card.getByTestId('deploy-plan-explain-loss')).toContainText('Geht verloren? Beim Überschreiben ja');
		await expect(card.getByTestId('deploy-plan-explain-advice')).toContainText('Empfehlung: Hol die Änderung als Pull Request ins Repo');
		await capture('vorschlag-ueberholt-sperre');
		await card.getByTestId('deploy-plan-diff').click();
		await expect(card.getByTestId('deploy-diff')).toContainText('fremd vom Server');
		await capture('sperre-unterschied');
		// "Als Pull Request holen" takes the foreign change into the repository; nothing is written to the server.
		await card.getByTestId('deploy-plan-fetch').click();
		await expect(pull).toContainText('Pull Request #2', { timeout: 75_000 });
		expect(onServer('cat /home/deploy/site/dialog/index.php /home/deploy/site/index.php')).toBe("fremd vom Server\n<?php echo 'Designer';\n");
	}
	await page.context().close();
});

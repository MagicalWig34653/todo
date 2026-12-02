import { expect, test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { signedInPage } from './support/session';

const sftpPort = process.env.E2E_VARIANT_SFTP_PORT;
const site = process.env.E2E_VARIANT_SITE;
const screenshots = process.env.E2E_VARIANT_SHOTS;

test('testSelectedNewFileIsUploaded: transfer the selected PHP files and undo a failed HTTP check', async ({ browser, request }) => {
	test.skip(!sftpPort || !site, 'needs scripts/deploy-variant-a-e2e.sh');
	test.setTimeout(180_000);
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
			basePath: 'site', username: 'deploy', password: 'local-e2e-password', healthURL: site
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
	await page.getByRole('tab', { name: 'Deploy' }).click();
	const view = page.getByTestId('deploy-tab');
	const transfer = view.getByTestId('deploy-transfer');
	const result = view.getByTestId('deploy-result');
	const refresh = view.getByRole('button', { name: 'Neu vergleichen' });
	const dependency = view.getByTestId('deploy-sync-file').filter({ hasText: 'z/feature.php' });
	await expect(dependency).toHaveAttribute('data-status', 'new', { timeout: 15_000 });
	await expect(transfer).toHaveText('2 Änderungen auf Test übertragen');
	if (screenshots) {
		mkdirSync(screenshots, { recursive: true });
		const current = await (await api.get('/v1/me/preferences')).json();
		for (const width of [320, 390, 1280]) {
			for (const colorScheme of ['light', 'dark'] as const) {
				const preferences = await api.put('/v1/me/preferences', {
					data: { version: 1, appearance: { ...current.appearance, colorScheme } }
				});
				expect(preferences.ok()).toBe(true);
				await page.setViewportSize({ width, height: width < 600 ? 1280 : 900 });
				await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
				await page.evaluate((mode) => localStorage.setItem('todo.theme', mode), colorScheme);
				await page.reload();
				await expect(page.locator('html')).toHaveClass(colorScheme === 'dark' ? /\bdark\b/ : /^(?!.*\bdark\b)/);
				const index = view.locator('[data-testid="deploy-sync-file"][data-path="index.php"]');
				await index.getByTestId('deploy-sync-open').click();
				await expect(view.getByTestId('deploy-diff')).toContainText('Grün kommt auf den Server');
				await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
				await page.screenshot({ path: join(screenshots, `abgleich-${width}-${colorScheme}.png`), fullPage: true, animations: 'disabled' });
			}
		}
		await view.getByTestId('deploy-diff-close').click();
	}


	const action = dependency.getByRole('combobox');
	await action.selectOption('skip');
	await transfer.click();
	await expect(view.getByRole('alert')).toContainText('benötigte Datei', { timeout: 25_000 });
	expect(await (await request.get(site)).text()).toBe('before');
	await action.selectOption('upload');
	await transfer.click();
	await expect(result.getByRole('status')).toContainText('HTTP 200', { timeout: 35_000 });
	expect(await (await request.get(site)).text()).toBe('ready');
	await expect(view.getByTestId('deploy-sync-source')).toHaveText('Lokal: GitHub alice/site, main');
	await expect(refresh).toBeEnabled();
	if (screenshots) await page.screenshot({ path: join(screenshots, 'http-200.png'), fullPage: true });
	await view.getByText('Stand ändern', { exact: true }).click();
	const branch = view.getByTestId('deploy-source-branch');
	await branch.selectOption('broken', { timeout: 10_000 });
	await expect(branch).toHaveValue('broken');
	await refresh.click();
	await expect(view.getByTestId('deploy-sync-source')).toHaveText('Lokal: GitHub alice/site, broken', { timeout: 25_000 });
	await expect(transfer).toHaveText('1 Änderung auf Test übertragen');
	await transfer.click();
	await expect(result.getByRole('alert')).toContainText('HTTP 500', { timeout: 35_000 });
	expect((await request.get(site)).status()).toBe(500);
	await expect(refresh).toBeEnabled();
	if (screenshots) await page.screenshot({ path: join(screenshots, 'http-500.png'), fullPage: true });
	await view.getByRole('button', { name: 'Rückgängig', exact: true }).click();
	await expect(result.getByRole('status')).toContainText('zurückgenommen', { timeout: 35_000 });
	expect(await (await request.get(site)).text()).toBe('ready');
	await expect(refresh).toBeEnabled();
	if (screenshots) await page.screenshot({ path: join(screenshots, 'rueckweg.png'), fullPage: true });
	await page.context().close();
});

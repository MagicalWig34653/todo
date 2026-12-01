import { createHash, randomBytes } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { mcp, mcpCall } from './support/oauth';
import { signedInPage } from './support/session';

const CALLBACK = 'http://127.0.0.1:59999/callback';
const SHOTS = process.env.E2E_SHOT_DIR;

async function write<T>(page: Page, method: 'post' | 'put', path: string, data = {}) {
	const response = await page.request[method](path, { data });
	expect(response.ok(), `${method} ${path}: ${await response.text()}`).toBeTruthy();
	return (response.status() === 204 ? undefined : await response.json()) as T;
}

async function startConsent(page: Page, name: string) {
	const { client_id } = await write<{ client_id: string }>(page, 'post', '/oauth/register', {
		client_name: name, redirect_uris: [CALLBACK], token_endpoint_auth_method: 'none'
	});
	const verifier = randomBytes(32).toString('base64url');
	const query = new URLSearchParams({
		response_type: 'code', client_id, redirect_uri: CALLBACK, scope: 'projects:read tasks:read tasks:write',
		code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256'
	});
	await page.goto(`/oauth/authorize?${query}`);
	return async () => {
		let code: string | null = null;
		const pattern = `${CALLBACK}**`;
		await page.route(pattern, async (route) => {
			code = new URL(route.request().url()).searchParams.get('code');
			await route.fulfill({ contentType: 'text/plain', body: 'OK' });
		});
		await page.getByRole('button', { name: 'Erlauben', exact: true }).click();
		await expect.poll(() => code).toBeTruthy();
		await page.unroute(pattern);
		const response = await page.request.post('/oauth/token', {
			form: { grant_type: 'authorization_code', client_id, code: code!, redirect_uri: CALLBACK, code_verifier: verifier }
		});
		expect(response.ok(), await response.text()).toBeTruthy();
		return (await response.json()).access_token as string;
	};
}

async function capture(page: Page, name: string) {
	if (!SHOTS) return;
	mkdirSync(SHOTS, { recursive: true });
	for (const scheme of ['light', 'dark'] as const) {
		await page.emulateMedia({ colorScheme: scheme });
		await page.screenshot({ path: `${SHOTS}/${name}-${scheme}.png`, fullPage: true });
	}
}

test('consent and connected-app settings select readable projects without extending the sharing role', async ({ browser, playwright, baseURL }) => {
	const owner = await signedInPage(browser, 'Anna Eigentum');
	const { token: invite } = await write<{ token: string }>(owner, 'post', '/v1/invitations');
	const person = await signedInPage(browser, 'Ben Gast', invite);
	const agent = await playwright.request.newContext({ baseURL: process.env.BACKEND_URL ?? baseURL });
	try {
		const { id: personID } = await (await person.request.get('/v1/me')).json();
		const create = (page: Page, name: string) => write<{ id: string; version: number }>(page, 'post', '/v1/projects', { name });
		const own = await create(person, 'Meine Planung');
		const editable = await create(owner, 'Heizung');
		const readable = await create(owner, 'Dokumentation');
		const privateProject = await create(owner, 'Privates Projekt');
		await write(owner, 'put', `/v1/projects/${editable.id}/grants`, { principalType: 'person', principalID: personID, role: 'edit' });
		await write(owner, 'put', `/v1/projects/${readable.id}/grants`, { principalType: 'person', principalID: personID, role: 'read' });
		const team = await write<{ id: string }>(owner, 'post', '/v1/teams', { name: 'Haustechnik' });
		await write(owner, 'put', `/v1/teams/${team.id}/members`, { userID: personID, isAdmin: false });
		await write(person, 'post', `/v1/teams/${team.id}/accept`);
		const teamProject = await create(owner, 'Teamplanung');
		await write(owner, 'put', `/v1/projects/${teamProject.id}/owner`, { version: teamProject.version, ownerType: 'team', ownerID: team.id });

		const approve = await startConsent(person, 'Projekt-Assistent');
		await expect(person.getByRole('checkbox', { name: /Heizung/ })).toBeVisible();
		const ownGroup = person.getByRole('group', { name: 'Eigene', exact: true });
		const sharedGroup = person.getByRole('group', { name: 'Mit mir geteilt', exact: true });
		const ownBox = ownGroup.getByRole('checkbox', { name: /Meine Planung.*Eigentümer/ });
		const editBox = sharedGroup.getByRole('checkbox', { name: /Heizung.*Bearbeiten/ });
		const readBox = sharedGroup.getByRole('checkbox', { name: /Dokumentation.*Lesen/ });
		await expect(sharedGroup.getByRole('checkbox', { name: /Teamplanung.*Lesen/ })).toBeVisible();
		await expect(person.getByRole('checkbox', { name: /Privates Projekt/ })).toHaveCount(0);
		await ownBox.check();
		await readBox.check();
		await expect(editBox).not.toBeChecked();
		await capture(person, 'oauth-zustimmung');
		const access = await approve();

		const createTask = (projectID: string) => ({ projectID, title: 'Aus MCP angelegt' });
		const denied = await mcpCall(agent, access, 'create_task', createTask(editable.id));
		expect(denied).toEqual({ isError: true, text: 'not_found' });
		expect((await mcpCall(agent, access, 'create_task', createTask(readable.id))).isError).toBe(true);
		expect((await mcpCall(agent, access, 'create_task', createTask(privateProject.id))).isError).toBe(true);
		expect((await mcp(agent, access, 'create_task', createTask(own.id))).title).toBe('Aus MCP angelegt');

		await person.goto('/settings/connections');
		await person.getByTestId('oauth-grant').filter({ hasText: 'Projekt-Assistent' }).getByRole('button', { name: 'Projekte ändern' }).click();
		const panel = person.getByTestId('oauth-edit-panel');
		await expect(panel.getByRole('group', { name: 'Eigene', exact: true }).getByRole('checkbox', { name: /Meine Planung.*Eigentümer/ })).toBeChecked();
		const shared = panel.getByRole('group', { name: 'Mit mir geteilt', exact: true });
		await expect(shared.getByRole('checkbox', { name: /Dokumentation.*Lesen/ })).toBeChecked();
		await expect(shared.getByRole('checkbox', { name: /Teamplanung.*Lesen/ })).toBeVisible();
		await expect(panel.getByRole('checkbox', { name: /Privates Projekt/ })).toHaveCount(0);
		await shared.getByRole('checkbox', { name: /Heizung.*Bearbeiten/ }).check();
		await expect(panel.getByTestId('oauth-edit-diff-added')).toContainText('Heizung');
		await capture(person, 'oauth-projekte-aendern');
		await panel.getByRole('button', { name: 'Speichern' }).click();
		await expect(person.getByTestId('oauth-info')).toHaveText('Die Projekte wurden aktualisiert.');
		expect((await mcp(agent, access, 'create_task', createTask(editable.id))).title).toBe('Aus MCP angelegt');

		const approveShared = await startConsent(person, 'Geteilter Projekt-Assistent');
		await sharedGroup.getByRole('checkbox', { name: /Heizung.*Bearbeiten/ }).check();
		const directAccess = await approveShared();
		expect((await mcp(agent, directAccess, 'create_task', createTask(editable.id))).title).toBe('Aus MCP angelegt');
	} finally {
		await agent.dispose();
		await person.context().close();
		await owner.context().close();
	}
});

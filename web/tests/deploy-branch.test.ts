import { describe, expect, it, vi } from 'vitest';
import { deDeploy } from '../src/lib/i18n/de-deploy.js';
import { branchPullable, fetchToBranch, reviewCardDraft, type BranchApi } from '../src/lib/deployBranch.js';
import type { CompareFile } from '../src/lib/deploy.js';

/** Card D784060E: server changes go into a branch (pull request); an optional review card follows. */
const files: CompareFile[] = [
	{ path: 'about.php', serverPath: 'about.php', status: 'changed', repoSize: 3, serverSize: 4 },
	{ path: 'kontakt.php', serverPath: 'kontakt.php', status: 'new', repoSize: 3 },
	{ path: '', serverPath: 'designer.html', status: 'serverOnly', serverSize: 9 },
	{ path: 'gross.bin', serverPath: 'gross.bin', status: 'unverified', repoSize: 9, serverSize: 9 },
	{ path: '', serverPath: '.env', status: 'serverOnly', serverSize: 9, held: 'secret_name' },
	{ path: 'index.php', serverPath: 'index.php', status: 'same', repoSize: 3, serverSize: 3 }
];
const target = { id: 't1', projectID: 'p1', name: 'Beispiel Test', stage: 'test' };

describe('which files go into a branch', () => {
	it('offers files only on the server and files that differ, never new, equal or held ones', () => {
		expect(files.filter(branchPullable).map((f) => f.serverPath)).toEqual(['about.php', 'designer.html', 'gross.bin']);
	});

});

describe('the review card', () => {
	const pr = { number: 12, url: 'https://github.com/acme/beispiel/pull/12' };

	it('is named after the target and carries branch, pull request, files and the rules, never credentials', () => {
		const d = reviewCardDraft({ target, branch: 'server/beispiel-test-2026-12-02', pr, paths: ['about.php', 'designer.html'], repository: 'acme/beispiel' });
		expect(d.title).toBe('Server-Änderungen prüfen: Beispiel Test');
		expect(d.description).toContain(pr.url);
		expect(d.description).toContain('server/beispiel-test-2026-12-02');
		expect(d.description).toContain('about.php');
		expect(d.description).toContain('designer.html');
		expect(d.description).toMatch(/Konflikte mit main/);
		expect(d.description).toMatch(/Merge entscheidet die Person/);
		// Only the name and stage of the target: no host, user or path of the server.
		expect(d.description).not.toMatch(/@|password|passwort|203\./i);
	});

	it('lists at most 20 files and counts the rest', () => {
		const paths = Array.from({ length: 25 }, (_, i) => `f${i}.php`);
		const d = reviewCardDraft({ target, branch: 'server/x', pr, paths, repository: 'acme/beispiel' });
		expect(d.description).toContain('f19.php');
		expect(d.description).not.toContain('f20.php');
		expect(d.description).toContain('… und 5 weitere');
	});
});

describe('fetching into a branch', () => {
	const okPr = { ok: true, branch: 'server/beispiel-test-2026-12-02', pullRequest: { number: 12, url: 'https://github.com/acme/beispiel/pull/12' }, files: [{ path: 'about.php', serverPath: 'about.php', status: 'changed' }] };
	const make = (over: Partial<BranchApi> = {}): BranchApi => ({
		deployPullRequest: vi.fn(async () => okPr),
		createTask: vi.fn(async () => ({ id: 'card-1' })),
		getHandoverConnection: vi.fn(async () => ({})),
		setTaskConnection: vi.fn(async () => ({})),
		...over
	});

	it('opens the pull request, then creates the card when the switch is on', async () => {
		const api = make();
		const r = await fetchToBranch(api, { target, repository: 'acme/beispiel', paths: ['about.php'], reviewCard: true });
		expect(api.deployPullRequest).toHaveBeenCalledWith('t1', { repository: 'acme/beispiel', paths: ['about.php'] });
		expect(api.createTask).toHaveBeenCalledTimes(1);
		const [projectID, title, extra] = (api.createTask as ReturnType<typeof vi.fn>).mock.calls[0];
		expect(projectID).toBe('p1');
		expect(title).toBe('Server-Änderungen prüfen: Beispiel Test');
		expect(extra.description).toContain('https://github.com/acme/beispiel/pull/12');
		expect(r).toMatchObject({ ok: true, card: { id: 'card-1' } });
	});

	it('sends chosen sections with their commit and names them on the card (Blöcke holen)', async () => {
		const api = make();
		const blocks = [{ path: 'about.php', repoSHA: 'r', serverSHA: 's', repoStart: 0, repoCount: 1, serverStart: 0, serverCount: 1 }];
		await fetchToBranch(api, { target, repository: 'acme/beispiel', paths: ['about.php', 'style.css'], blocks, baseCommit: 'abc', reviewCard: true });
		expect(api.deployPullRequest).toHaveBeenCalledWith('t1', { repository: 'acme/beispiel', paths: ['about.php', 'style.css'], blocks, baseCommit: 'abc' });
		const [, , extra] = (api.createTask as ReturnType<typeof vi.fn>).mock.calls[0];
		expect(extra.description).toContain('- about.php (nur einzelne Abschnitte)\n- style.css\n');
	});

	it('creates no card with the switch off', async () => {
		const api = make();
		const r = await fetchToBranch(api, { target, repository: 'acme/beispiel', paths: ['about.php'], reviewCard: false });
		expect(api.createTask).not.toHaveBeenCalled();
		expect(r.ok).toBe(true);
		expect(r.card).toBeUndefined();
		// Abnahme R2, Nit 8: the result can say that no card was made on purpose.
		expect(r.noCard).toBe(true);
	});

	it('creates no card when GitHub refuses, and passes the code on', async () => {
		const api = make({ deployPullRequest: vi.fn(async () => ({ ok: false, code: 'deploy_github_not_configured' })) });
		const r = await fetchToBranch(api, { target, repository: 'acme/beispiel', paths: ['about.php'], reviewCard: true });
		expect(api.createTask).not.toHaveBeenCalled();
		expect(r).toMatchObject({ ok: false, code: 'deploy_github_not_configured' });
	});

	it('keeps the pull request when the card fails and says so', async () => {
		const api = make({
			createTask: vi.fn(async () => {
				throw new Error('boom');
			})
		});
		const r = await fetchToBranch(api, { target, repository: 'acme/beispiel', paths: ['about.php'], reviewCard: true });
		expect(r.ok).toBe(true);
		expect(r.pr?.pullRequest?.number).toBe(12);
		expect(r.card).toBeUndefined();
		expect(r.cardFailed).toBe(true);
	});

	it('does nothing without paths', async () => {
		const api = make();
		const r = await fetchToBranch(api, { target, repository: 'acme/beispiel', paths: [], reviewCard: true });
		expect(api.deployPullRequest).not.toHaveBeenCalled();
		expect(r.ok).toBe(false);
	});
});

/** The review card goes to the agent connection of the project (card D784060E, DoD 2). */
describe('the agent connection of the project', () => {
	const brain = { grantID: 'g-brain', name: 'Claude Code (Brain)' };
	const okPr = { ok: true, branch: 'server/beispiel-test-2026-12-04', pullRequest: { number: 7, url: 'https://github.com/acme/beispiel/pull/7' } };
	const make = (connection: typeof brain | null, over: Partial<BranchApi> = {}): BranchApi => ({
		deployPullRequest: vi.fn(async () => okPr),
		createTask: vi.fn(async () => ({ id: 'card-9' })),
		getHandoverConnection: vi.fn(async () => ({ connection })),
		setTaskConnection: vi.fn(async () => ({})),
		...over
	});

	it('hands the card to that connection and names it in the card and the result', async () => {
		const api = make(brain);
		const r = await fetchToBranch(api, { target, repository: 'acme/beispiel', paths: ['about.php'], reviewCard: true });
		expect(api.getHandoverConnection).toHaveBeenCalledWith('p1');
		expect(api.setTaskConnection).toHaveBeenCalledWith('card-9', 'g-brain');
		const [, , extra] = (api.createTask as ReturnType<typeof vi.fn>).mock.calls[0];
		expect(extra.description).toContain('Zum Prüfen an die Verbindung „Claude Code (Brain)“');
		expect(r).toMatchObject({ ok: true, card: { id: 'card-9' }, connection: { grantID: 'g-brain', name: 'Claude Code (Brain)' } });
	});

	it('keeps the card open for any agent when the project has no connection that may work on cards', async () => {
		const api = make(null);
		const r = await fetchToBranch(api, { target, repository: 'acme/beispiel', paths: ['about.php'], reviewCard: true });
		expect(api.setTaskConnection).not.toHaveBeenCalled();
		expect(r).toMatchObject({ ok: true, card: { id: 'card-9' }, noConnection: true });
		expect(r.connection).toBeUndefined();
	});

	// Card E2B2427B: after fetching, the result names the next step, not how to set up agents.
	it('tells the person without a connection what to do next, without setup advice', () => {
		const text = deDeploy['deploy.branch.cardNoConnection'];
		expect(text).toBe('Die Prüfkarte bleibt offen. Nächster Schritt: den Pull Request prüfen und bei GitHub zusammenführen.');
		expect(text).not.toMatch(/Agent|Claude|Verbundene Apps|Einrichten/);
	});

	it('keeps card and pull request when handing it over fails, and says so', async () => {
		const api = make(brain, { setTaskConnection: vi.fn(async () => { throw new Error('400'); }) });
		const r = await fetchToBranch(api, { target, repository: 'acme/beispiel', paths: ['about.php'], reviewCard: true });
		expect(r).toMatchObject({ ok: true, card: { id: 'card-9' }, connectionFailed: true });
		expect(r.connection).toBeUndefined();
		// Abnahme R2, Befund 4: the PWA can offer a second try to the same connection.
		expect(r.retryConnection).toEqual({ grantID: brain.grantID, name: brain.name });
	});

	// Card D1F44114: a refused or failed question is not the answer "there is none".
	it('never claims there is no connection when the server could not be asked', async () => {
		const api = make(brain, { getHandoverConnection: vi.fn(async () => { throw new Error('403'); }) });
		const r = await fetchToBranch(api, { target, repository: 'acme/beispiel', paths: ['about.php'], reviewCard: true });
		expect(r.noConnection).toBeUndefined();
		expect(r).toMatchObject({ ok: true, card: { id: 'card-9' }, connectionFailed: true });
		expect(api.setTaskConnection).not.toHaveBeenCalled();
	});

	it('asks for no connection with the switch off', async () => {
		const api = make(brain);
		await fetchToBranch(api, { target, repository: 'acme/beispiel', paths: ['about.php'], reviewCard: false });
		expect(api.getHandoverConnection).not.toHaveBeenCalled();
		expect(api.setTaskConnection).not.toHaveBeenCalled();
	});
});

// Card D1F44114: no screen lets a person choose a connection on a card, so no message may send them there.
describe('when the second try fails too', () => {
	it('names only a way that exists', () => {
		expect(deDeploy['deploy.branch.retryFailed']).not.toContain('Zuständig');
		expect(deDeploy['deploy.branch.retryFailed']).toContain('ein Agent kann sie selbst übernehmen');
	});
});

/** DoD 3: no credentials in card, branch or log, even when the target object the PWA holds carries them. */
describe('no credentials in card, branch or log', () => {
	it('sends neither host, user, path nor any secret to GitHub, the card or the console', async () => {
		const secretTarget = {
			...target,
			host: 'sftp.kunde-intern.example', port: 2222, username: 'deploy-user', basePath: '/var/www/kunde',
			password: 'Geheim-Passwort-123', privateKey: '-----BEGIN OPENSSH PRIVATE KEY-----abc'
		};
		const secrets = ['sftp.kunde-intern.example', '2222', 'deploy-user', '/var/www/kunde', 'Geheim-Passwort-123', 'BEGIN OPENSSH'];
		const logs: unknown[] = [];
		const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) => vi.spyOn(console, m).mockImplementation((...a) => { logs.push(a); }));
		const api: BranchApi = {
			deployPullRequest: vi.fn(async () => ({ ok: true, branch: 'server/beispiel-test-2026-12-04', pullRequest: { number: 7, url: 'https://github.com/acme/beispiel/pull/7' } })),
			createTask: vi.fn(async () => ({ id: 'card-9' })),
			getHandoverConnection: vi.fn(async () => ({ connection: { grantID: 'g1', name: 'Agent' } })),
			setTaskConnection: vi.fn(async () => ({}))
		};
		const r = await fetchToBranch(api, { target: secretTarget, repository: 'acme/beispiel', paths: ['about.php'], reviewCard: true });
		spies.forEach((s) => s.mockRestore());
		const sent = JSON.stringify([
			(api.deployPullRequest as ReturnType<typeof vi.fn>).mock.calls,
			(api.createTask as ReturnType<typeof vi.fn>).mock.calls,
			(api.setTaskConnection as ReturnType<typeof vi.fn>).mock.calls,
			r, logs
		]);
		for (const s of secrets) expect(sent).not.toContain(s);
		expect(sent).toContain('Server-Änderungen prüfen: Beispiel Test');
	});
});

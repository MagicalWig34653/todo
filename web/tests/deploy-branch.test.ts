import { describe, expect, it, vi } from 'vitest';
import { branchPullable, branchSelection, fetchToBranch, reviewCardDraft, type BranchApi } from '../src/lib/deployBranch.js';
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
const target = { id: 't1', projectID: 'p1', name: 'Kubus Test', stage: 'test' };

describe('which files go into a branch', () => {
	it('offers files only on the server and files that differ, never new, equal or held ones', () => {
		expect(files.filter(branchPullable).map((f) => f.serverPath)).toEqual(['about.php', 'designer.html', 'gross.bin']);
	});

	it('sends the repo path (the server path when the repo has none) of the picked files only', () => {
		expect(branchSelection(files, {})).toEqual([]);
		expect(branchSelection(files, { 'about.php': true, 'designer.html': true, 'kontakt.php': true, '.env': true, 'index.php': true })).toEqual(['about.php', 'designer.html']);
		expect(branchSelection(files, { 'about.php': false, 'gross.bin': true })).toEqual(['gross.bin']);
	});
});

describe('the review card', () => {
	const pr = { number: 12, url: 'https://github.com/acme/kubus/pull/12' };

	it('is named after the target and carries branch, pull request, files and the rules, never credentials', () => {
		const d = reviewCardDraft({ target, branch: 'server/kubus-test-2026-12-02', pr, paths: ['about.php', 'designer.html'], repository: 'acme/kubus' });
		expect(d.title).toBe('Server-Änderungen prüfen: Kubus Test');
		expect(d.description).toContain(pr.url);
		expect(d.description).toContain('server/kubus-test-2026-12-02');
		expect(d.description).toContain('about.php');
		expect(d.description).toContain('designer.html');
		expect(d.description).toMatch(/Konflikte mit main/);
		expect(d.description).toMatch(/Merge entscheidet die Person/);
		// Only the name and stage of the target: no host, user or path of the server.
		expect(d.description).not.toMatch(/@|password|passwort|203\./i);
	});

	it('lists at most 20 files and counts the rest', () => {
		const paths = Array.from({ length: 25 }, (_, i) => `f${i}.php`);
		const d = reviewCardDraft({ target, branch: 'server/x', pr, paths, repository: 'acme/kubus' });
		expect(d.description).toContain('f19.php');
		expect(d.description).not.toContain('f20.php');
		expect(d.description).toContain('… und 5 weitere');
	});
});

describe('fetching into a branch', () => {
	const okPr = { ok: true, branch: 'server/kubus-test-2026-12-02', pullRequest: { number: 12, url: 'https://github.com/acme/kubus/pull/12' }, files: [{ path: 'about.php', serverPath: 'about.php', status: 'changed' }] };
	const make = (over: Partial<BranchApi> = {}): BranchApi => ({
		deployPullRequest: vi.fn(async () => okPr),
		createTask: vi.fn(async () => ({ id: 'card-1' })),
		...over
	});

	it('opens the pull request, then creates the card when the switch is on', async () => {
		const api = make();
		const r = await fetchToBranch(api, { target, repository: 'acme/kubus', paths: ['about.php'], reviewCard: true });
		expect(api.deployPullRequest).toHaveBeenCalledWith('t1', { repository: 'acme/kubus', paths: ['about.php'] });
		expect(api.createTask).toHaveBeenCalledTimes(1);
		const [projectID, title, extra] = (api.createTask as ReturnType<typeof vi.fn>).mock.calls[0];
		expect(projectID).toBe('p1');
		expect(title).toBe('Server-Änderungen prüfen: Kubus Test');
		expect(extra.description).toContain('https://github.com/acme/kubus/pull/12');
		expect(r).toMatchObject({ ok: true, card: { id: 'card-1' } });
	});

	it('creates no card with the switch off', async () => {
		const api = make();
		const r = await fetchToBranch(api, { target, repository: 'acme/kubus', paths: ['about.php'], reviewCard: false });
		expect(api.createTask).not.toHaveBeenCalled();
		expect(r.ok).toBe(true);
		expect(r.card).toBeUndefined();
	});

	it('creates no card when GitHub refuses, and passes the code on', async () => {
		const api = make({ deployPullRequest: vi.fn(async () => ({ ok: false, code: 'deploy_github_not_configured' })) });
		const r = await fetchToBranch(api, { target, repository: 'acme/kubus', paths: ['about.php'], reviewCard: true });
		expect(api.createTask).not.toHaveBeenCalled();
		expect(r).toMatchObject({ ok: false, code: 'deploy_github_not_configured' });
	});

	it('keeps the pull request when the card fails and says so', async () => {
		const api = make({
			createTask: vi.fn(async () => {
				throw new Error('boom');
			})
		});
		const r = await fetchToBranch(api, { target, repository: 'acme/kubus', paths: ['about.php'], reviewCard: true });
		expect(r.ok).toBe(true);
		expect(r.pr?.pullRequest?.number).toBe(12);
		expect(r.card).toBeUndefined();
		expect(r.cardFailed).toBe(true);
	});

	it('does nothing without paths', async () => {
		const api = make();
		const r = await fetchToBranch(api, { target, repository: 'acme/kubus', paths: [], reviewCard: true });
		expect(api.deployPullRequest).not.toHaveBeenCalled();
		expect(r.ok).toBe(false);
	});
});

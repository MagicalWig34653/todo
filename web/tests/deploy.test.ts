import { describe, expect, it, vi } from 'vitest';
import { ApiError, api } from '../src/lib/api.js';
import { applyPhpStorm, phpStormAdded, blockerText, isFirstUploadLock, buildTree, compareChoice, deployErrorText, failureText, testRights, emptyForm, endpointLabel, formOf, planSource, sourceText, summaryOf, writeBody, canApprove, hasOpenRollback, isOpenPlan, sortPlans, uploadLabel, type DeployPlan, type DeployTarget } from '../src/lib/deploy.js';

const target: DeployTarget = {
	id: 't1',
	projectID: 'p1',
	name: 'Kubus Test',
	stage: 'test',
	protocol: 'sftp',
	host: 'sftp.example.com',
	port: 22,
	basePath: 'site',
	username: 'deploy',
	authMethod: 'password',
	hostKey: { confirmed: false },
	tlsCertificatePinned: false,
	rules: { includes: [], excludes: ['cache/**'], mappings: [], defaultExcludes: true },
	effectiveExcludes: ['cache/**', '**/.git/**'],
	createdAt: '2026-11-27T00:00:00Z',
	updatedAt: '2026-11-27T00:00:00Z'
};

describe('deploy form', () => {
	it('needs name, host, user and a secret for a new target; empty port = protocol default', () => {
		expect(writeBody(emptyForm())).toEqual({ problem: 'name' });
		const f = { ...emptyForm(), name: 'A', host: 'h', username: 'u' };
		expect(writeBody(f)).toEqual({ problem: 'secret' });
		const ok = writeBody({ ...f, password: 'pw', protocol: 'ftps-implicit' });
		expect('body' in ok && ok.body).toMatchObject({ port: 990, password: 'pw', protocol: 'ftps-implicit' });
		expect(writeBody({ ...f, password: 'pw', port: '70000' })).toEqual({ problem: 'port' });
		expect(writeBody({ ...f, password: 'pw', port: '0x16' })).toEqual({ problem: 'port' });
		expect(writeBody({ ...f, password: 'pw', port: '1e3' })).toEqual({ problem: 'port' });
		expect(writeBody({ ...f, password: 'pw', mappings: 'public htdocs' })).toEqual({ problem: 'mappings' });
	});

	it('sends only what changed when editing, never an empty secret', () => {
		const form = formOf(target);
		expect(form.port).toBe('');
		expect(writeBody(form, target)).toEqual({ body: {} });
		const renamed = writeBody({ ...form, name: 'Neu', excludes: 'cache/**\n*.log' }, target);
		expect(renamed).toEqual({ body: { name: 'Neu', rules: { includes: [], excludes: ['cache/**', '*.log'], mappings: [], defaultExcludes: true } } });
		const withKey = writeBody({ ...form, auth: 'key', privateKey: '-----BEGIN OPENSSH PRIVATE KEY-----' }, target);
		expect(withKey).toEqual({ body: { privateKey: '-----BEGIN OPENSSH PRIVATE KEY-----', password: null } });
		// Neither the login method nor a passphrase changes without the secret itself.
		expect(writeBody({ ...form, auth: 'key' }, target)).toEqual({ problem: 'authChange' });
		expect(writeBody({ ...form, auth: 'key', passphrase: 'p' }, { ...target, authMethod: 'key' })).toEqual({ problem: 'passphrase' });
		const ftps = { ...target, protocol: 'ftps', port: 21, tlsCertificatePinned: true };
		expect(writeBody({ ...formOf(ftps), removeCertificate: true }, ftps)).toEqual({ body: { tlsCertificate: null } });
	});

	it('parses mappings and shows the endpoint', () => {
		const r = writeBody({ ...formOf(target), mappings: 'public -> htdocs' }, target);
		expect('body' in r && r.body.rules?.mappings).toEqual([{ local: 'public', remote: 'htdocs' }]);
		expect(endpointLabel(target)).toBe('deploy@sftp.example.com:22/site');
		expect(endpointLabel({ ...target, host: '::1', basePath: '' })).toBe('deploy@[::1]:22');
	});

	it('says what is locked, why, and who can change it; internal addresses are no longer refused', () => {
		const blocked = deployErrorText('deploy_target_blocked');
		// What: the Todolino server itself, loopback, link-local, metadata. Why: access to Todolino and its data. Who: the operator.
		expect(blocked).toContain('Loopback');
		expect(blocked).toContain('169.254');
		expect(blocked).toContain('Grund:');
		// Abnahme f-6b118920: nobody can open these, and the text says so instead of naming someone without a way.
		expect(blocked).toContain('Niemand kann diese Sperre aufheben');
		expect(blocked).not.toContain('Todolino-Server selbst');
		const own = deployErrorText('deploy_target_own_server');
		// What, why, and who changes it with which concrete step.
		expect(own).toContain('Todolino-Server selbst');
		expect(own).toContain('Grund:');
		expect(own).toContain('DEPLOY_ALLOW_OWN_SERVER=true');
		expect(own).toContain('Wer den Todolino-Server betreibt');
		expect(blocked).toContain('192.168.x.x');
		// The old code is no longer returned; it only reads as a hint for plans of older versions.
		const old = deployErrorText(new ApiError(400, 'deploy_target_not_allowed'));
		expect(old).toContain('für alle Konten erlaubt');
		expect(old).not.toContain('Administrator');
		expect(old).not.toBe(blocked);
	});

	it('maps reason codes to fixed texts, unknown ones to a generic text', () => {
		expect(deployErrorText(new ApiError(400, 'deploy_credentials_required'))).toContain('neu eingeben');
		expect(deployErrorText('deploy_host_key_mismatch')).toContain('anderen Host-Schlüssel');
		expect(deployErrorText(new ApiError(400, '<script>'))).toBe('Das hat nicht geklappt. Bitte erneut versuchen.');
	});
});

describe('compare against GitHub (card A291CAB7)', () => {
	const source = { repository: 'acme/site', ref: 'feature/neu', commit: '0123456789abcdef0123456789abcdef01234567', defaultBranch: 'main', onDefaultBranch: false };

	it('sends the chosen branch; a typed commit or branch wins', () => {
		expect(compareChoice('acme/site', 'main', '')).toEqual({ repository: 'acme/site', ref: 'main' });
		expect(compareChoice('acme/site', 'main', '  0123abc  ')).toEqual({ repository: 'acme/site', ref: '0123abc' });
	});

	it('names the checked state with repository, branch and short commit', () => {
		expect(sourceText(source)).toBe('Verglichen mit acme/site, Branch feature/neu, Commit 0123456');
		expect(sourceText({ ...source, ref: source.commit })).toBe('Verglichen mit acme/site, Commit 0123456');
		// A typed short or upper case commit id is a commit, not a branch of that name.
		expect(sourceText({ ...source, ref: '0123456789AB' })).toBe('Verglichen mit acme/site, Commit 0123456');
	});

	it('tells the person who approves where the files of a plan come from', () => {
		expect(planSource({ kind: 'upload', ref: source.commit, source: { ...source, onDefaultBranch: true } })).toEqual({
			text: 'Aus GitHub: acme/site, Branch feature/neu, Commit 0123456', warning: false
		});
		expect(planSource({ kind: 'upload', ref: source.commit, source: { ...source, onDefaultBranch: false } })).toEqual({
			text: 'Aus GitHub: acme/site, Branch feature/neu, Commit 0123456', warning: true
		});
		// Files sent by the caller: the named state is only their claim.
		expect(planSource({ kind: 'upload', ref: source.commit })).toEqual({ text: `Dateien vom Aufrufer. Angegebener Stand (ungeprüft): ${source.commit}`, warning: false });
		expect(planSource({ kind: 'upload' })).toBeNull();
		// A way back restores backups; it keeps naming the state of the run it takes back.
		expect(planSource({ kind: 'rollback', ref: 'abc' })).toEqual({ text: 'Stand: abc', warning: false });
	});

	it('asks GitHub for the choice and compares without sending any file', async () => {
		const calls: { url: string; method: string; body: unknown }[] = [];
		vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
			calls.push({ url: String(url), method: init.method ?? 'GET', body: init.body ? JSON.parse(String(init.body)) : undefined });
			return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'Content-Type': 'application/json' } });
		});
		await api.deployGitHub('t 1');
		await api.deployGitHub('t 1', 'acme/site');
		await api.compareDeployTarget('t 1', { repository: 'acme/site', ref: 'main' });
		vi.unstubAllGlobals();
		expect(calls.map((c) => `${c.method} ${c.url.replace(/^.*\/v1/, '')}`)).toEqual([
			'GET /deploy-targets/t%201/github',
			'GET /deploy-targets/t%201/github?repository=acme%2Fsite',
			'POST /deploy-targets/t%201/compare'
		]);
		expect(calls[2].body).toEqual({ repository: 'acme/site', ref: 'main' });
	});

	it('has an understandable text for every GitHub reason', () => {
		const codes = ['not_configured', 'config_invalid', 'repository_not_allowed', 'repository_required', 'branch_missing', 'commit_missing', 'commit_foreign', 'ref_invalid',
			'repository_too_large', 'assignment_revoked', 'installation_removed', 'installation_suspended', 'repository_removed', 'repository_changed', 'repository_access_lost',
			'auth_failed', 'forbidden', 'not_found', 'unavailable', 'failed'].map((c) => `deploy_github_${c}`);
		const texts = codes.map((c) => deployErrorText(c));
		for (const [i, text] of texts.entries()) expect(text, codes[i]).not.toBe(deployErrorText('something_else'));
		expect(new Set(texts).size).toBe(texts.length);
		expect(deployErrorText('deploy_github_not_configured')).toContain('GitHub-App');
		expect(deployErrorText('deploy_github_repository_not_allowed')).toContain('zuordnen');
		expect(deployErrorText('deploy_github_branch_missing')).toContain('Branch');
	});
});

describe('file tree', () => {
	it('builds folders first with counts; only differences hides same files', () => {
		const files = [
			{ path: 'index.php', serverPath: 'index.php', status: 'same' as const },
			{ path: 'css/app.css', serverPath: 'css/app.css', status: 'changed' as const },
			{ path: '', serverPath: 'css/designer.css', status: 'serverOnly' as const },
			{ path: 'public/a.php', serverPath: 'htdocs/a.php', status: 'new' as const }
		];
		const tree = buildTree(files);
		expect(tree.children.map((c) => c.name)).toEqual(['css', 'htdocs', 'index.php']);
		const css = tree.children[0];
		expect(css.kind === 'dir' && css.counts).toEqual({ changed: 1, serverOnly: 1 });
		expect(css.kind === 'dir' && css.total).toBe(2);
		expect(buildTree(files, true).children.map((c) => c.name)).toEqual(['css', 'htdocs']);
		// A file and a folder of the same name, and two repo files on one server path: distinct rows, no crash.
		const clash = buildTree([
			{ path: 'a', serverPath: 'a', status: 'new' },
			{ path: 'x/a/b', serverPath: 'a/b', status: 'new' },
			{ path: 'y/a/b', serverPath: 'a/b', status: 'changed' }
		]);
		expect(clash.children.map((c) => `${c.kind}:${c.path}`)).toEqual(['dir:a', 'file:a']);
		expect(clash.total).toBe(2);
		expect(summaryOf({ ok: true, files })).toEqual({ changed: 1, new: 1, serverOnly: 1, unverified: 0, same: 1 });
	});
});

const plan = (over: Partial<DeployPlan> = {}): DeployPlan => ({
	id: 'a',
	targetID: 't1',
	targetName: 'Kubus Test',
	kind: 'upload',
	state: 'requested',
	createdAt: '2026-11-28T10:00:00Z',
	expiresAt: '2026-11-29T10:00:00Z',
	overrideDrift: false,
	summary: { upload: 1, delete: 0, unchanged: 0, serverOnly: 0, blocked: 0, skipped: 0 },
	files: [],
	blockers: [],
	findings: [],
	blocked: false,
	overridable: false,
	written: [],
	canRollback: false,
	...over
});

describe('deploy upload plans', () => {
	it('offers approval only for open plans whose locks can be overridden', () => {
		expect(['planned', 'requested', 'rejected', 'expired', 'running', 'succeeded', 'failed'].filter((state) => isOpenPlan(plan({ state })))).toEqual(['planned', 'requested']);
		expect(canApprove(plan())).toBe(true);
		// Nobody asked for it yet: only a way back (planned by the person here) may be approved without a request.
		expect(canApprove(plan({ state: 'planned' }))).toBe(false);
		expect(canApprove(plan({ state: 'planned', kind: 'rollback' }))).toBe(true);
		expect(canApprove(plan({ blocked: true, overridable: true }))).toBe(true);
		expect(canApprove(plan({ blocked: true, overridable: false }))).toBe(false);
		expect(canApprove(plan({ state: 'succeeded' }))).toBe(false);
	});

	it('shows waiting requests first and hides a second way back', () => {
		const run = plan({ id: 'run', state: 'succeeded', canRollback: true });
		const back = plan({ id: 'back', kind: 'rollback', state: 'planned', sourcePlanID: 'run' });
		expect(sortPlans([run, back, plan({ id: 'ask' })]).map((p) => p.id)).toEqual(['ask', 'run', 'back']);
		expect(hasOpenRollback([run, back], run)).toBe(true);
		expect(hasOpenRollback([run, { ...back, state: 'rejected' }], run)).toBe(false);
	});

	it('tells busy planning apart from a running upload', () => {
		expect(deployErrorText('deploy_planning_busy')).not.toBe(deployErrorText('deploy_target_busy'));
		expect(deployErrorText('deploy_planning_busy')).not.toBe(deployErrorText('something_else'));
	});

	it('has a text for every reason a person can meet when deciding', () => {
		const codes = ['blocked', 'stale', 'expired', 'decided', 'not_requested', 'limit', 'too_large'].map((c) => `deploy_plan_${c}`);
		codes.push('deploy_target_busy', 'deploy_prod_confirm_required', 'deploy_prod_unencrypted', 'deploy_rollback_not_latest', 'deploy_backup_missing', 'deploy_interrupted', 'deploy_verify_failed', 'deploy_symlink_in_path', 'deploy_content_unreadable', 'deploy_failed');
		for (const code of codes) expect(deployErrorText(code), code).not.toBe(deployErrorText('something_else'));
	});

	it('approves with the explicit override flag and never sends file contents', async () => {
		const calls: { url: string; method: string; body: unknown }[] = [];
		vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
			calls.push({ url: String(url), method: init.method ?? 'GET', body: init.body ? JSON.parse(String(init.body)) : undefined });
			return new Response(JSON.stringify({ items: [] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
		});
		await api.deployPlans('t 1');
		await api.requestDeployPlan('p1');
		await api.approveDeployPlan('p1', true);
		await api.approveDeployPlan('p1', false, true);
		await api.rejectDeployPlan('p1');
		await api.rollbackDeployPlan('p1');
		vi.unstubAllGlobals();
		expect(calls.map((c) => `${c.method} ${c.url.replace(/^.*\/v1/, '')}`)).toEqual([
			'GET /deploy-targets/t%201/plans',
			'POST /deploy-plans/p1/request',
			'POST /deploy-plans/p1/approve',
			'POST /deploy-plans/p1/approve',
			'POST /deploy-plans/p1/reject',
			'POST /deploy-plans/p1/rollback'
		]);
		expect(calls[2].body).toEqual({ overrideDrift: true });
		// Production is only confirmed when the person said so.
		expect(calls[3].body).toEqual({ overrideDrift: false, confirmProd: true });
	});
});

describe('production (card 682BB5C2, ADR 0045)', () => {
	it('offers the upload button for test and for encrypted production, never for plain FTP production', () => {
		expect(uploadLabel({ stage: 'test', protocol: 'sftp' })).toBe('Auf Test hochladen');
		expect(uploadLabel({ stage: 'test', protocol: 'ftp' })).toBe('Auf Test hochladen');
		for (const protocol of ['sftp', 'ftps', 'ftps-implicit']) expect(uploadLabel({ stage: 'prod', protocol })).toBe('Auf Prod hochladen');
		expect(uploadLabel({ stage: 'prod', protocol: 'ftp' })).toBeUndefined();
	});

});

describe('rights on the server (card A6B8A6E0)', () => {
	it('names a missing write right apart from a refused login, with the step and the folder', () => {
		const create = 'Dateien anlegen ist nicht erlaubt. Diese Anmeldung darf auf dem Server lesen, aber in diesem Ordner keine Datei anlegen. Rechte beim Hoster prüfen oder einen Benutzer mit Schreibrecht eintragen.';
		expect(deployErrorText('deploy_write_denied')).toBe(create);
		expect(deployErrorText('deploy_read_denied')).toContain('Kein Leserecht');
		expect(deployErrorText('deploy_auth_failed')).toContain('Anmeldung abgelehnt');
		expect(failureText('deploy_write_denied', 'write', 'css')).toBe(`Beim Schreiben: ${create} Betroffener Ordner: css`);
		expect(failureText('deploy_write_denied', 'write', '')).toMatch(/Betroffener Ordner: Basispfad$/);
		expect(failureText('deploy_auth_failed', 'login')).toBe('Beim Anmelden: Anmeldung abgelehnt: Benutzer, Passwort oder Schlüssel stimmen nicht.');
		// Old plans have no step: the plain text as before.
		expect(failureText('deploy_unreachable')).toBe('Der Server ist nicht erreichbar.');
		expect(failureText(undefined)).toBe(deployErrorText('deploy_failed'));
	});

	it('says what was refused in each step instead of "Kein Schreibrecht" (abnahme f-a5b894fb)', () => {
		const texts = ['deploy_write_denied', 'deploy_folder_denied', 'deploy_rename_denied', 'deploy_time_denied', 'deploy_delete_denied'].map((c) =>
			deployErrorText(c)
		);
		expect(new Set(texts).size).toBe(5);
		expect(texts.some((x) => x.includes('Kein Schreibrecht'))).toBe(false);
		expect(deployErrorText('deploy_folder_denied')).toContain('Ordner anlegen');
		expect(deployErrorText('deploy_rename_denied')).toContain('Umbenennen');
		expect(deployErrorText('deploy_time_denied')).toContain('Änderungszeit');
		// Abnahme f-6b118920: a refused delete never says "Dateien anlegen"; the connection test's probe file is named.
		expect(deployErrorText('deploy_delete_denied')).toMatch(/^Löschen ist nicht erlaubt\./);
		expect(deployErrorText('deploy_delete_denied')).not.toContain('anlegen ist nicht erlaubt');
		expect(deployErrorText('deploy_delete_denied')).toContain('.todolino-schreibtest-');
		// Only SFTP tries a second time without the time.
		expect(deployErrorText('deploy_time_denied')).toContain('Bei SFTP');
		expect(failureText('deploy_rename_denied', 'write', 'css')).toMatch(/^Beim Schreiben: Umbenennen ist nicht erlaubt\..*Betroffener Ordner: css$/);
	});

	it('shows reading and writing of the connection test apart', () => {
		expect(testRights({ ok: false, code: 'deploy_write_denied', read: true, write: false })).toBe('Lesen: geht · Schreiben: geht nicht');
		expect(testRights({ ok: true, read: true, write: true })).toBe('Lesen: geht · Schreiben: geht');
		expect(testRights({ ok: false, code: 'deploy_host_key_unconfirmed' })).toBeUndefined();
	});
});

describe('take over from PhpStorm (card 2A06456E)', () => {
	const result = {
		ok: true,
		servers: ['Beispiel Prod', 'Beispiel Test'],
		server: 'Beispiel Test',
		basePath: 'test/htdocs',
		skipped: ['/anderswo/log'],
		rules: {
			includes: [],
			excludes: ['cache/**', '/public/_archiv', '/server'],
			mappings: [
				{ local: 'public', remote: '' },
				{ local: 'build/assets', remote: 'assets' }
			],
			defaultExcludes: true
		}
	};

	it('names only the excludes that PhpStorm adds to the stored ones', () => {
		expect(phpStormAdded(target, result)).toEqual(['/public/_archiv', '/server']);
		expect(phpStormAdded(target, { ok: false, code: 'deploy_phpstorm_invalid' })).toEqual([]);
	});

	it('adds them to the form, replaces the mappings and takes the base path only when asked', () => {
		const form = { ...formOf(target), excludes: 'cache/**\n*.bak\n/server' };
		const kept = applyPhpStorm(form, target, result, false);
		expect(kept.excludes).toBe('cache/**\n*.bak\n/server\n/public/_archiv');
		expect(kept.mappings).toBe('public -> \nbuild/assets -> assets');
		expect(kept.basePath).toBe('site');
		expect(applyPhpStorm(form, target, result, true).basePath).toBe('test/htdocs');
		// The form stays valid: the mappings parse, nothing else changed.
		expect(writeBody(kept, target)).toEqual({
			body: { rules: { includes: [], excludes: ['cache/**', '*.bak', '/server', '/public/_archiv'], mappings: result.rules.mappings, defaultExcludes: true } }
		});
	});

	it('sends the pasted file or asks for the repository, and has texts for every reason', async () => {
		const calls: { url: string; body: unknown }[] = [];
		vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
			calls.push({ url: String(url), body: init.body ? JSON.parse(String(init.body)) : undefined });
			return new Response(JSON.stringify(result), { status: 200, headers: { 'Content-Type': 'application/json' } });
		});
		await api.importPhpStorm('t 1', { xml: '<project/>' });
		await api.importPhpStorm('t 1', { fromRepository: true, server: 'Beispiel Prod' });
		vi.unstubAllGlobals();
		expect(calls.map((c) => c.url.replace(/^.*\/v1/, ''))).toEqual(['/deploy-targets/t%201/phpstorm', '/deploy-targets/t%201/phpstorm']);
		expect(calls[1].body).toEqual({ fromRepository: true, server: 'Beispiel Prod' });
		for (const code of ['deploy_phpstorm_invalid', 'deploy_phpstorm_missing', 'deploy_phpstorm_server_missing']) {
			expect(deployErrorText(code)).not.toBe(deployErrorText('deploy_failed'));
		}
	});
});

describe('first upload over a server PhpStorm filled (card 2A06456E)', () => {
	const newer = { path: 'kontakt.php', serverPath: 'kontakt.php', reason: 'server_newer', overridable: true, serverModified: '2026-11-30T09:15:00Z' };
	const unknown = { path: 'a.php', serverPath: 'a.php', reason: 'unknown_server_state', overridable: true };
	const changed = { path: 'b.php', serverPath: 'b.php', reason: 'server_changed', overridable: true };

	it('names when the server file changed', () => {
		expect(blockerText(newer)).toMatch(/^auf dem Server neuer als der Stand im Repo \(30\.11\.2026, \d{2}:15\)$/);
		expect(blockerText({ ...newer, serverModified: undefined })).toBe('auf dem Server neuer als der Stand im Repo');
		expect(blockerText(changed)).toBe('auf dem Server geändert');
	});

	it('offers "Ist mein alter Stand" only when Todolino never wrote the locked files', () => {
		expect(isFirstUploadLock([newer, unknown])).toBe(true);
		expect(isFirstUploadLock([newer, changed])).toBe(false);
		expect(isFirstUploadLock([])).toBe(false);
	});
});

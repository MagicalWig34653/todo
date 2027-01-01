import { describe, expect, it, vi } from 'vitest';
import { ApiError, api } from '../src/lib/api.js';
import { reproposeRef, applyPhpStorm, phpStormAdded, blockerText, lockExplanation, pendingLockText, supersededText, isFirstUploadLock, buildTree, compareChoice, deployErrorText, doneText, changedAnywayText, failureText, testFailureText, transferFailureText, testRights, emptyForm, endpointLabel, formOf, planSource, writeBody, canApprove, hasOpenRollback, isOpenPlan, sortPlans, isWritable, type DeployPlan, type DeployTarget } from '../src/lib/deploy.js';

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
		// Card CD765F30: the connection limit is optional and FTP only.
		for (const maxConnections of ['0', '33', '1.5']) expect(writeBody({ ...f, password: 'pw', protocol: 'ftp', maxConnections })).toEqual({ problem: 'maxConnections' });
		expect(writeBody({ ...f, password: 'pw', protocol: 'ftp', maxConnections: '2' })).toMatchObject({ body: { maxConnections: 2 } });
		expect((writeBody({ ...f, password: 'pw', protocol: 'ftp' }) as { body: object }).body).not.toHaveProperty('maxConnections');
		expect((writeBody({ ...f, password: 'pw', maxConnections: '2' }) as { body: object }).body).not.toHaveProperty('maxConnections');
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
		// Abnahme f-6b118920, Runde 2: each fixed lock names the one reason that applies, the typo is no lock.
		const fixed = ['deploy_target_loopback', 'deploy_target_metadata', 'deploy_target_link_local', 'deploy_target_blocked'].map((c) => deployErrorText(c));
		expect(new Set(fixed).size).toBe(4);
		for (const text of fixed) {
			expect(text).toContain('Grund:');
			expect(text).toContain('Niemand kann diese Sperre aufheben');
			expect(text).not.toContain('Tippfehler');
		}
		const [loopback, metadata, linkLocal] = fixed;
		expect(loopback).toMatch(/^Loopback-Adresse/);
		expect(loopback).not.toContain('169.254');
		expect(metadata).toMatch(/^Adresse eines Cloud-Metadatendienstes/);
		expect(linkLocal).toMatch(/^Link-Local-Adresse/);
		expect(blocked).toMatch(/^Reservierter Adressbereich/);
		expect(blocked).not.toContain('Todolino-Server selbst');
		const typo = deployErrorText('deploy_target_unresolvable');
		expect(typo).toMatch(/^Dieser Name lässt sich nicht auflösen\./);
		expect(typo).toContain('Tippfehler');
		expect(typo).not.toContain('Sperre');
		// The address the person typed stands in front, so the message says which entry it is about.
		expect(deployErrorText(new ApiError(400, 'deploy_target_loopback'), 'localhost')).toBe(`Host „localhost“: ${loopback}`);
		expect(deployErrorText(new ApiError(400, 'deploy_auth_failed'), 'localhost')).toBe(deployErrorText('deploy_auth_failed'));
		const own = deployErrorText('deploy_target_own_server');
		// What, why, and who changes it with which concrete step.
		expect(own).toContain('Todolino-Server selbst');
		expect(own).toContain('Grund:');
		expect(own).toContain('DEPLOY_ALLOW_OWN_SERVER=true');
		expect(own).toContain('Wer den Todolino-Server betreibt');
		expect(loopback).toContain('192.168.x.x');
		// The old code is no longer returned; it only reads as a hint for plans of older versions.
		const old = deployErrorText(new ApiError(400, 'deploy_target_not_allowed'));
		expect(old).toContain('für alle Konten erlaubt');
		expect(old).not.toContain('Administrator');
		expect(old).not.toBe(blocked);
	});

	it('names the other FTP programs for a full server and never ends at a limit of 1', () => {
		const text = deployErrorText('deploy_too_many_connections');
		expect(text).toContain('Schließe andere FTP-Programme');
		expect(text).toContain('Steht dort schon 1');
		expect(text).not.toContain('kleinere Zahl');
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

	it('describes a rollback with a short commit ID and its title, including legacy plans without a title', () => {
		const ref = '0123456789abcdef0123456789abcdef01234567';
		expect(planSource({ kind: 'rollback', ref, commitTitle: 'Kontaktseite aktualisieren' })).toEqual({
			text: 'Stand: 0123456 · Kontaktseite aktualisieren', warning: false
		});
		expect(planSource({ kind: 'rollback', ref })).toEqual({ text: 'Stand: 0123456', warning: false });
		expect(planSource({ kind: 'rollback', ref: 'Freigabe Dezember' })).toEqual({ text: 'Stand: Freigabe Dezember', warning: false });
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
		expect(['planned', 'requested', 'rejected', 'expired', 'superseded', 'running', 'succeeded', 'failed'].filter((state) => isOpenPlan(plan({ state })))).toEqual(['planned', 'requested']);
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
		const codes = ['blocked', 'stale', 'expired', 'decided', 'not_requested', 'too_large'].map((c) => `deploy_plan_${c}`);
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
	it('allows writing on test and on encrypted production, never on plain FTP production', () => {
		expect(isWritable({ stage: 'test', protocol: 'sftp' })).toBe(true);
		expect(isWritable({ stage: 'test', protocol: 'ftp' })).toBe(true);
		for (const protocol of ['sftp', 'ftps', 'ftps-implicit'] as const) expect(isWritable({ stage: 'prod', protocol })).toBe(true);
		expect(isWritable({ stage: 'prod', protocol: 'ftp' })).toBe(false);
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
		// Abnahme f-6b118920: a refused delete never says "Dateien anlegen"; creating and overwriting still work.
		expect(deployErrorText('deploy_delete_denied')).toMatch(/^Löschen ist nicht erlaubt\./);
		expect(deployErrorText('deploy_delete_denied')).not.toContain('anlegen ist nicht erlaubt');
		expect(deployErrorText('deploy_delete_denied')).toContain('Anlegen und Überschreiben gehen');
		// Only SFTP tries a second time without the time.
		expect(deployErrorText('deploy_time_denied')).toContain('Bei SFTP');
		expect(failureText('deploy_rename_denied', 'write', 'css')).toMatch(/^Beim Schreiben: Umbenennen ist nicht erlaubt\..*Betroffener Ordner: css$/);
	});

	it('shows reading and writing of the connection test apart', () => {
		expect(testRights({ ok: false, code: 'deploy_write_denied', read: true, write: false })).toBe('Lesen: geht · Schreiben: geht nicht');
		expect(testRights({ ok: true, read: true, write: true })).toBe('Lesen: geht · Schreiben: geht');
		expect(testRights({ ok: false, code: 'deploy_host_key_unconfirmed' })).toBeUndefined();
		// Abnahme f-6b118920, Runde 2: the probe was written, only deleting it failed. Writing works, deleting does not.
		expect(testRights({ ok: false, code: 'deploy_delete_denied', read: true, write: true, delete: false })).toBe('Lesen: geht · Schreiben: geht · Löschen: geht nicht');
		expect(testRights({ ok: true, read: true, write: true, delete: true })).toBe('Lesen: geht · Schreiben: geht · Löschen: geht');
	});

	it('names the real cause of a refused delete: the probe file in the test, the file of the run in a run (abnahme f-6b118920, Runde 2)', () => {
		const test = testFailureText({ ok: false, code: 'deploy_delete_denied', read: true, write: true, delete: false, step: 'delete', failedFolder: '' });
		expect(test).toMatch(/^Beim Löschen: Löschen ist nicht erlaubt\./);
		expect(test).toContain('Die Probedatei des Verbindungstests (.todolino-schreibtest-….txt) liegt noch im Basispfad');
		expect(test).not.toContain('Betroffener Ordner');
		const plan = { code: 'deploy_delete_denied', failedStep: 'delete', failedPath: 'designer.html', failedFolder: '' } as DeployPlan;
		const run = transferFailureText(plan);
		expect(run).toMatch(/^Beim Löschen: Löschen ist nicht erlaubt\./);
		expect(run).toContain('„designer.html“ liegt weiter auf dem Server.');
		expect(run).not.toContain('Verbindungstest');
		expect(run).not.toContain('Probedatei');
		expect(run).not.toContain('Betroffener Ordner');
		// Other test failures read as before.
		expect(testFailureText({ ok: false, code: 'deploy_write_denied', read: true, write: false, step: 'write', failedFolder: 'css' })).toBe(
			failureText('deploy_write_denied', 'write', 'css')
		);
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
		expect(blockerText(changed)).toBe('Server-Änderung, steht nicht im Repo');
	});

	it('offers "Ist mein alter Stand" only when Todolino never wrote the locked files', () => {
		expect(isFirstUploadLock([newer, unknown])).toBe(true);
		expect(isFirstUploadLock([newer, changed])).toBe(false);
		expect(isFirstUploadLock([])).toBe(false);
	});
});

describe('result of a finished run (abnahme f-6b118920, Runde 2, Befund 6)', () => {
	const file = (serverPath: string, action: string) => ({ path: serverPath, serverPath, action, reason: action === 'delete' ? 'remove' : 'new' });
	const plan = (files: ReturnType<typeof file>[], written: string[]) => ({ files, written }) as unknown as DeployPlan;
	it('says what was uploaded and what was deleted instead of calling a delete "geschrieben"', () => {
		expect(doneText(plan([file('designer.html', 'delete')], ['designer.html']))).toBe('1 Datei gelöscht.');
		expect(doneText(plan([file('a.php', 'upload'), file('b.php', 'upload')], ['a.php', 'b.php']))).toBe('2 Dateien geschrieben.');
		expect(doneText(plan([file('a.php', 'upload'), file('x.html', 'delete'), file('y.html', 'delete')], ['a.php', 'x.html', 'y.html']))).toBe(
			'1 Datei geschrieben, 2 Dateien gelöscht.'
		);
		expect(doneText(plan([], []))).toBe('0 Dateien geschrieben.');
	});
	it('says „1 Datei wurde“ for one file that changed despite the failure', () => {
		expect(changedAnywayText(1)).toBe('1 Datei wurde trotzdem geändert.');
		expect(changedAnywayText(3)).toBe('3 Dateien wurden trotzdem geändert.');
		expect(changedAnywayText(1, true)).toBe('1 Datei wurde bereits geändert.');
		expect(changedAnywayText(2, true)).toBe('2 Dateien wurden bereits geändert.');
	});
});

describe('one proposal per target, locks in plain words (card 6D52838B)', () => {
	const changed = (serverPath: string) => ({ path: serverPath, serverPath, reason: 'server_changed', overridable: true });

	it('says what is different on the server, whether it gets lost and what to do', () => {
		const one = lockExplanation([changed('index.php')]);
		expect(one).toEqual({
			what: 'Jemand hat index.php direkt auf dem Server geändert. Diese Fassung steht nirgends im Repo, auch nicht in älteren Ständen.',
			loss: 'Geht verloren? Beim Überschreiben ja: Die Änderung ist dann nicht mehr live und fehlt im Repo. Todolino sichert sie vorher, du kannst sie zurückholen.',
			advice: 'Empfehlung: Hol die Änderung als Pull Request ins Repo, führe ihn zusammen und schlag dann neu vor.',
			override: null,
			inPr: false
		});
		expect(lockExplanation([changed('index.php'), changed('css/app.css')])?.what).toBe(
			'Jemand hat 2 Dateien direkt auf dem Server geändert. Diese Fassungen stehen nirgends im Repo, auch nicht in älteren Ständen.'
		);
		// The way to overwrite is named where it is reachable (abnahme f-84961703, B4).
		expect(lockExplanation([changed('index.php')], 'here')?.override).toBe('Soll die Änderung weg: unten „Server-Änderung überschreiben“ anhaken und freigeben.');
		expect(lockExplanation([changed('index.php')], 'review')?.override).toBe('Soll die Änderung weg: „Vorschlag prüfen“ öffnen, dort „Server-Änderung überschreiben“ anhaken und freigeben.');
		// Other locks keep their own texts.
		expect(lockExplanation([{ ...changed('a.php'), reason: 'server_newer' }])).toBeNull();
		expect(lockExplanation([])).toBeNull();
	});

	it('names the newer proposal that replaced an old one', () => {
		const newer = plan({ id: 'neu', createdAt: '2026-12-05T12:10:00Z', requestedBy: 'Claude Code' });
		const old = plan({ id: 'alt', state: 'superseded', supersededBy: 'neu' });
		expect(supersededText(old, [old, newer])).toMatch(/^Ersetzt durch den neueren Vorschlag von Claude Code \(05\.12\.26, \d{2}:10\)\.$/);
		expect(supersededText(old, [old])).toBe('Ersetzt durch einen neueren Vorschlag.');
		expect(supersededText(newer, [old, newer])).toBeNull();
		expect(sortPlans([old, newer]).map((p) => p.id)).toEqual(['neu', 'alt']);
	});

	it('shows on the waiting proposal that it is locked and by what (abnahme f-84961703, B1)', () => {
		const lock = (serverPath: string, reason = 'server_changed') => ({ path: serverPath, serverPath, reason, overridable: true });
		expect(pendingLockText(plan({ state: 'requested', blocked: true, blockers: [lock('index.php')] }))).toBe('Gesperrt: 1 Server-Änderung, steht nicht im Repo');
		expect(pendingLockText(plan({ state: 'requested', blocked: true, blockers: [lock('a.php'), lock('b.php')] }))).toBe('Gesperrt: 2 Server-Änderungen, stehen nicht im Repo');
		expect(pendingLockText(plan({ state: 'requested', blocked: true, blockers: [lock('a.php', 'server_newer')] }))).toBe('Gesperrt: Vor der Freigabe prüfen, was auf dem Server anders ist');
		expect(pendingLockText(plan({ state: 'requested' }))).toBeNull();
	});

	it('plans a new proposal from the default branch: the pull request merges there, whatever branch the old one came from (abnahme f-84961703 R3, N1)', () => {
		const source = { repository: 'acme/site', ref: 'historie', commit: 'abcdef1', defaultBranch: 'main', onDefaultBranch: false };
		expect(reproposeRef(source)).toBe('main');
		expect(reproposeRef({ ...source, ref: 'abcdef1' })).toBe('main');
		expect(reproposeRef({ ...source, ref: 'main', onDefaultBranch: true })).toBe('main');
	});

	it('names the open pull request and the next step instead of fetching again (abnahme f-84961703 R2, B1)', () => {
		const pr1 = { number: 1, url: 'https://github.example/acme/site/pull/1' };
		const inPr = { ...changed('index.php'), pullRequest: pr1 };
		const next = lockExplanation([inPr], 'here');
		expect(next?.inPr).toBe(true);
		expect(next?.advice).toBe('Nächster Schritt: Pull Request #1 auf GitHub zusammenführen. Das macht, wer im Repo schreiben darf. Danach hier „Neu vorschlagen“ (wer das Projekt bearbeiten darf): Der neue Vorschlag ist dann ohne Sperre.');
		// A pull made in this view counts too, by server path; several requests are listed.
		expect(lockExplanation([changed('a.php'), inPr], null, { 'a.php': { number: 3, url: 'u' } })?.advice).toMatch(/^Nächster Schritt: die Pull Requests #1, #3 auf GitHub zusammenführen\./);
		// One change still outside a pull request: the old advice, fetching stays.
		expect(lockExplanation([changed('a.php'), inPr])).toMatchObject({ inPr: false, advice: 'Empfehlung: Hol die Änderung als Pull Request ins Repo, führe ihn zusammen und schlag dann neu vor.' });
		expect(pendingLockText(plan({ state: 'requested', blocked: true, blockers: [inPr] }))).toBe('Gesperrt: Server-Änderung liegt im Pull Request #1. Zusammenführen, dann neu vorschlagen');
		expect(pendingLockText(plan({ state: 'requested', blocked: true, blockers: [changed('a.php')] }), { 'a.php': pr1 })).toBe('Gesperrt: Server-Änderung liegt im Pull Request #1. Zusammenführen, dann neu vorschlagen');
	});
});

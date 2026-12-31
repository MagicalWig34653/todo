/**
 * Deploy targets, phase 1b (card 354ADE12, contracts/deploy.yaml, ADR 0039): types of `/v1/.../deploy-targets` and the pure rules
 * of the PWA pages (form <-> request body, error texts, choice of the GitHub state, compare result -> file tree). No DOM.
 *
 * The PWA creates and edits targets, confirms the SFTP host key, runs the connection test and the compare, and (phase 3, ADR 0044)
 * shows upload plans: only a person's approval here writes to a server. Passwords and keys are write-only: never returned.
 */

import { ApiError } from './api.js';
import { t, type MessageKey } from './i18n/index.js';
import { de } from './i18n/de.js';

export const DEPLOY_PROTOCOLS = ['sftp', 'ftps', 'ftps-implicit', 'ftp'] as const;
export type DeployProtocol = (typeof DEPLOY_PROTOCOLS)[number];
export const DEPLOY_STAGES = ['test', 'prod'] as const;
export type DeployStage = (typeof DEPLOY_STAGES)[number];
export const SYNC_STATUSES = ['changed', 'new', 'serverOnly', 'unverified', 'same'] as const;
export type SyncStatus = (typeof SYNC_STATUSES)[number];

export interface DeployRules {
	includes?: string[];
	excludes?: string[];
	mappings?: { local: string; remote: string }[];
	defaultExcludes?: boolean;
}

/** Why the deploy key is locked for readers, and who can change it: the owner of the project (card D091535A). */
export function needsEditText(project: { ownerName?: string; ownerType?: string }): string {
	const name = project.ownerName?.trim();
	if (!name) return t('deploy.locked.nobody');
	return t(project.ownerType === 'team' ? 'deploy.locked.team' : 'deploy.locked.owner', { name });
}

export interface DeployTarget {
	id: string;
	projectID: string;
	name: string;
	stage: string;
	protocol: string;
	host: string;
	port: number;
	basePath: string;
	username: string;
	authMethod: 'password' | 'key';
	hostKey: { confirmed: boolean; type?: string; fingerprint?: string };
	tlsCertificatePinned: boolean;
	/** FTP/FTPS: most connections open at the same time; absent = no limit. */
	maxConnections?: number;
	healthURL?: string;
	healthURLs?: string[];
	reviewCardOnFetch?: boolean;
	rules: DeployRules;
	effectiveExcludes: string[];
	createdAt: string;
	updatedAt: string;
}

/** Body of POST and PATCH. Missing fields stay; `null` removes a secret or the certificate. */
export interface DeployTargetWrite {
	name?: string;
	stage?: string;
	protocol?: string;
	host?: string;
	port?: number;
	basePath?: string;
	username?: string;
	password?: string | null;
	privateKey?: string | null;
	privateKeyPassphrase?: string | null;
	tlsCertificate?: string | null;
	maxConnections?: number | null;
	healthURL?: string | null;
	healthURLs?: string[];
	reviewCardOnFetch?: boolean;
	rules?: DeployRules;
}

export interface DeployTestResult {
	ok: boolean;
	code?: string;
	files?: number;
	offeredHostKey?: { type?: string; fingerprint?: string };
	/** Card A6B8A6E0: logged in and read the base path / wrote and removed a probe file; absent before the host key is confirmed. */
	read?: boolean;
	write?: boolean;
	/** Abnahme f-6b118920: the probe file was removed again; `false` = writing works, deleting is refused. */
	delete?: boolean;
	/** `login` | `read` | `write` | `delete`: the step that failed. */
	step?: string;
	/** The folder a write was refused in, `""` = base path. */
	failedFolder?: string;
	/** `false`: the server refuses to set the modification time (chtimes); the test went through without it (abnahme f-a5b894fb). */
	timeKept?: boolean;
}

/** Repositories and branches the compare of one target can choose from (`GET .../github`). */
export interface DeployGitHubInfo {
	ok: boolean;
	code?: string;
	repositories?: string[];
	repository?: string;
	defaultBranch?: string;
	/** The default branch first. */
	branches?: string[];
	/** There are more branches than listed. */
	more?: boolean;
}

/** The repository state the server read from GitHub. */
export interface DeploySource {
	repository: string;
	/** The chosen branch or commit. */
	ref: string;
	commit: string;
	defaultBranch: string;
	onDefaultBranch: boolean;
	/** Commit date (ISO); GitHub has no date per file. */
	committedAt?: string;
}

/** Preview of a PhpStorm `.idea/deployment.xml` (card 2A06456E, contracts/deploy.yaml 1.8.0). Changes nothing on the target. */
export interface DeployPhpStormResult {
	ok: boolean;
	code?: string;
	servers?: string[];
	server?: string;
	basePath?: string;
	skipped?: string[];
	/** The target's stored rules plus the imported excludes; the imported mappings replace the old ones. */
	rules?: DeployRules;
	/** Only from the repository: files the stored rules upload and the new ones would not. */
	newlyExcluded?: { count: number; paths: string[] };
	source?: DeploySource;
}

export interface CompareFile {
	path: string;
	serverPath: string;
	status: SyncStatus;
	requiredUploads?: string[];
	wasRolledBack?: boolean;
	uploadState?: 'new' | 'changed' | 'older' | 'conflict' | 'unverified';
	repoSize?: number;
	repoModified?: string;
	serverSize?: number;
	/** Change date of the file on the server (ISO), when the listing carried one. */
	serverModified?: string;
	/** Never uploaded, fetched or deleted (looks like a secret, or a blocked path). */
	held?: string;
	/** This server state already lies in this open pull request (card D784060E): no second fetch. */
	pullRequest?: { number: number; url: string };
	takenOverIn?: number;
}

export interface DeployCompareResult {
	ok: boolean;
	code?: string;
	summary?: Partial<Record<SyncStatus, number>>;
	files?: CompareFile[];
	source?: DeploySource;
	excludedCount?: number;
	excludedPaths?: string[];
	dependencyInspectionIncomplete?: boolean;
}

export const defaultPort = (protocol: string): number => (protocol === 'sftp' ? 22 : protocol === 'ftps-implicit' ? 990 : 21);
export const protocolLabel = (protocol: string): string =>
	protocol === 'ftps-implicit' ? 'FTPS (implizit)' : protocol === 'ftps' ? 'FTPS' : protocol === 'ftp' ? 'FTP' : protocol === 'sftp' ? 'SFTP' : protocol;
export const stageLabel = (stage: string): string => (stage === 'prod' ? 'Prod' : stage === 'test' ? 'Test' : stage);

/** `user@host:port/path` for the list (the base path is shown as stored; "" = login directory). */
export function endpointLabel(target: Pick<DeployTarget, 'username' | 'host' | 'port' | 'basePath'>): string {
	const host = target.host.includes(':') ? `[${target.host}]` : target.host;
	const path = target.basePath === '' ? '' : target.basePath.startsWith('/') ? target.basePath : `/${target.basePath}`;
	return `${target.username}@${host}:${target.port}${path}`;
}

// ---- form -----------------------------------------------------------------------------------------------------------

export interface DeployForm {
	name: string;
	stage: DeployStage;
	protocol: DeployProtocol;
	host: string;
	/** Text field; empty = default port of the protocol. */
	port: string;
	basePath: string;
	username: string;
	auth: 'password' | 'key';
	/** Text field, FTP/FTPS only; empty = no limit. */
	maxConnections: string;
	password: string;
	privateKey: string;
	passphrase: string;
	tlsCertificate: string;
	healthURL: string;
	reviewCardOnFetch: boolean;
	/** One glob per line. */
	includes: string;
	excludes: string;
	/** One `repo -> server` pair per line. */
	mappings: string;
	defaultExcludes: boolean;
	/** Existing FTPS target with a pinned certificate: remove it (system trust again). */
	removeCertificate: boolean;
}

export const emptyForm = (): DeployForm => ({
	name: '',
	stage: 'test',
	protocol: 'sftp',
	host: '',
	port: '',
	basePath: '',
	username: '',
	auth: 'password',
	maxConnections: '',
	password: '',
	privateKey: '',
	passphrase: '',
	tlsCertificate: '',
	healthURL: '',
	reviewCardOnFetch: true,
	includes: '',
	excludes: '',
	mappings: '',
	defaultExcludes: true,
	removeCertificate: false
});

const asProtocol = (p: string): DeployProtocol => ((DEPLOY_PROTOCOLS as readonly string[]).includes(p) ? (p as DeployProtocol) : 'sftp');

export function formOf(target: DeployTarget): DeployForm {
	const protocol = asProtocol(target.protocol);
	return {
		...emptyForm(),
		name: target.name,
		stage: target.stage === 'prod' ? 'prod' : 'test',
		protocol,
		host: target.host,
		port: target.port === defaultPort(protocol) ? '' : String(target.port),
		basePath: target.basePath,
		healthURL: (target.healthURLs ?? (target.healthURL ? [target.healthURL] : [])).join('\n'),
		reviewCardOnFetch: target.reviewCardOnFetch ?? true,
		username: target.username,
		auth: target.authMethod === 'key' ? 'key' : 'password',
		maxConnections: target.maxConnections === undefined ? '' : String(target.maxConnections),
		includes: (target.rules.includes ?? []).join('\n'),
		excludes: (target.rules.excludes ?? []).join('\n'),
		mappings: (target.rules.mappings ?? []).map((m) => `${m.local} -> ${m.remote}`).join('\n'),
		defaultExcludes: target.rules.defaultExcludes ?? true
	};
}

const lines = (text: string) =>
	text
		.split('\n')
		.map((l) => l.trim())
		.filter(Boolean);

export const MAX_CONNECTIONS = 32;

export type FormProblem = 'name' | 'host' | 'port' | 'username' | 'secret' | 'maxConnections' | 'authChange' | 'passphrase' | 'mappings';

export function parseMappings(text: string): { local: string; remote: string }[] | null {
	const out: { local: string; remote: string }[] = [];
	for (const line of lines(text)) {
		const parts = line.split('->');
		if (parts.length !== 2) return null;
		out.push({ local: parts[0].trim(), remote: parts[1].trim() });
	}
	return out;
}

/**
 * Turns the form into a request body. New target: everything. Existing target: only what changed, so an unchanged endpoint never
 * asks for the secret again; the server refuses an endpoint change without a new secret (deploy_credentials_required).
 */
export function writeBody(form: DeployForm, existing?: DeployTarget): { body: DeployTargetWrite } | { problem: FormProblem } {
	const name = form.name.trim();
	if (!name) return { problem: 'name' };
	const host = form.host.trim();
	if (!host) return { problem: 'host' };
	const portText = form.port.trim();
	if (portText !== '' && !/^\d{1,5}$/.test(portText)) return { problem: 'port' };
	const port = portText === '' ? defaultPort(form.protocol) : Number(portText);
	if (port < 1 || port > 65535) return { problem: 'port' };
	const username = form.username.trim();
	if (!username) return { problem: 'username' };
	const limitText = form.protocol === 'sftp' ? '' : form.maxConnections.trim();
	if (limitText !== '' && !(/^\d{1,2}$/.test(limitText) && Number(limitText) >= 1 && Number(limitText) <= MAX_CONNECTIONS)) return { problem: 'maxConnections' };
	const maxConnections = limitText === '' ? null : Number(limitText);
	const mappings = parseMappings(form.mappings);
	if (!mappings) return { problem: 'mappings' };
	const auth = form.protocol === 'sftp' ? form.auth : 'password';
	const secret = auth === 'key' ? form.privateKey.trim() : form.password;
	if (!existing && !secret) return { problem: 'secret' };
	// The server binds a passphrase to its key and the login method to the secret: neither changes without the secret.
	if (auth === 'key' && form.passphrase && !secret) return { problem: 'passphrase' };
	if (existing && !secret && (existing.authMethod === 'key') !== (auth === 'key')) return { problem: 'authChange' };

	const rules: DeployRules = { includes: lines(form.includes), excludes: lines(form.excludes), mappings, defaultExcludes: form.defaultExcludes };
	const full: DeployTargetWrite = { name, stage: form.stage, protocol: form.protocol, host, port, basePath: form.basePath.trim(), username, rules };
	if (form.protocol === 'ftps' || form.protocol === 'ftps-implicit') {
		if (form.tlsCertificate.trim()) full.tlsCertificate = form.tlsCertificate.trim();
	}
	if (!existing) {
		if (maxConnections !== null) full.maxConnections = maxConnections;
		if (form.healthURL.trim()) full.healthURLs = lines(form.healthURL);
		if (!form.reviewCardOnFetch) full.reviewCardOnFetch = false;
		if (auth === 'key') {
			full.privateKey = secret;
			if (form.passphrase) full.privateKeyPassphrase = form.passphrase;
		} else full.password = secret;
		return { body: full };
	}

	const body: DeployTargetWrite = {};
	if (form.healthURL.trim() !== (existing.healthURLs ?? (existing.healthURL ? [existing.healthURL] : [])).join('\n')) {
		body.healthURLs = lines(form.healthURL);
	}
	if (form.reviewCardOnFetch !== (existing.reviewCardOnFetch ?? true)) body.reviewCardOnFetch = form.reviewCardOnFetch;
	if (name !== existing.name) body.name = name;
	// SFTP drops the limit on the server; for FTP an emptied field removes it.
	if (form.protocol !== 'sftp' && maxConnections !== (existing.maxConnections ?? null)) body.maxConnections = maxConnections;
	if (form.stage !== existing.stage) body.stage = form.stage;
	if (form.protocol !== existing.protocol) body.protocol = form.protocol;
	if (host !== existing.host) body.host = host;
	if (port !== existing.port) body.port = port;
	if (full.basePath !== existing.basePath) body.basePath = full.basePath;
	if (username !== existing.username) body.username = username;
	if (JSON.stringify(normalRules(rules)) !== JSON.stringify(normalRules(existing.rules))) body.rules = rules;
	if (full.tlsCertificate) body.tlsCertificate = full.tlsCertificate;
	else if (form.removeCertificate && existing.tlsCertificatePinned) body.tlsCertificate = null;
	if (secret) {
		if (auth === 'key') {
			body.privateKey = secret;
			body.password = null;
			if (form.passphrase) body.privateKeyPassphrase = form.passphrase;
		} else {
			body.password = secret;
			if (existing.authMethod === 'key') body.privateKey = null;
		}
	}
	return { body };
}

const normalRules = (r: DeployRules) => ({
	includes: r.includes ?? [],
	excludes: r.excludes ?? [],
	mappings: r.mappings ?? [],
	defaultExcludes: r.defaultExcludes ?? true
});

export const problemKey = (p: FormProblem): MessageKey => `deploy.problem.${p}` as MessageKey;

/** Fixed German text for a reason code; never the server's own text. */
/** The excludes a PhpStorm preview adds to what the target has stored. */
export function phpStormAdded(target: DeployTarget, result: DeployPhpStormResult): string[] {
	const stored = new Set(target.rules.excludes ?? []);
	return (result.rules?.excludes ?? []).filter((x) => !stored.has(x));
}

/** Puts a PhpStorm preview into the form: excludes added to the typed ones, mappings replaced, base path only when asked. */
export function applyPhpStorm(form: DeployForm, target: DeployTarget, result: DeployPhpStormResult, takeBasePath: boolean): DeployForm {
	const typed = lines(form.excludes);
	const excludes = [...typed, ...phpStormAdded(target, result).filter((x) => !typed.includes(x))];
	return {
		...form,
		excludes: excludes.join('\n'),
		mappings: (result.rules?.mappings ?? []).map((m) => `${m.local} -> ${m.remote}`).join('\n'),
		basePath: takeBasePath && result.basePath !== undefined ? result.basePath : form.basePath
	};
}

/** Refusals of the address itself; the message then names the host that was typed (abnahme f-6b118920). */
const addressRefusals = new Set([
	'deploy_target_loopback',
	'deploy_target_metadata',
	'deploy_target_link_local',
	'deploy_target_blocked',
	'deploy_target_unresolvable',
	'deploy_target_own_server'
]);

export function deployErrorText(e: unknown, host?: string | null): string {
	const reason = e instanceof ApiError ? e.reason : typeof e === 'string' ? e : undefined;
	const key = `deploy.error.${reason}` as MessageKey;
	if (reason && key in de) {
		const prefix = host?.trim() && addressRefusals.has(reason) ? t('deploy.hostPrefix', { host: host.trim() }) : '';
		return prefix + t(key);
	}
	if (e instanceof ApiError && e.status === 404) return t('deploy.error.notFound');
	return t('deploy.error.generic');
}

/** Card A6B8A6E0: the error with the step it happened in and, for a refused write, the folder. */
export function failureText(code: string | null | undefined, step?: string | null, folder?: string | null, host?: string | null): string {
	const text = deployErrorText(code ?? 'deploy_failed', host);
	const key = `deploy.step.${step}` as MessageKey;
	const head = step && key in de ? `${t(key)}: ` : '';
	// A refused delete concerns one file, not a folder; the caller names it.
	const tail = folder == null || step === 'delete' ? '' : ` ${t('deploy.failedFolder', { folder: folder === '' ? t('deploy.basePathName') : folder })}`;
	return head + text + tail;
}

/** Reading and writing of a connection test apart; `undefined` when the test never logged in (host key unconfirmed). */
export function testRights(r: DeployTestResult): string | undefined {
	if (r.read === undefined || r.write === undefined) return undefined;
	const yes = (v: boolean) => t(v ? 'deploy.test.yes' : 'deploy.test.no');
	if (r.delete !== undefined) return t('deploy.test.rightsDelete', { read: yes(r.read), write: yes(r.write), delete: yes(r.delete) });
	return t('deploy.test.rights', { read: yes(r.read), write: yes(r.write) });
}

/** A failed connection test: a refused delete leaves the probe file behind, and the text says so (abnahme f-6b118920). */
export function testFailureText(r: DeployTestResult, host?: string | null): string {
	const text = failureText(r.code, r.step, r.failedFolder, host);
	return r.code === 'deploy_delete_denied' ? `${text} ${t('deploy.test.probeLeft')}` : text;
}

// ---- upload plans (phase 3, ADR 0044) --------------------------------------------------------------------------------

export interface DeployPlanFile {
	path: string;
	serverPath: string;
	/** `upload` | `delete` */
	action: string;
	/** `new` | `changed` | `older` | `drift` | `restore` | `remove` */
	reason: string;
	oldSize?: number;
	newSize?: number;
	/** The change of a closed server pull request is in this state; the pull request that brought it (0: not known). */
	takenOverIn?: number;
}

export interface DeployPlanBlocker {
	path: string;
	serverPath: string;
	/** `unknown_server_state` | `server_newer` | `server_changed` | `server_deleted` | `symlink` | `unverified` */
	reason: string;
	overridable: boolean;
	/** `server_newer`: when the server file changed (ISO 8601). */
	serverModified?: string;
	/** `server_changed`: the open pull request that already holds exactly this server state (abnahme f-84961703 R2, B1). */
	pullRequest?: { number: number; url: string };
	/** `server_changed`: that pull request is closed and its change is not in this plan. */
	closedPullRequest?: { number: number; url: string };
}

export type PulledRefs = Record<string, { number: number; url: string }>;

/**
 * Where "Neu vorschlagen" plans from: always the default branch, because "Als Pull Request holen" opens its pull request against it
 * and that is where the merge lands. A proposal from another branch would not contain the merge (abnahme f-84961703 R3, N1).
 */
export function reproposeRef(source: DeploySource): string {
	return source.defaultBranch;
}

/** The pull request that holds a blocker's server state: from the plan, or from a pull made in this view (`pulled` by server path). */
export function blockerPullRequest(b: DeployPlanBlocker, pulled: PulledRefs = {}): { number: number; url: string } | undefined {
	return b.reason === 'server_changed' ? (b.pullRequest ?? pulled[b.serverPath]) : undefined;
}

/** Distinct pull requests that hold the server changes of a lock, and whether every server change is in one. */
function pulledState(blockers: DeployPlanBlocker[], pulled: PulledRefs) {
	const changed = blockers.filter((b) => b.reason === 'server_changed');
	const refs = changed.map((b) => blockerPullRequest(b, pulled));
	const numbers = [...new Set(refs.flatMap((r) => (r ? [r.number] : [])))].sort((a, b) => a - b);
	return { changed, numbers, all: changed.length > 0 && refs.every(Boolean) };
}

/** Why one file locks; a file changed on the server after the commit says when (card 2A06456E). */
export function blockerText(b: DeployPlanBlocker): string {
	if (b.reason !== 'server_newer') return t(`deploy.plans.block.${b.reason}` as MessageKey);
	const when = b.serverModified ? new Date(b.serverModified) : null;
	if (!when || Number.isNaN(when.getTime())) return t('deploy.plans.block.server_newer');
	return t('deploy.plans.block.server_newerAt', { date: when.toLocaleString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) });
}

/**
 * Card 6D52838B: a change on the server that is nowhere in the repository (the server already checked the git history) in plain
 * words: what differs, whether it gets lost, what to do. `override` names the way to overwrite where the text stands: `here` in the
 * approval with its checkbox below, `review` on a plan card whose "Vorschlag prüfen" opens it (abnahme f-84961703, B4). `null`
 * for every other kind of lock, which keeps its own text.
 */
/**
 * The lock in plain words. Once every server change sits in a pull request the advice becomes the next step and who takes it
 * (abnahme f-84961703 R2, B1).
 */
export function lockExplanation(blockers: DeployPlanBlocker[], overrideWay: 'here' | 'review' | null = null, pulled: PulledRefs = {})
	: { what: string; loss: string; advice: string; override: string | null; inPr: boolean } | null {
	const { changed, numbers, all } = pulledState(blockers, pulled);
	if (changed.length === 0) return null;
	const advice = all
		? numbers.length === 1 ? t('deploy.plans.explain.nextInPr', { n: numbers[0] }) : t('deploy.plans.explain.nextInPrs', { list: numbers.map((n) => `#${n}`).join(', ') })
		: t('deploy.plans.explain.advice');
	return {
		what: changed.length === 1 ? t('deploy.plans.explain.whatOne', { path: changed[0].serverPath }) : t('deploy.plans.explain.what', { n: changed.length }),
		loss: t('deploy.plans.explain.loss'),
		advice,
		inPr: all,
		override: overrideWay === 'here' ? t('deploy.plans.explain.overrideHere') : overrideWay === 'review' ? t('deploy.plans.explain.overrideReview') : null
	};
}

/** The one line a waiting proposal shows when it is locked, so the compare view says it before anyone opens it (abnahme f-84961703, B1). */
export function pendingLockText(plan: DeployPlan, pulled: PulledRefs = {}): string | null {
	if (!plan.blocked) return null;
	const { numbers, all } = pulledState(plan.blockers, pulled);
	const changed = plan.blockers.filter((b) => b.reason === 'server_changed').length;
	if (changed === 0) return t('deploy.variant.pendingLocked');
	if (all) return numbers.length === 1 ? t('deploy.variant.pendingInPr', { n: numbers[0] }) : t('deploy.variant.pendingInPrs', { list: numbers.map((n) => `#${n}`).join(', ') });
	return changed === 1 ? t('deploy.variant.pendingLockedOne') : t('deploy.variant.pendingLockedMany', { n: changed });
}

/** Where a superseded proposal went: the newer one, by whom and when, if the list still holds it. */
export function supersededText(plan: DeployPlan, plans: DeployPlan[]): string | null {
	if (plan.state !== 'superseded') return null;
	const newer = plans.find((p) => p.id === plan.supersededBy);
	if (!newer) return t('deploy.plans.supersededUnknown');
	const when = new Date(newer.requestedAt ?? newer.createdAt).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });
	const by = newer.requestedBy ?? newer.createdBy;
	return by ? t('deploy.plans.supersededBy', { name: by, date: when }) : t('deploy.plans.supersededAt', { date: when });
}

/** Every lock is a file Todolino never wrote: a first upload, where the person may say it is their old state. */
export function isFirstUploadLock(blockers: DeployPlanBlocker[]): boolean {
	return blockers.length > 0 && blockers.every((b) => b.reason === 'server_newer' || b.reason === 'unknown_server_state');
}

export interface DeployPlan {
	id: string;
	targetID: string;
	targetName: string;
	/** `test` | `prod`: production runs only with the person's confirmation. */
	stage?: string;
	/** `upload` | `rollback` */
	kind: string;
	/** For a way back: the run it undoes. */
	sourcePlanID?: string;
	/** `planned` | `requested` | `rejected` | `expired` | `superseded` | `running` | `succeeded` | `failed` */
	state: string;
	/** `superseded`: the newer proposal of the same target that replaced this one (card 6D52838B). */
	supersededBy?: string;
	/** Set when the server read the files from GitHub. */
	source?: DeploySource | null;
	ref?: string;
	commitTitle?: string;
	note?: string;
	createdAt: string;
	createdBy?: string;
	requestedAt?: string;
	requestedBy?: string;
	ownProposal?: boolean;
	decidedAt?: string;
	decidedBy?: string;
	finishedAt?: string;
	expiresAt: string;
	overrideDrift: boolean;
	summary: { upload: number; delete: number; unchanged: number; serverOnly: number; blocked: number; skipped: number };
	files: DeployPlanFile[];
	blockers: DeployPlanBlocker[];
	findings: { path: string; serverPath: string; reason: string }[];
	blocked: boolean;
	overridable: boolean;
	written: string[];
	code?: string;
	healthStatus?: number | null;
	failedHealthURL?: string;
	failedPath?: string;
	/** Which step a failed transfer reached. */
	failedStep?: string;
	/** Relative directory involved in the failure, or "" for the base path. */
	failedFolder?: string;
	/** `false`: the server refused to set the modification time; the files carry the upload time. */
	timeKept?: boolean;
	canRollback: boolean;
}

export function transferFailureText(plan: DeployPlan): string {
	if (plan.code === 'deploy_health_status') return t('deploy.variant.httpFailed', { status: plan.healthStatus ?? '–' });
	if (plan.code === 'deploy_dependency_missing' && plan.failedPath) return t('deploy.variant.missingDependency', { path: plan.failedPath });
	if (plan.code === 'deploy_health_unreachable') return t('deploy.variant.httpUnavailable');
	const text = failureText(plan.code, plan.failedStep, plan.failedFolder);
	// A refused delete in a run names the file of the run that is still on the server (abnahme f-6b118920).
	return plan.code === 'deploy_delete_denied' && plan.failedPath ? `${text} ${t('deploy.run.deleteLeft', { path: plan.failedPath })}` : text;
}

/** What a finished run did: uploads are "geschrieben", deletes "gelöscht" (abnahme f-6b118920, Runde 2). */
export function doneText(plan: DeployPlan): string {
	const written = new Set(plan.written);
	const deleted = plan.files.filter((f) => f.action === 'delete' && written.has(f.serverPath)).length;
	const wrote = plan.written.length - deleted;
	const parts: string[] = [];
	if (wrote > 0 || deleted === 0) parts.push(wrote === 1 ? t('deploy.plans.wroteOne') : t('deploy.plans.wrote', { n: wrote }));
	if (deleted > 0) parts.push(deleted === 1 ? t('deploy.plans.deletedOne') : t('deploy.plans.deleted', { n: deleted }));
	return `${parts.join(', ')}.`;
}

/** Files a failed run changed anyway; `already` = the wording of the compare view ("bereits"). */
export function changedAnywayText(n: number, already = false): string {
	if (already) return n === 1 ? t('deploy.variant.partialOne') : t('deploy.variant.partial', { n });
	return n === 1 ? t('deploy.plans.failedWrittenOne') : t('deploy.plans.failedWritten', { n });
}

export interface DeployPlanResult {
	ok: boolean;
	code?: string;
	plan?: DeployPlan;
}

export const isOpenPlan = (p: DeployPlan): boolean => p.state === 'planned' || p.state === 'requested';

/** Asked for, or a way back the person plans and decides right here. */
export const isDecidable = (p: DeployPlan): boolean => p.state === 'requested' || (p.state === 'planned' && p.kind === 'rollback');

/** A person may approve: decidable, and every lock (if any) can be overridden. */
export const canApprove = (p: DeployPlan): boolean => isDecidable(p) && (!p.blocked || p.overridable);

/** Test targets always; production only encrypted (ADR 0045). */
export const isWritable = (target: Pick<DeployTarget, 'stage' | 'protocol'>): boolean => target.stage === 'test' || (target.stage === 'prod' && target.protocol !== 'ftp');

/** The way back of this run is already waiting for a decision. */
/** True when this rollback takes changes away; a rollback of such a rollback puts them back (`kind` is „rollback“ for both). */
export const takesBack = (plans: DeployPlan[], plan: DeployPlan): boolean => {
	const source = plans.find((p) => p.id === plan.sourcePlanID);
	return plan.kind === 'rollback' && !(source && takesBack(plans, source));
};
export const hasOpenRollback = (plans: DeployPlan[], run: DeployPlan): boolean => plans.some((p) => p.kind === 'rollback' && p.sourcePlanID === run.id && isOpenPlan(p));

/** Requests first (they wait for a person), then everything else newest first as the server sends it. */
export function sortPlans(plans: DeployPlan[]): DeployPlan[] {
	return [...plans.filter((p) => p.state === 'requested'), ...plans.filter((p) => p.state !== 'requested')];
}

// ---- the repository state on GitHub (card A291CAB7) -------------------------------------------------------------------

/** What the compare asks for: a typed commit (or a branch that is not listed) wins over the chosen branch. */
export const compareChoice = (repository: string, branch: string, typed: string): { repository: string; ref: string } => ({ repository, ref: typed.trim() || branch });

/** Where the files of a plan come from, for the person who approves: read from GitHub by the server, or only claimed by the caller. */
export function planSource(plan: Pick<DeployPlan, 'kind' | 'ref' | 'source' | 'commitTitle'>): { text: string; warning: boolean } | null {
	const { source, ref } = plan;
	if (source) {
		const values = { repository: source.repository, ref: source.ref, commit: source.commit.slice(0, 7) };
		const byID = source.commit.startsWith(source.ref.toLowerCase());
		return { text: byID ? t('deploy.plans.source.commit', values) : t('deploy.plans.source.branch', values), warning: !source.onDefaultBranch };
	}
	if (!ref) return null;
	if (plan.kind === 'rollback') {
		const shortRef = /^[0-9a-f]{40}$/i.test(ref) ? ref.slice(0, 7) : ref;
		return {
			text: plan.commitTitle
				? t('deploy.plans.refWithTitle', { ref: shortRef, title: plan.commitTitle })
				: t('deploy.plans.ref', { ref: shortRef }),
			warning: false
		};
	}
	return { text: t('deploy.plans.source.caller', { ref }), warning: false };
}

// ---- file tree of a compare result ------------------------------------------------------------------------------------

export interface TreeFile {
	kind: 'file';
	name: string;
	/** Server path (relative to the base path); the stable key. */
	path: string;
	repoPath: string;
	status: SyncStatus;
	repoSize?: number;
	serverSize?: number;
	serverModified?: string;
	held?: string;
}
export interface TreeDir {
	kind: 'dir';
	name: string;
	path: string;
	children: TreeNode[];
	/** Status counts of all files below. */
	counts: Partial<Record<SyncStatus, number>>;
	/** Number of files below. */
	total: number;
}
export type TreeNode = TreeFile | TreeDir;

/** Builds the folder tree along the server paths; folders first, then files, each alphabetically. */
export function buildTree(files: CompareFile[], show: boolean | ((f: CompareFile) => boolean) = false): TreeDir {
	const root: TreeDir = { kind: 'dir', name: '', path: '', children: [], counts: {}, total: 0 };
	const seen = new Set<string>();
	for (const f of files) {
		if (typeof show === 'function' ? !show(f) : show && f.status === 'same') continue;
		const shown = f.serverPath || f.path;
		const segs = shown.split('/').filter(Boolean);
		// One row per server path (several repo files mapped onto the same path would collide).
		if (segs.length === 0 || seen.has(shown)) continue;
		seen.add(shown);
		let dir = root;
		dir.counts[f.status] = (dir.counts[f.status] ?? 0) + 1;
		dir.total += 1;
		for (const [i, seg] of segs.slice(0, -1).entries()) {
			const path = segs.slice(0, i + 1).join('/');
			let next = dir.children.find((c): c is TreeDir => c.kind === 'dir' && c.name === seg);
			if (!next) {
				next = { kind: 'dir', name: seg, path, children: [], counts: {}, total: 0 };
				dir.children.push(next);
			}
			next.counts[f.status] = (next.counts[f.status] ?? 0) + 1;
			next.total += 1;
			dir = next;
		}
		dir.children.push({ kind: 'file', name: segs[segs.length - 1], path: shown, repoPath: f.path, status: f.status, repoSize: f.repoSize, serverSize: f.serverSize, serverModified: f.serverModified, held: f.held });
	}
	sortTree(root);
	return root;
}

function sortTree(dir: TreeDir) {
	dir.children.sort((a, b) => (a.kind !== b.kind ? (a.kind === 'dir' ? -1 : 1) : a.name.localeCompare(b.name, 'de')));
	for (const c of dir.children) if (c.kind === 'dir') sortTree(c);
}

/** "Vergleichen nach": the server compares contents; by size, files of equal size on both sides count as equal. */
export type CompareMode = 'content' | 'size';

export function compareBy(result: DeployCompareResult, mode: CompareMode): DeployCompareResult {
	if (mode === 'content' || !result.files) return result;
	const files = result.files.map((f): CompareFile => {
		if (f.repoSize === undefined || f.serverSize === undefined) return f;
		return { ...f, status: f.repoSize === f.serverSize ? 'same' : 'changed' };
	});
	const summary = Object.fromEntries(SYNC_STATUSES.map((s) => [s, files.filter((f) => f.status === s).length]));
	return { ...result, files, summary };
}

export interface DiffLine {
	n: number;
	text: string;
}
export interface DiffRow {
	kind: 'same' | 'changed' | 'removed' | 'added';
	left?: DiffLine;
	right?: DiffLine;
	/** Number of the block of differences this row belongs to; -1 for equal rows. */
	block: number;
}

const MAX_DIFF_CELLS = 4_000_000;

function diffLines(text: string | undefined): string[] | undefined {
	if (text === undefined) return undefined;
	const out = text.split(/\r\n|\n/);
	if (out.length > 0 && out[out.length - 1] === '') out.pop();
	return out;
}

/**
 * Line diff of the repo state (left) and the server file (right), line endings ignored (they are shown separately). Common start
 * and end are cut off, the rest is compared with the longest common subsequence; null when that would take too long.
 */
export function sideBySide(left: string | undefined, right: string | undefined): { rows: DiffRow[]; blocks: number } | null {
	const a = diffLines(left) ?? [];
	const b = diffLines(right) ?? [];
	let start = 0;
	while (start < a.length && start < b.length && a[start] === b[start]) start++;
	let end = 0;
	while (end < a.length - start && end < b.length - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end++;
	const ma = a.slice(start, a.length - end);
	const mb = b.slice(start, b.length - end);
	if ((ma.length + 1) * (mb.length + 1) > MAX_DIFF_CELLS) return null;

	// Longest common subsequence of the middle parts.
	const w = mb.length + 1;
	const table = new Uint16Array((ma.length + 1) * w);
	for (let i = ma.length - 1; i >= 0; i--)
		for (let j = mb.length - 1; j >= 0; j--) table[i * w + j] = ma[i] === mb[j] ? table[(i + 1) * w + j + 1] + 1 : Math.max(table[(i + 1) * w + j], table[i * w + j + 1]);
	const ops: ('=' | '-' | '+')[] = [];
	let i = 0;
	let j = 0;
	while (i < ma.length || j < mb.length) {
		if (i < ma.length && j < mb.length && ma[i] === mb[j]) { ops.push('='); i++; j++; }
		else if (j >= mb.length || (i < ma.length && table[(i + 1) * w + j] >= table[i * w + j + 1])) { ops.push('-'); i++; }
		else { ops.push('+'); j++; }
	}

	const rows: DiffRow[] = [];
	let blocks = 0;
	let ln = 1;
	let rn = 1;
	const same = (text: string) => rows.push({ kind: 'same', left: { n: ln++, text }, right: { n: rn++, text }, block: -1 });
	for (let k = 0; k < start; k++) same(a[k]);
	let p = 0;
	let ai = 0;
	let bi = 0;
	while (p < ops.length) {
		if (ops[p] === '=') { same(ma[ai]); ai++; bi++; p++; continue; }
		// A run of removed and added lines: paired as changed, the rest removed or added.
		const dels: string[] = [];
		const adds: string[] = [];
		while (p < ops.length && ops[p] !== '=') { if (ops[p] === '-') dels.push(ma[ai++]); else adds.push(mb[bi++]); p++; }
		const block = blocks++;
		for (let k = 0; k < Math.max(dels.length, adds.length); k++) {
			const l = k < dels.length ? { n: ln++, text: dels[k] } : undefined;
			const r = k < adds.length ? { n: rn++, text: adds[k] } : undefined;
			rows.push({ kind: l && r ? 'changed' : l ? 'removed' : 'added', left: l, right: r, block });
		}
	}
	for (let k = a.length - end; k < a.length; k++) same(a[k]);
	return { rows, blocks };
}

export interface DeployPartialUpload {
	path: string;
	repoSHA: string;
	serverSHA: string;
	repoStart: number;
	repoCount: number;
	serverStart: number;
	serverCount: number;
}

export function partialDiffSelection(diff: { rows: DiffRow[] }, block: number, snapshot: DeployDiffResult): DeployPartialUpload | null {
	if (!snapshot.serverPath || !snapshot.repoSHA || !snapshot.serverSHA) return null;
	const first = diff.rows.findIndex((row) => row.block === block);
	if (first < 0) return null;
	const preceding = diff.rows.slice(0, first);
	const section = diff.rows.filter((row) => row.block === block);
	return {
		path: snapshot.serverPath, repoSHA: snapshot.repoSHA, serverSHA: snapshot.serverSHA,
		repoStart: preceding.filter((row) => row.left).length, repoCount: section.filter((row) => row.left).length,
		serverStart: preceding.filter((row) => row.right).length, serverCount: section.filter((row) => row.right).length
	};
}

export interface DeployDiffResult {
	ok: boolean;
	code?: string;
	path?: string;
	serverPath?: string;
	repoText?: string;
	serverText?: string;
	repoEol?: string;
	serverEol?: string;
	repoSHA?: string;
	serverSHA?: string;
	binary?: boolean;
	source?: DeploySource;
}

/** Answer of the pull request for fetched files (`POST .../pull-request`). */
export interface DeployPullRequestResult {
	ok: boolean;
	code?: string;
	branch?: string;
	pullRequest?: { number: number; url: string };
	files?: { path: string; serverPath: string; status: string }[];
	remainingTotal?: number;
}

/** The state a file is listed under: a locked file is locked, a conflict already in a pull request counts as changed. */
export function shownState(file: { status: string; uploadState?: string; held?: unknown }, inPullRequest: boolean): string {
	if (file.held) return 'held';
	const state = file.uploadState ?? file.status;
	return state === 'conflict' && inPullRequest ? 'changed' : state;
}

/** Scale to the available dots, representing every non-empty action at least once. */
export function apportionActionDots(counts: number[], capacity: number): number[] {
	const total = counts.reduce((sum, count) => sum + count, 0);
	const budget = Math.max(capacity, counts.length);
	if (total <= budget) return counts;
	const weights = counts.map((count) => (count - 1) * (budget - counts.length) / (total - counts.length));
	const dots = weights.map((weight) => 1 + Math.floor(weight));
	const spare = budget - dots.reduce((sum, count) => sum + count, 0);
	const byRemainder = weights.map((weight, i) => ({ i, remainder: weight % 1 }))
		.sort((a, b) => b.remainder - a.remainder);
	for (const { i } of byRemainder.slice(0, spare)) dots[i]++;
	return dots;
}

export type FileAction = 'upload' | 'overwrite' | 'fetch' | 'delete' | 'skip';

/** One place of the action slider of a file; `tone` colours the sign only while it is chosen or hovered. */
export interface ActionSlot {
	value: FileAction;
	glyph: 'left' | 'right' | 'dash' | 'bang' | 'trash';
	tone?: 'get' | 'put' | 'delete' | 'conflict';
	label: MessageKey;
}

/**
 * The three places of the slider: fetch on the left, skip in the middle, writing to the server on the right.
 * An empty place means this file has no such action.
 */
export function actionSlots(file: { state: string; serverOnly: boolean; inPullRequest: boolean; write: boolean; fetch: boolean }):
	[ActionSlot | null, ActionSlot, ActionSlot | null] {
	const openConflict = file.state === 'conflict' && !file.inPullRequest;
	// Green where the server is the only side that has the file: fetching it adds, nothing differs.
	const fetch: ActionSlot | null = file.fetch ? {
		value: 'fetch', glyph: 'left', tone: file.serverOnly ? 'put' : 'get',
		label: file.inPullRequest ? 'deploy.variant.tip.fetchAgain' : 'deploy.variant.tip.fetch'
	} : null;
	const skip: ActionSlot = openConflict
		? { value: 'skip', glyph: 'bang', tone: 'conflict', label: 'deploy.variant.tip.conflict' }
		: { value: 'skip', glyph: 'dash', label: 'deploy.variant.tip.skip' };
	let write: ActionSlot | null = null;
	if (file.write) {
		if (file.state === 'conflict') write = { value: 'overwrite', glyph: 'right', tone: 'delete', label: 'deploy.variant.tip.overwrite' };
		else if (['new', 'changed', 'older'].includes(file.state)) write = { value: 'upload', glyph: 'right', tone: 'put', label: 'deploy.variant.tip.upload' };
		else if (file.serverOnly) write = { value: 'delete', glyph: 'trash', tone: 'delete', label: 'deploy.variant.tip.delete' };
	}
	return [fetch, skip, write];
}

// ---- folder rows of the comparison (card 95F4A4B2) ---------------------------------------------------------------------

export interface TreeRow { node: TreeNode; depth: number }

/** The rows of a tree from top to bottom; a closed folder hides what it holds. */
export function treeRows(dir: TreeDir, isOpen: (dir: TreeDir) => boolean, depth = 0): TreeRow[] {
	return dir.children.flatMap((node) => [{ node, depth }, ...(node.kind === 'dir' && isOpen(node) ? treeRows(node, isOpen, depth + 1) : [])]);
}

export const foldersAbove = (path: string): string[] => path.split('/').slice(0, -1).map((_, index, parts) => parts.slice(0, index + 1).join('/'));

/** Folders that exist locally: some file below them is in the repository, whatever the view currently shows. */
export function localFolders(files: CompareFile[]): Set<string> {
	const local = new Set<string>();
	for (const file of files) {
		if (file.status === 'serverOnly' || (file.held && file.repoSize == null)) continue;
		for (const folder of foldersAbove(file.serverPath || file.path)) local.add(folder);
	}
	return local;
}

/** One visible file below a folder: its state, what is chosen for it and what its own slider offers. */
export interface FolderLeaf {
	key: string;
	state: string;
	held: boolean;
	action: FileAction;
	slots: [ActionSlot | null, ActionSlot, ActionSlot | null];
}

/**
 * Only the folders that ask for a decision start open: a top folder that is gone locally or holds a conflict, up to 20 files.
 * Nested folders start closed. A lone folder, at the top or inside another, opens so no chain of single keys leads to the files.
 */
export function startsOpen(dir: TreeDir, root: TreeDir, local: Set<string>, conflicts: Set<string>): boolean {
	const top = !dir.path.includes('/');
	const lone = (node: TreeDir) => node.children.length === 1 && node.children[0].kind === 'dir';
	if (lone(dir) || (top && root.children.length === 1)) return true;
	return top && dir.total <= 20 && (!local.has(dir.path) || conflicts.has(dir.path));
}

/** The places of a folder slider; the trash only for a folder that does not exist locally. */
export function folderSlots(leaves: FolderLeaf[], onlyServer: boolean): [ActionSlot | null, ActionSlot, ActionSlot | null] {
	// Only files a folder can decide: a key that would change nothing is not offered.
	const open = leaves.filter((leaf) => !leaf.held && leaf.state !== 'conflict');
	const offered = (value: FileAction) => open.flatMap((leaf) => leaf.slots).find((slot) => slot?.value === value) ?? null;
	// Coloured like the files below: green only if every fetch adds a file that the server alone has.
	const fetch = offered('fetch');
	const adds = open.every((leaf) => leaf.slots[0]?.tone !== 'get');
	return [
		fetch ? { value: 'fetch', glyph: 'left', tone: adds ? 'put' : 'get', label: 'deploy.variant.tip.fetch' } : null,
		{ value: 'skip', glyph: 'dash', label: 'deploy.variant.tip.skip' },
		offered(onlyServer ? 'delete' : 'upload')
	];
}

/** What a folder slider does to one file; `undefined` leaves it as it is. Conflicts and protected files are never decided. */
export function folderPick(leaf: FolderLeaf, action: FileAction): FileAction | undefined {
	if (leaf.held || leaf.state === 'conflict') return undefined;
	return leaf.slots.some((slot) => slot?.value === action) ? action : undefined;
}

/** The pressed key of a folder; a mixed folder presses none and lights the signs that are chosen somewhere below. */
export function folderValue(leaves: FolderLeaf[], slots: [ActionSlot | null, ActionSlot, ActionSlot | null]): { value: FileAction | undefined; lit: FileAction[] } {
	const marks = new Set<FileAction | 'conflict'>(leaves.filter((leaf) => !leaf.held).map((leaf) =>
		leaf.action === 'overwrite' ? 'upload' : leaf.state === 'conflict' && leaf.action === 'skip' ? 'conflict' : leaf.action));
	const chosen = slots.flatMap((slot) => (slot && marks.has(slot.value) ? [slot.value] : []));
	if (marks.size === 1 && chosen.length === 1) return { value: chosen[0], lit: [] };
	return marks.size === 0 ? { value: 'skip', lit: [] } : { value: undefined, lit: chosen };
}

export interface DeletionGroup { label: string; count: number; bytes: number; held: number }

/** The delete question by folder: the highest folder that is gone locally, otherwise the folder of the file. */
export function deletionGroups(files: CompareFile[], deleted: string[]): DeletionGroup[] {
	const local = localFolders(files);
	const byKey = new Map(files.map((file) => [file.serverPath || file.path, file]));
	const groups = new Map<string, DeletionGroup>();
	for (const path of deleted) {
		const folders = foldersAbove(path);
		const folder = folders.find((candidate) => !local.has(candidate)) ?? folders.at(-1);
		const label = folder ? `${folder}/` : path;
		const group = groups.get(label) ?? {
			label, count: 0, bytes: 0,
			held: folder ? files.filter((file) => file.held && (file.serverPath || file.path).startsWith(label)).length : 0
		};
		group.count += 1;
		group.bytes += byKey.get(path)?.serverSize ?? 0;
		groups.set(label, group);
	}
	return [...groups.values()];
}

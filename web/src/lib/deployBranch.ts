import type { ProjectConnection } from './api.js';
import type { CompareFile, DeployPartialUpload, DeployPullRequestResult, DeployTarget } from './deploy.js';

/**
 * "In Branch holen" (card D784060E): files that are only on the server or differ go into a branch of the repository
 * (`POST /v1/deploy-targets/{id}/pull-request`, ADR 0042), optionally followed by a review card for an agent. The server
 * keeps secrets out of the branch; this module never puts host, user or path of the server into the card.
 */

/** Only files "nur auf dem Server" and "verschieden" can be fetched; held files (secrets, blocked paths) never. */
export const branchPullable = (f: CompareFile): boolean => !f.held && (f.status === 'serverOnly' || f.status === 'changed' || f.status === 'unverified');

/** Repo paths (the server path when the repo has none) of the picked files, in list order. `picked` is keyed by server path. */
export function branchSelection(files: CompareFile[], picked: Record<string, boolean>): string[] {
	return files.filter((f) => branchPullable(f) && picked[f.serverPath || f.path]).map((f) => f.path || f.serverPath);
}

const MAX_LISTED = 20;

/**
 * The agent connection of the project that gets the review card (DoD 2): among the project's connections that may work on
 * cards (`tasks:write`), the one used most recently. None: the card stays open for any agent.
 */
export function pickAgentConnection(connections: ProjectConnection[]): ProjectConnection | null {
	const able = connections.filter((c) => c.scopes.includes('tasks:write'));
	able.sort((a, b) => (b.lastUsedAt ?? '').localeCompare(a.lastUsedAt ?? ''));
	return able[0] ?? null;
}

export function reviewCardDraft(a: {
	target: Pick<DeployTarget, 'name' | 'stage'>;
	branch?: string;
	pr: { number: number; url: string };
	paths: string[];
	/** Server paths of which only single sections were taken. */
	partial?: string[];
	repository: string;
	connection?: string;
}): { title: string; description: string } {
	const listed = a.paths.slice(0, MAX_LISTED).map((p) => `- ${p}${a.partial?.includes(p) ? ' (nur einzelne Abschnitte)' : ''}`);
	if (a.paths.length > MAX_LISTED) listed.push(`- … und ${a.paths.length - MAX_LISTED} weitere`);
	const stage = a.target.stage === 'prod' ? 'Produktion' : 'Test';
	return {
		title: `Server-Änderungen prüfen: ${a.target.name}`,
		description: [
			`Auf dem Server „${a.target.name}“ (${stage}) wurden Dateien geändert. Sie liegen jetzt in einem Branch.`,
			...(a.connection ? [`Zum Prüfen an die Verbindung „${a.connection}“.`] : []),
			'',
			`- Pull Request #${a.pr.number}: ${a.pr.url}`,
			`- Repository: ${a.repository}`,
			...(a.branch ? [`- Branch: ${a.branch}`] : []),
			'',
			'Dateien:',
			...listed,
			'',
			'Prüfen:',
			'- Code ansehen: Was wurde geändert, ist es gewollt?',
			'- Tests laufen lassen.',
			'- Konflikte mit main melden.',
			'',
			'Merge entscheidet die Person, nicht der Agent.'
		].join('\n')
	};
}

/** The two calls it needs, so it can be tested without a network. */
export interface BranchApi {
	deployPullRequest(targetID: string, body: { repository?: string; paths: string[]; blocks?: DeployPartialUpload[]; baseCommit?: string }): Promise<DeployPullRequestResult>;
	createTask(projectID: string, title: string, extra?: { description?: string }): Promise<{ id: string }>;
	listProjectConnections(projectID: string): Promise<ProjectConnection[]>;
	setTaskConnection(taskID: string, connectionID: string | null): Promise<unknown>;
}

export interface BranchOutcome {
	ok: boolean;
	code?: string;
	pr?: DeployPullRequestResult;
	card?: { id: string };
	/** The pull request exists, only the card could not be created. */
	cardFailed?: boolean;
	/** The agent connection the card was handed to. */
	connection?: { grantID: string; name: string };
	/** The project has no connection that may work on cards: the card stays open for any agent. */
	noConnection?: boolean;
	/** Card and pull request exist, only handing the card to the connection failed. */
	connectionFailed?: boolean;
	/** The connection the card should have gone to, for a second try (abnahme R2, Befund 4). */
	retryConnection?: { grantID: string; name: string };
	/** The target switched review cards off: the pull request comes without one. */
	noCard?: boolean;
}

export async function fetchToBranch(
	api: BranchApi,
	a: { target: Pick<DeployTarget, 'id' | 'projectID' | 'name' | 'stage'>; repository: string; paths: string[]; blocks?: DeployPartialUpload[]; baseCommit?: string; reviewCard: boolean }
): Promise<BranchOutcome> {
	if (a.paths.length === 0) return { ok: false, code: 'deploy_pull_nothing' };
	const pr = await api.deployPullRequest(a.target.id, {
		repository: a.repository, paths: a.paths,
		// Sections address the exact snapshots of the compared commit.
		...(a.blocks?.length ? { blocks: a.blocks, baseCommit: a.baseCommit } : {})
	});
	if (!pr.ok || !pr.pullRequest) return { ok: false, code: pr.code ?? 'deploy_failed', pr };
	if (!a.reviewCard) return { ok: true, pr, noCard: true };
	let agent: ProjectConnection | null = null;
	try {
		agent = pickAgentConnection(await api.listProjectConnections(a.target.projectID));
	} catch {
		agent = null;
	}
	let card: { id: string };
	try {
		const draft = reviewCardDraft({ target: a.target, branch: pr.branch, pr: pr.pullRequest, paths: a.paths, repository: a.repository, connection: agent?.name,
			partial: (pr.files ?? []).filter((f) => a.blocks?.some((b) => b.path === f.serverPath)).map((f) => f.path) });
		card = { id: (await api.createTask(a.target.projectID, draft.title, { description: draft.description })).id };
	} catch {
		return { ok: true, pr, cardFailed: true };
	}
	if (!agent) return { ok: true, pr, card, noConnection: true };
	try {
		await api.setTaskConnection(card.id, agent.grantID);
		return { ok: true, pr, card, connection: { grantID: agent.grantID, name: agent.name } };
	} catch {
		return { ok: true, pr, card, connectionFailed: true, retryConnection: { grantID: agent.grantID, name: agent.name } };
	}
}

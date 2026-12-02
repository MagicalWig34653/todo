import type { CompareFile, DeployPullRequestResult, DeployTarget } from './deploy.js';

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

export function reviewCardDraft(a: {
	target: Pick<DeployTarget, 'name' | 'stage'>;
	branch?: string;
	pr: { number: number; url: string };
	paths: string[];
	repository: string;
}): { title: string; description: string } {
	const listed = a.paths.slice(0, MAX_LISTED).map((p) => `- ${p}`);
	if (a.paths.length > MAX_LISTED) listed.push(`- … und ${a.paths.length - MAX_LISTED} weitere`);
	const stage = a.target.stage === 'prod' ? 'Produktion' : 'Test';
	return {
		title: `Server-Änderungen prüfen: ${a.target.name}`,
		description: [
			`Auf dem Server „${a.target.name}“ (${stage}) wurden Dateien geändert. Sie liegen jetzt in einem Branch.`,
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
	deployPullRequest(targetID: string, body: { repository?: string; paths: string[] }): Promise<DeployPullRequestResult>;
	createTask(projectID: string, title: string, extra?: { description?: string }): Promise<{ id: string }>;
}

export interface BranchOutcome {
	ok: boolean;
	code?: string;
	pr?: DeployPullRequestResult;
	card?: { id: string };
	/** The pull request exists, only the card could not be created. */
	cardFailed?: boolean;
}

export async function fetchToBranch(
	api: BranchApi,
	a: { target: Pick<DeployTarget, 'id' | 'projectID' | 'name' | 'stage'>; repository: string; paths: string[]; reviewCard: boolean }
): Promise<BranchOutcome> {
	if (a.paths.length === 0) return { ok: false, code: 'deploy_pull_nothing' };
	const pr = await api.deployPullRequest(a.target.id, { repository: a.repository, paths: a.paths });
	if (!pr.ok || !pr.pullRequest) return { ok: false, code: pr.code ?? 'deploy_failed', pr };
	if (!a.reviewCard) return { ok: true, pr };
	try {
		const draft = reviewCardDraft({ target: a.target, branch: pr.branch, pr: pr.pullRequest, paths: a.paths, repository: a.repository });
		const card = await api.createTask(a.target.projectID, draft.title, { description: draft.description });
		return { ok: true, pr, card: { id: card.id } };
	} catch {
		return { ok: true, pr, cardFailed: true };
	}
}

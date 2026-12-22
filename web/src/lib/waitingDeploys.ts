import { ApiError, type CommandSummary, type WaitingDeploy } from './api.js';
import { changedAnywayText, deployErrorText, doneText, transferFailureText, type DeployPlan } from './deploy.js';
import { t } from './i18n/index.js';
import { buildPath } from './routing.js';

export type { WaitingDeploy };

type Source = Pick<CommandSummary, 'waitingDeploys'> | null | undefined;

/** Card 6F74579B: the plans that still wait (the server already applies the deploy right), optionally of some projects only. */
export function waitingOf(s: Source, now = Date.now(), projects?: ReadonlySet<string>): WaitingDeploy[] {
	return (s?.waitingDeploys ?? []).filter((d) => Date.parse(d.expiresAt) > now && (!projects || projects.has(d.projectID)));
}

/** Waiting entries plus those this view is working on or has decided (they leave the list, their outcome stays), oldest first. */
export function shownDeploys(waiting: WaitingDeploy[], held: Record<string, WaitingDeploy>): WaitingDeploy[] {
	const byID = new Map([...Object.values(held), ...waiting].map((d) => [d.planID, d]));
	const at = (d: WaitingDeploy) => d.requestedAt ?? '';
	return [...byID.values()].sort((a, b) => at(a).localeCompare(at(b)) || a.planID.localeCompare(b.planID));
}

/** Tag or branch (a full commit hash shortened) and the commit title; `null` when the plan names neither. */
export function standOf(d: Pick<WaitingDeploy, 'ref' | 'commitTitle' | 'refClaimed'>, short = false): string | null {
	const ref = d.ref && /^[0-9a-f]{40}$/.test(d.ref) ? d.ref.slice(0, 8) : d.ref;
	const stand = [ref, d.commitTitle].filter(Boolean).join(' · ') || null;
	return stand && d.refClaimed ? t(short ? 'deploy.waiting.claimedShort' : 'deploy.waiting.claimed', { stand }) : stand;
}

/** `locked` = only the full plan can decide (never an override from here); `twice` = Prod asks a second time. */
export const approvalState = (d: Pick<WaitingDeploy, 'blocked' | 'stage'>): 'locked' | 'once' | 'twice' => (d.blocked ? 'locked' : d.stage === 'prod' ? 'twice' : 'once');

/** The project and everything below it (the "Überblick" tab of a project includes its sub-projects). */
export function descendantsOf(projects: { id: string; parentID?: string | null }[], root: string): Set<string> {
	const out = new Set([root]);
	for (let size = 0; size !== out.size; ) {
		size = out.size;
		for (const p of projects) if (p.parentID && out.has(p.parentID)) out.add(p.id);
	}
	return out;
}

export const planHref = (d: Pick<WaitingDeploy, 'projectID' | 'targetID' | 'planID'>): string =>
	buildPath({ view: 'project', projectID: d.projectID, sub: 'deploy', deployPlan: { target: d.targetID, plan: d.planID } });

/** The comparison of that target, where a new plan from GitHub starts. */
export const targetHref = (d: Pick<WaitingDeploy, 'projectID' | 'targetID'>): string =>
	buildPath({ view: 'project', projectID: d.projectID, sub: 'deploy', deployPlan: { target: d.targetID } });

/** A GitHub state or a rollback is planned again in the Deploy tab; uploaded files can only be sent again by who asked for it. */
export const fromDeployTab = (d: Pick<WaitingDeploy, 'ref' | 'refClaimed' | 'kind'>): boolean => d.kind === 'rollback' || (!!d.ref && !d.refClaimed);

export const countsOf = (d: Pick<WaitingDeploy, 'upload' | 'delete'>): string =>
	[
		d.upload === 1 ? t('deploy.waiting.uploadOne') : t('deploy.waiting.upload', { n: d.upload }),
		d.delete === 0 ? '' : d.delete === 1 ? t('deploy.waiting.deleteOne') : t('deploy.waiting.delete', { n: d.delete })
	].filter(Boolean).join(' · ');

/** `replan`: this plan is over, the entry says how a new one is made. */
export type ApprovalResult = { name: 'done' | 'running' | 'failed'; text: string; replan?: true };

/**
 * What to show after an approval: `plan` is the answer, or the plan read again after `error` (`null` = unreadable).
 * A lost answer (network, gateway) never claims "not deployed" while the plan does not prove it.
 */
export function approvalResult(plan: DeployPlan | null, error?: unknown): ApprovalResult {
	if (plan?.state === 'succeeded') return { name: 'done', text: doneText(plan) };
	if (plan?.state === 'running') return { name: 'running', text: t('deploy.waiting.stillRunning') };
	if (plan?.state === 'failed') {
		const head = plan.written.length === 0 ? t('deploy.waiting.notDeployed') : t('deploy.waiting.runFailed');
		const changed = plan.written.length > 0 && plan.failedStep !== 'health' ? ` ${changedAnywayText(plan.written.length)}` : '';
		// Without the internal step ("Beim Lesen: …"): what matters here is whether something reached the server and what to do.
		const why = plan.code === 'deploy_plan_stale' ? t('deploy.waiting.stale')
			: transferFailureText({ ...plan, failedStep: undefined, failedFolder: plan.failedStep === 'delete' ? undefined : plan.failedFolder });
		return { name: 'failed', text: `${head} ${why}${changed}`, replan: true };
	}
	const lost = error !== undefined && !(error instanceof ApiError && error.status < 500);
	if (lost && (!plan || plan.state === 'requested')) return { name: 'failed', text: t('deploy.waiting.unknown') };
	const stale = error instanceof ApiError && error.reason === 'deploy_plan_stale';
	const why = stale ? t('deploy.waiting.stale') : deployErrorText(error);
	return { name: 'failed', text: `${t('deploy.waiting.notDeployed')} ${why}`, ...(stale ? { replan: true as const } : {}) };
}

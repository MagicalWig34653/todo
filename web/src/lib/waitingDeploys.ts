import type { CommandSummary, WaitingDeploy } from './api.js';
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
export function standOf(d: Pick<WaitingDeploy, 'ref' | 'commitTitle' | 'refClaimed'>): string | null {
	const ref = d.ref && /^[0-9a-f]{40}$/.test(d.ref) ? d.ref.slice(0, 8) : d.ref;
	const stand = [ref, d.commitTitle].filter(Boolean).join(' · ') || null;
	return stand && d.refClaimed ? t('deploy.waiting.claimed', { stand }) : stand;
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

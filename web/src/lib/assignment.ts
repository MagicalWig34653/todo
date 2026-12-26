/** Pure rules of responsibility (ADR 0043, contracts/assignments.yaml). The server decides; this only mirrors it. */
import { hasRole, roleOf } from './access.js';
import { ApiError, type Assignee, type ForMe, type Project, type Role, type Task } from './api.js';

export type AssignmentKind = Assignee['assignableTo'][number];

/**
 * Name of a responsible person: what the server sent, else the list of assignable people (only readable with edit), else
 * the own name. `null` = nobody, or a person this account cannot name (the caller picks the neutral label).
 */
export function responsibleName(
	id: string | null | undefined,
	serverName: string | null | undefined,
	people: readonly Pick<Assignee, 'userID' | 'displayName'>[] = [],
	me?: { id: string; displayName: string } | null
): string | null {
	if (!id) return null;
	return serverName?.trim() || people.find((p) => p.userID === id)?.displayName || (me?.id === id ? me.displayName : null);
}

export function candidatesFor<T extends { assignableTo: readonly AssignmentKind[] }>(people: readonly T[], kind: AssignmentKind): T[] {
	return people.filter((p) => p.assignableTo.includes(kind));
}

/** A named review (`reviewerID`) is decided by that person or the project management only (`not_the_reviewer`). */
export function mayDecideReview(reviewerID: string | null | undefined, meID: string | undefined, role: Role): boolean {
	return !reviewerID || reviewerID === meID || role === 'manage';
}

/** The role a refused control needs, or null. A project the workspace does not know stays open: the server decides. */
export function missingRole(project: Pick<Project, 'role' | 'isOwner'> | undefined, needed: Role): Role | null {
	return project && !hasRole(roleOf(project), needed) ? needed : null;
}

/** Questions are handed over with edit, those of agent runs too (ADR 0055). */
export function mayHandOverQuestion(role: Role): boolean {
	return hasRole(role, 'edit');
}

export function mayHandOverReview(r: { reviewerID?: string | null; meID?: string; role: Role }): boolean {
	return hasRole(r.role, 'edit') && mayDecideReview(r.reviewerID, r.meID, r.role);
}

/** Filter "Meine". `keep`: cards added while looking at the filtered view, so they do not vanish at once. */
export function mineOnly<T extends Pick<Task, 'id' | 'assigneeID'>>(tasks: readonly T[], meID: string | undefined, keep?: ReadonlySet<string>): T[] {
	return tasks.filter((t) => (!!meID && t.assigneeID === meID) || !!keep?.has(t.id));
}

const isMissing = (e: unknown) => e instanceof ApiError && e.status === 404;

/**
 * `GET /v1/for-me` beside the feed, so that its failure does not take the feed with it. `own`: the answer, `null` for a
 * server without the route, `undefined` when it failed this time (`failure`; whatever is shown stays).
 */
export async function settleForMe(request: Promise<ForMe>): Promise<{ own: ForMe | null | undefined; failure?: unknown }> {
	try {
		return { own: await request };
	} catch (failure) {
		return isMissing(failure) ? { own: null } : { own: undefined, failure };
	}
}

/** Largest page `GET /v1/questions` and `GET /v1/reviews` accept (newest first). */
export const MAX_LIST_LIMIT = 200;

/**
 * Is this a server without responsibility? A 404 of the people list alone also means "project missing or invisible", so
 * only a missing `/for-me` as well proves it.
 */
export async function lacksResponsibility(listError: unknown, probeForMe: () => Promise<unknown>): Promise<boolean> {
	if (!isMissing(listError)) return false;
	try {
		await probeForMe();
		return false;
	} catch (e) {
		return isMissing(e);
	}
}

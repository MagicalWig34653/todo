import type { Criteria, TaskStatus } from './api.js';

/**
 * Filter of the project tab "Überblick" (behaviour: docs/UEBERBLICK-FILTER.md of the Apple repo, cards 5483B935 / CAD98EE8).
 * It narrows the cards that are already loaded; changing it never loads anything. All dimensions combine with AND.
 */
export type Who = { kind: 'me' } | { kind: 'nobody' } | { kind: 'person'; id: string } | { kind: 'agent'; name: string };
export type DueKind = 'overdue' | 'today' | 'week' | 'none';

export interface OverviewFilter {
	who?: Who;
	status?: TaskStatus;
	labelID?: string;
	milestoneID?: string;
	due?: DueKind;
	text: string;
}

export const EMPTY_FILTER: OverviewFilter = { text: '' };
export const DUE_KINDS: DueKind[] = ['overdue', 'today', 'week', 'none'];
export const STATUS_KINDS: TaskStatus[] = ['open', 'in_progress', 'in_review', 'done'];

const TEXT_MAX = 500;
const ID = /^[A-Za-z0-9-]{8,64}$/;

/** What the filter needs to know about one card. */
export interface Facts {
	taskID: string;
	assigneeID?: string | null;
	/** Label of the agent that claimed the card. */
	agent?: string | null;
	status: TaskStatus;
	labelIDs: ReadonlySet<string>;
	due?: string | null;
	/** Title, description and project name, searched one by one (like the server's saved filters). */
	text: string[];
}

export interface Context {
	me?: string | null;
	/** Cards of the chosen milestone. */
	milestoneTasks: ReadonlySet<string>;
	now?: Date;
}

const needle = (f: OverviewFilter) => f.text.trim();
export const isActive = (f: OverviewFilter): boolean => !!(f.who || f.status || f.labelID || f.milestoneID || f.due || needle(f));

/** Lower case without accents, so "uberblick" finds "Überblick". */
export function fold(s: string): string {
	return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

export function matches(f: OverviewFilter, c: Facts, ctx: Context): boolean {
	const w = f.who;
	if (w?.kind === 'me' && (!ctx.me || c.assigneeID !== ctx.me)) return false;
	if (w?.kind === 'nobody' && (c.assigneeID || c.agent)) return false;
	if (w?.kind === 'person' && c.assigneeID !== w.id) return false;
	if (w?.kind === 'agent' && c.agent !== w.name) return false;
	if (f.status && c.status !== f.status) return false;
	if (f.labelID && !c.labelIDs.has(f.labelID)) return false;
	if (f.milestoneID && !ctx.milestoneTasks.has(c.taskID)) return false;
	if (f.due) {
		const now = ctx.now ?? new Date();
		const due = c.due ? new Date(c.due) : null;
		if (f.due === 'none') {
			if (due) return false;
		} else {
			if (!due || Number.isNaN(due.getTime())) return false;
			const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
			const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
			const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 7);
			if (f.due === 'overdue' && !(due < now)) return false;
			if (f.due === 'today' && !(due >= start && due < next)) return false;
			if (f.due === 'week' && !(due >= start && due < end)) return false;
		}
	}
	const q = fold(needle(f));
	if (q && !c.text.some((t) => fold(t).includes(q))) return false;
	return true;
}

export type DetailKind = 'who' | 'label' | 'text';
/** Responsibility of people, labels and the text search need data that does not come with the card (`GET /tasks`). */
export const detailKinds = (f: OverviewFilter): DetailKind[] => [...(f.who && f.who.kind !== 'agent' ? (['who'] as const) : []), ...(f.labelID ? (['label'] as const) : []), ...(needle(f) ? (['text'] as const) : [])];
export const needsDetails = (f: OverviewFilter): boolean => detailKinds(f).length > 0;
export const needsMilestones = (f: OverviewFilter): boolean => !!f.milestoneID;

// MARK: link (query parameters of /project/<id>/overview)

export const QUERY_KEYS = ['who', 'status', 'label', 'milestone', 'due', 'q'] as const;

export function filterToQuery(f: OverviewFilter): URLSearchParams {
	const p = new URLSearchParams();
	const w = f.who;
	if (w) p.set('who', w.kind === 'me' ? 'me' : w.kind === 'nobody' ? 'none' : w.kind === 'person' ? `p:${w.id}` : `a:${w.name}`);
	if (f.status) p.set('status', f.status);
	if (f.labelID) p.set('label', f.labelID);
	if (f.milestoneID) p.set('milestone', f.milestoneID);
	if (f.due) p.set('due', f.due);
	if (needle(f)) p.set('q', needle(f));
	return p;
}

function whoFrom(raw: string | null): Who | undefined {
	if (raw === 'me') return { kind: 'me' };
	if (raw === 'none') return { kind: 'nobody' };
	if (raw?.startsWith('p:') && ID.test(raw.slice(2))) return { kind: 'person', id: raw.slice(2) };
	if (raw?.startsWith('a:') && raw.slice(2).trim()) return { kind: 'agent', name: raw.slice(2).slice(0, 200) };
	return undefined;
}

/** Reads a filter from a link; anything unknown or broken is ignored, never an error. */
export function filterFromQuery(p: URLSearchParams): OverviewFilter {
	const out: OverviewFilter = { text: (p.get('q') ?? '').trim().slice(0, TEXT_MAX) };
	const who = whoFrom(p.get('who'));
	if (who) out.who = who;
	const status = p.get('status');
	if (STATUS_KINDS.includes(status as TaskStatus)) out.status = status as TaskStatus;
	const label = p.get('label');
	if (label && ID.test(label)) out.labelID = label;
	const milestone = p.get('milestone');
	if (milestone && ID.test(milestone)) out.milestoneID = milestone;
	const due = p.get('due');
	if (DUE_KINDS.includes(due as DueKind)) out.due = due as DueKind;
	return out;
}

// MARK: saved filters of the account (`/v1/filters`)

/** The filter as criteria of the server; null when nothing is set. */
export function savableCriteria(f: OverviewFilter, projectID: string): Criteria | null {
	if (!isActive(f)) return null;
	const w = f.who;
	return {
		...(needle(f) ? { q: needle(f) } : {}),
		projectID,
		...(f.labelID ? { labelID: f.labelID } : {}),
		...(f.status ? { status: f.status } : {}),
		...(w ? { assignee: w.kind === 'me' ? 'me' : w.kind === 'nobody' ? 'none' : w.kind === 'person' ? w.id : w.name } : {}),
		...(f.milestoneID ? { milestoneID: f.milestoneID } : {}),
		...(f.due ? { due: f.due } : {})
	};
}

const ACCOUNT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Who the `assignee` of saved criteria means. */
export function whoFromAssignee(assignee: string): Who {
	if (assignee === 'me') return { kind: 'me' };
	if (assignee === 'none') return { kind: 'nobody' };
	return ACCOUNT_ID.test(assignee) ? { kind: 'person', id: assignee } : { kind: 'agent', name: assignee };
}

/** Applying a saved filter replaces the whole filter. */
export function filterFromCriteria(c: Criteria): OverviewFilter {
	return {
		text: c.q ?? '',
		...(c.status ? { status: c.status } : {}),
		...(c.labelID ? { labelID: c.labelID } : {}),
		...(c.assignee ? { who: whoFromAssignee(c.assignee) } : {}),
		...(c.milestoneID ? { milestoneID: c.milestoneID } : {}),
		...(c.due ? { due: c.due } : {})
	};
}

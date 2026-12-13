import { failureKey } from './forYou.js';
import { t, type MessageKey } from './i18n/index.js';

/** Card E0BAE513: pending deletion requests of one connection for one card and kind (`GET /v1/feed?bundled=true`). */
export interface DeletionBundle {
	key: string;
	tool: 'delete_attachment' | 'delete_comment' | 'delete_criterion' | string;
	projectID: string;
	projectName: string;
	taskID: string;
	taskTitle: string;
	/** Cards the entries belong to (card 5E80AD8D); more than one = a bundle across cards. */
	taskCount?: number;
	agentLabel?: string | null;
	reason?: string | null;
	count: number;
	createdAt?: string | null;
	expiresAt: string;
	items: { id: string; name: string; createdAt?: string | null; attachmentID?: string | null; mediaType?: string | null; taskID?: string; taskTitle?: string }[];
}
export type Decision = 'confirm' | 'reject';
export interface DecisionResult {
	id: string;
	state?: string | null;
	code: string;
}

export function bundleTitle(b: Pick<DeletionBundle, 'tool' | 'count' | 'taskTitle' | 'taskCount'>): string {
	const kind = ['delete_attachment', 'delete_comment', 'delete_criterion'].includes(b.tool) ? b.tool : 'other';
	if ((b.taskCount ?? 1) > 1) return t(`bundle.titleCards.${kind}` as MessageKey, { count: b.count, cards: b.taskCount! });
	const key = `bundle.title.${kind}${b.count === 1 ? '.one' : ''}` as MessageKey;
	return t(key, { count: b.count, task: b.taskTitle });
}
export function selectionLabels(selected: number, total: number): { confirm: string; reject: string } {
	return {
		confirm: t('bundle.confirm', { count: selected }),
		reject: selected === total ? t('confirm.reject') : t('bundle.rejectSome', { count: selected })
	};
}
export function openRestText(selected: number, total: number): string | null {
	const open = total - selected;
	return open === 0 ? null : open === 1 ? t('bundle.openOne') : t('bundle.openMany', { count: open });
}
/** A decided card speaks only about what was decided. */
export function decidedBundle(b: DeletionBundle, results: DecisionResult[]): DeletionBundle {
	const done = new Set(results.map((r) => r.id));
	const cards = new Set(b.items.filter((i) => done.has(i.id)).map((i) => i.taskID));
	return { ...b, count: results.length, taskCount: Math.min(b.taskCount ?? 1, Math.max(cards.size, 1)) };
}
export function leftOpenText(b: Pick<DeletionBundle, 'count'>, results: DecisionResult[]): string | null {
	const open = b.count - results.length;
	return open <= 0 ? null : open === 1 ? t('bundle.leftOne') : t('bundle.leftMany', { count: open });
}
/** What happened, as one line: done, refused and why. */
export function bundleOutcome(decision: Decision, results: DecisionResult[]): { tone: 'success' | 'neutral' | 'error'; text: string } {
	const wanted = decision === 'confirm' ? 'executed' : 'rejected';
	const done = results.filter((r) => r.state === wanted).length;
	const missed = results.filter((r) => r.state !== wanted);
	if (missed.length === 0)
		return decision === 'confirm' ? { tone: 'success', text: t('bundle.done.deleted', { count: done }) } : { tone: 'neutral', text: t('bundle.done.rejected', { count: done }) };
	if (missed.every((r) => r.code === 'already_decided')) return { tone: 'neutral', text: done ? t(`bundle.done.${decision === 'confirm' ? 'deleted' : 'rejected'}`, { count: done }) : t('bundle.done.already') };
	const code = missed.find((r) => r.code !== 'already_decided')!.code;
	const reason = code === 'request_expired' ? t('confirm.done.expired') : t(failureKey(code) as MessageKey);
	const key = decision === 'confirm' ? 'bundle.done.partDeleted' : 'bundle.done.partRejected';
	return { tone: 'error', text: t(key, { done, missed: missed.length, reason }) };
}

/** Card DCF70AB8: after a server error, what is still open (failed and unticked) stays one bundle; `null` without such an error. */
export function stillOpen(b: DeletionBundle, results: DecisionResult[]): DeletionBundle | null {
	if (!results.some((r) => r.code === 'server_error')) return null;
	const closed = new Set(results.filter((r) => r.code !== 'server_error').map((r) => r.id));
	const items = b.items.filter((i) => !closed.has(i.id));
	return { ...b, count: items.length, items };
}
/** The answer of a failed call says nothing about what ran: the requests themselves do (same order as `ids`). */
export function checkedResults(ids: string[], requests: { state: string; result?: { ok?: boolean; code: string } | null }[]): DecisionResult[] {
	return ids.map((id, at) => {
		const { state, result } = requests[at];
		return state === 'pending' ? { id, code: 'server_error' } : { id, state, code: result?.code ?? state };
	});
}
/** `selected` of `total` were sent; the button is named as it stands on the card. */
export function nothingDecidedText(decision: Decision, reason: string, selected: number, total: number): string {
	const key = `bundle.error.nothing.${decision}${total === 1 ? '.one' : ''}` as MessageKey;
	return t(key, { reason, count: total, button: selectionLabels(selected, total)[decision] });
}
export function againText(decision: Decision, selected: number, total: number): string {
	return t('bundle.error.again', { button: selectionLabels(selected, total)[decision] });
}
export function uncheckedText(reason: string, count: number): string {
	return t('bundle.error.unchecked', { reason, count });
}

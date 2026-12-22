// Monthly usage of the server's own Claude API connection (GET /v1/admin/assistant, contracts/assistant.yaml, ADR 0049).
import type { MessageKey } from './i18n/index.js';

export interface AssistantStatus {
	enabled: boolean;
	keyConfigured: boolean;
	/** Why the assistant is off: no_key, no_projects or limit_reached. */
	reason: 'no_key' | 'no_projects' | 'limit_reached' | null;
	/** Calendar month in UTC, `YYYY-MM`. */
	month: string;
	costUSD: number;
	limitUSD: number;
	percent: number;
	warnPercent: number;
	warning: boolean;
	limitReached: boolean;
	projectIDs: string[];
	/** Every project the server knows, released ones first (f-b9ea9a80 B1: chosen and shown by name). */
	projects: AssistantProject[];
	answered: number;
	forwarded: number;
	/** The latest messages the server did not answer itself, newest first (card ED91263D). */
	recentForwarded?: AssistantForwarded[];
	models: string[];
}

export interface AssistantForwarded {
	at: string;
	/** null for a project that no longer exists. */
	project: string | null;
	reason: string;
}

const forwardedKeys: Record<string, MessageKey> = {
	model: 'assistant.reason.model',
	limit_reached: 'assistant.reason.limit_reached',
	filter: 'assistant.reason.filter',
	api_error: 'assistant.reason.api_error',
	refusal: 'assistant.reason.refusal',
	incomplete: 'assistant.reason.incomplete',
	parse: 'assistant.reason.incomplete'
};

/** Plain words for the reason code of a message the server did not answer itself. */
export const forwardedReasonKey = (reason: string): MessageKey => forwardedKeys[reason] ?? 'assistant.reason.error';

export interface AssistantProject {
	id: string;
	/** null for a released ID whose project no longer exists. */
	name: string | null;
	/** "Parent › Child". */
	path: string | null;
	owner: string | null;
	released: boolean;
}

export type UsageTone = 'ok' | 'warning' | 'over' | 'off';

export interface UsageView {
	tone: UsageTone;
	cost: string;
	limit: string;
	/** Bar width in percent, 0 to 100. */
	bar: number;
	month: string;
	statusKey: MessageKey;
	warningKey: MessageKey | null;
}

const cents = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const whole = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 0 });
const monthName = new Intl.DateTimeFormat('de-DE', { month: 'long', year: 'numeric', timeZone: 'UTC' });

/** Plain-space dollar amounts ("4,20 $"); the server reports full dollars. */
export const usd = (value: number, decimals = true) => `${(decimals ? cents : whole).format(value)} $`;

export function usageView(s: AssistantStatus): UsageView {
	const [y, m] = s.month.split('-').map(Number);
	const month = y && m ? monthName.format(new Date(Date.UTC(y, m - 1, 1))) : s.month;
	const tone: UsageTone = s.limitReached ? 'over' : s.warning ? 'warning' : s.enabled ? 'ok' : 'off';
	const statusKey: MessageKey = s.reason ? `assistant.state.${s.reason}` : 'assistant.state.on';
	return {
		tone,
		cost: usd(s.costUSD),
		limit: usd(s.limitUSD, Number.isInteger(s.limitUSD) ? false : true),
		bar: Math.max(0, Math.min(100, Math.round(s.percent))),
		month,
		statusKey,
		warningKey: s.limitReached ? 'assistant.warn.reached' : s.warning ? 'assistant.warn.near' : null
	};
}

/** Readable model names ("claude-haiku-5-5" → "Claude Haiku 5.5"); unknown IDs stay as they are. */
export function modelName(id: string): string {
	const m = /^claude-([a-z]+)-(\d+)(?:-(\d+))?$/.exec(id);
	if (!m) return id;
	return `Claude ${m[1][0].toUpperCase()}${m[1].slice(1)} ${m[2]}${m[3] ? `.${m[3]}` : ''}`;
}

export interface ReleaseRow {
	id: string;
	label: string;
	owner: string | null;
	released: boolean;
}

/** Projects for the release list, labelled by path or name (never by ID), plus the labels of the released ones. */
export function releaseView(projects: AssistantProject[], goneLabel: string): { released: string[]; rows: ReleaseRow[] } {
	const rows = projects.map((p) => ({ id: p.id, label: p.path ?? p.name ?? goneLabel, owner: p.owner, released: p.released }));
	return { released: rows.filter((r) => r.released).map((r) => r.label), rows };
}

/** Value for the setting assistant.projects: the chosen IDs, sorted and comma-separated. */
export const releaseValue = (ids: Set<string>) => [...ids].sort().join(',');

type AssistantState = 'pending' | 'answered' | 'brain' | null;

/**
 * Note under a person's chat message (ADR 0049): "answer comes in a moment" while the server works on it. The hand-over to
 * the brain is a small mark on the message instead (server reaction "forwarded", card 8727B0D2).
 */
export function assistantNote(c: { assistantState?: AssistantState | null }): MessageKey | null {
	return c.assistantState === 'pending' ? 'comments.assistant.pending' : null;
}

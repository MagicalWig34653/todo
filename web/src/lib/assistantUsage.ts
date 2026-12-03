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
	answered: number;
	forwarded: number;
	models: string[];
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

/** Note under a person's chat message: shown when the server left it for the brain (ADR 0049). Answered needs none. */
export function assistantNote(c: { assistantState?: 'answered' | 'brain' | null }): MessageKey | null {
	return c.assistantState === 'brain' ? 'comments.assistant.brain' : null;
}

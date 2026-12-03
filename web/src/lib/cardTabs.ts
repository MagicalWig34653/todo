/** Tabs of the large card detail window (`?card=<type>:<id>&tab=<name>`) and the pure logic behind them. */
import type { ProgressNote, Question, Review } from './api.js';

/** UX step 2 (konzept.md §4): Übersicht · Verlauf (activity + report) · Technik (pipeline, live; only with data). */
export const CARD_TABS = ['overview', 'history', 'tech'] as const;
export type CardTab = (typeof CARD_TABS)[number];
export const DEFAULT_TAB: CardTab = 'overview';
/** Tabs that appear only with data. */
export const DATA_TABS = ['tech'] as const satisfies readonly CardTab[];
/** The six tab names before UX step 2: old links (mails, bookmarks, app) still open the tab that now holds the content. */
const LEGACY_TABS: Record<string, CardTab> = { activity: 'history', report: 'history', pipeline: 'tech', changes: 'tech', tests: 'tech' };

/** Null for anything that is not exactly a known (or old) tab name. */
export function parseCardTab(raw: string | null | undefined): CardTab | null {
	if (!raw) return null;
	if ((CARD_TABS as readonly string[]).includes(raw)) return raw as CardTab;
	return Object.hasOwn(LEGACY_TABS, raw) ? LEGACY_TABS[raw]! : null;
}

/**
 * Tabs the card window shows (a tab appears only when it has something to show): Übersicht and Verlauf always, Technik
 * with pipeline or live data. The current tab always stays, so an old link with `&tab=` still opens it (honest empty state).
 */
export function visibleTabs(has: { tech: boolean }, current: CardTab): CardTab[] {
	return CARD_TABS.filter((tab) => tab !== 'tech' || has.tech || tab === current);
}

/** The tab a key press moves to among `tabs` (arrows wrap around, Home/End jump); null for every other key. */
export function tabAfterKey(current: CardTab, key: string, tabs: readonly CardTab[] = CARD_TABS): CardTab | null {
	const i = Math.max(0, tabs.indexOf(current));
	const last = tabs.length - 1;
	switch (key) {
		case 'ArrowRight':
			return tabs[i === last ? 0 : i + 1]!;
		case 'ArrowLeft':
			return tabs[i === 0 ? last : i - 1]!;
		case 'Home':
			return tabs[0]!;
		case 'End':
			return tabs[last]!;
		default:
			return null;
	}
}

export interface Report {
	/** Progress notes, oldest first. */
	notes: ProgressNote[];
	/** Questions (open, answered, withdrawn), oldest first. */
	questions: Question[];
	review: Review | null;
	/** Only after an accepted review: its summary is the completion summary. */
	completion: { summary: string; decidedAt?: string | null; decisionNote?: string | null; lastPercent: number | null } | null;
	isEmpty: boolean;
}

const time = (iso?: string | null) => (iso ? new Date(iso).getTime() || 0 : 0);

/** Report of a card from data the task context already carries (no extra request). */
export function buildReport(ctx: { progressNotes: ProgressNote[]; questions: Question[]; review?: Review | null }): Report {
	// The API lists notes newest first and stamps whole seconds: reversing first keeps notes of one second in posting order.
	const notes = [...ctx.progressNotes].reverse().sort((a, b) => time(a.createdAt) - time(b.createdAt));
	const questions = [...ctx.questions].sort((a, b) => time(a.createdAt) - time(b.createdAt));
	const review = ctx.review ?? null;
	const lastPercent = [...notes].reverse().find((n) => n.percent != null)?.percent ?? null;
	const completion =
		review?.state === 'accepted' ? { summary: review.summary, decidedAt: review.decidedAt, decisionNote: review.decisionNote, lastPercent } : null;
	return { notes, questions, review, completion, isEmpty: notes.length === 0 && questions.length === 0 && !review };
}

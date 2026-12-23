/** Reference to the card shown in the large detail window (`?card=<type>:<id>`) and pure helpers around it. */
import { t } from './i18n/index.js';
import { formatTimestamp } from './planning.js';
import type { CardTab } from './cardTabs.js';
import type { ForYouNeed, ForYouPost } from './forYou.js';

export type CardType = 'task' | 'question' | 'review' | 'confirmation';
export interface CardRef {
	type: CardType;
	/** task: task id; question: question id; review: id of the task under review; confirmation: action request id. */
	id: string;
}

export const CARD_TYPES: readonly CardType[] = ['task', 'question', 'review', 'confirmation'];
const ID = /^[A-Za-z0-9-]{8,64}$/;

export function buildCardParam(ref: CardRef): string {
	return `${ref.type}:${ref.id}`;
}

/** Null for anything that is not exactly `<known type>:<plain id>`. */
export function parseCardParam(raw: string | null | undefined): CardRef | null {
	if (!raw) return null;
	const parts = raw.split(':');
	if (parts.length !== 2) return null;
	const [type, id] = parts as [string, string];
	if (!CARD_TYPES.includes(type as CardType) || !ID.test(id)) return null;
	return { type: type as CardType, id };
}

export function cardOfNeed(n: Pick<ForYouNeed, 'kind' | 'taskID' | 'questionID'>): CardRef {
	if (n.kind === 'question' && n.questionID) return { type: 'question', id: n.questionID };
	if (n.kind === 'review') return { type: 'review', id: n.taskID };
	return { type: 'task', id: n.taskID };
}

export function cardOfPost(p: Pick<ForYouPost, 'kind' | 'taskID'>): CardRef {
	return p.kind === 'review' ? { type: 'review', id: p.taskID } : { type: 'task', id: p.taskID };
}

/** The tab a card opens on from a list entry: plans lead to the Pipeline tab, everything else to the default (undefined). */
export const cardTabOfNeed = (n: Pick<ForYouNeed, 'kind'>): CardTab | undefined => (n.kind === 'plan' ? 'tech' : undefined);
export const cardTabOfPost = (p: Pick<ForYouPost, 'kind'>): CardTab | undefined => (p.kind === 'plan' ? 'tech' : undefined);

export function cardOfConfirmation(c: { id: string }): CardRef {
	return { type: 'confirmation', id: c.id };
}

/** "vor 5 Min." style relative time; empty for missing or invalid input. */
export function relativeWhen(iso: string | null | undefined, now = new Date()): string {
	if (!iso) return '';
	const ms = now.getTime() - new Date(iso).getTime();
	if (Number.isNaN(ms)) return '';
	const min = Math.floor(ms / 60_000);
	if (min < 1) return t('card.when.now');
	if (min < 60) return t('card.when.minutes', { count: min });
	const hours = Math.floor(min / 60);
	if (hours < 24) return t('card.when.hours', { count: hours });
	const days = Math.floor(hours / 24);
	return days < 7 ? t(days === 1 ? 'card.when.day' : 'card.when.days', { count: days }) : formatTimestamp(iso, true);
}

export interface GalleryItem {
	id: string;
	url: string;
	/** The server's small version, for the strip. */
	thumb?: string;
	label: string;
	/** Only for builds, when reported. */
	status?: string;
	commit?: string;
}
/** Screenshots of a task for the gallery: build previews first, then image attachments that are not builds already. */
export function galleryOf(
	builds: readonly { attachmentID: string; previewURL: string; label?: string | null; filename: string; status?: string | null; commit?: string | null }[],
	attachments: readonly { id: string; filename: string; mediaType: string }[],
	previewURL: (attachmentID: string) => string,
	thumbURL?: (attachmentID: string) => string
): GalleryItem[] {
	const out: GalleryItem[] = builds.map((b) => ({ id: b.attachmentID, url: b.previewURL, ...(thumbURL ? { thumb: thumbURL(b.attachmentID) } : {}), label: b.label || b.filename, ...(b.status ? { status: b.status } : {}), ...(b.commit ? { commit: b.commit } : {}) }));
	const seen = new Set(out.map((i) => i.id));
	for (const a of attachments) {
		if (!a.mediaType.startsWith('image/') || seen.has(a.id)) continue;
		seen.add(a.id);
		out.push({ id: a.id, url: previewURL(a.id), ...(thumbURL ? { thumb: thumbURL(a.id) } : {}), label: a.filename });
	}
	return out;
}

export const sameCard = (a: CardRef | null | undefined, b: CardRef | null | undefined): boolean => !!a && !!b && a.type === b.type && a.id === b.id;

/** The card before and after `ref` in the list it was opened from (null at the ends or when `ref` is not in the list). */
export function neighborsOf(list: readonly CardRef[], ref: CardRef | null | undefined): { prev: CardRef | null; next: CardRef | null; index: number } {
	const index = ref ? list.findIndex((c) => sameCard(c, ref)) : -1;
	if (index < 0) return { prev: null, next: null, index: -1 };
	return { prev: list[index - 1] ?? null, next: list[index + 1] ?? null, index };
}

/** Keeps the first occurrence of every card (lists may show the same task twice, e.g. as post and as need). */
export function uniqueCards(list: readonly CardRef[]): CardRef[] {
	const out: CardRef[] = [];
	for (const c of list) if (!out.some((o) => sameCard(o, c))) out.push(c);
	return out;
}

/** The project and its nearest ancestors (outermost first), at most `max` entries; cycles in bad data stop the walk. */
export function projectChain<P extends { id: string; parentID: string | null }>(projects: readonly P[], id: string | null | undefined, max = 2): P[] {
	const out: P[] = [];
	let cur = id ? projects.find((p) => p.id === id) : undefined;
	while (cur && out.length < max && !out.includes(cur)) {
		out.unshift(cur);
		cur = cur.parentID ? projects.find((p) => p.id === cur!.parentID) : undefined;
	}
	return out;
}

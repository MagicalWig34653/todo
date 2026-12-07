import { ApiError, type ChatThread, type ChatThreads, type ChatUnread, type Comment, type FeedItem, type ProjectComment, type Question, type Role } from './api.js';
import { plainText } from './chatRefs.js';
import { t } from './i18n/index.js';

/** Reiter „Chat“ im Projekt (Konzept 10.3): pure rules, wording and counters; the components only render them. */
export const PROJECT_KEY = 'project';
export const cardKey = (taskID: string) => `task:${taskID}`;
export function taskIDOfKey(key: string): string | null {
	return key.startsWith('task:') && key.length > 5 ? key.slice(5) : null;
}

// ---- list ---------------------------------------------------------------------------------------------------------
export type ThreadFilter = 'all' | 'unread';

/** The project chat on top, the card conversations as the server sent them (newest first). */
export function orderThreads(threads: readonly ChatThread[]): { project: ChatThread | undefined; cards: ChatThread[] } {
	return { project: threads.find((x) => x.kind === 'project'), cards: threads.filter((x) => x.kind === 'card') };
}
/** "Nur neue": conversations with "n neu"; the project chat stays in the list. */
export function filterThreads(threads: readonly ChatThread[], filter: ThreadFilter): ChatThread[] {
	return filter === 'all' ? [...threads] : threads.filter((x) => x.kind === 'project' || x.unread > 0);
}
/** The wanted conversation if it exists, else the project chat, else the first one. */
export function pickThread(threads: readonly ChatThread[], wanted: string | undefined): ChatThread | null {
	return threads.find((x) => x.key === wanted) ?? threads.find((x) => x.kind === 'project') ?? threads[0] ?? null;
}

// ---- rights (concept 10.3, table) -----------------------------------------------------------------------------------
/** What a role may write; only a hint, the server enforces it (`canWrite` of each thread is what the screen follows). */
export function rolesRule(role: Role | null | undefined): { project: boolean; cards: boolean } {
	return { project: role === 'edit' || role === 'manage', cards: role === 'comment' || role === 'edit' || role === 'manage' };
}
/** Reason shown instead of the input field; null where writing is allowed. The "Bearbeiten" hint exists in the project chat only. */
export function threadHint(thread: Pick<ChatThread, 'kind' | 'canWrite'>, role: Role | null | undefined): string | null {
	if (thread.canWrite) return null;
	if (thread.kind === 'card') return t('chat.hint.readCard');
	return t(role === 'comment' ? 'chat.hint.commentProject' : 'chat.hint.readProject');
}

// ---- role request (concept 10.3) ----------------------------------------------------------------------------------
/** The role a blocked conversation asks for: "Kommentieren" at cards, "Bearbeiten" in the project chat; null where writing is allowed. */
export function roleRequestFor(thread: Pick<ChatThread, 'kind' | 'canWrite'>, _role: Role | null | undefined): 'comment' | 'edit' | null {
	if (thread.canWrite) return null;
	return thread.kind === 'card' ? 'comment' : 'edit';
}

// ---- words --------------------------------------------------------------------------------------------------------
/** "2 neu"; a capped text like "99+" is allowed, the exact number belongs to the screen reader. */
export const unreadText = (count: number | string) => t('chat.new', { count });
export const questionsOpenText = (count: number) => (count === 1 ? t('chat.questionOne') : t('chat.questionMany', { count }));
const agentName = (name?: string | null) => (name?.trim() ? (/\(Agent\)/.test(name) ? name.trim() : t('chat.agent', { name: name.trim() })) : t('chat.agentUnnamed'));
/** A question is "for me" only when it is addressed to the person themselves (concept 10.3); unassigned is nobody's. */
export const questionForMe = (q: Pick<Question, 'assigneeID'>, selfID: string | null | undefined): boolean =>
	!!selfID && !!q.assigneeID && q.assigneeID.toLowerCase() === selfID.toLowerCase();
/** "Rückfrage von Claude (Agent) · wartet auf eine Entscheidung"; a person asking carries no "(Agent)". */
export function questionHeadText(askerName: string | null | undefined, forMe: boolean, askerIsPerson = false): string {
	const name = askerIsPerson ? askerName?.trim() || t('chat.someone') : agentName(askerName);
	return t(forMe ? 'chat.question.me' : 'chat.question.other', { name });
}

const PREVIEW_MAX = 80;
/** "Vaty: Kann ich das sehen?" for the list; own messages read "Du", agents carry "(Agent)". */
export function lastLine(thread: Pick<ChatThread, 'lastMessage'>, selfName: string | null | undefined): string | null {
	const m = thread.lastMessage;
	if (!m) return null;
	const who = senderName({ authorName: m.authorName, authorKind: m.authorKind === 'agent' ? 'agent' : 'person' }, selfName);
	const flat = plainText(m.body).replace(/\s+/g, ' ').trim();
	return t('chat.lastLine', { who, text: flat.length > PREVIEW_MAX ? `${flat.slice(0, PREVIEW_MAX - 1).trimEnd()}…` : flat });
}
export function senderName(m: { authorName?: string | null; authorKind?: 'person' | 'agent' | null }, selfName: string | null | undefined): string {
	if (m.authorKind === 'agent') return agentName(m.authorName);
	if (m.authorName?.trim() && m.authorName.trim() === selfName?.trim()) return t('chat.me');
	return m.authorName?.trim() || t('chat.someone');
}

/** "Anna · Heute, 18:43": the blank before and after the dot is part of the text, not of the markup. */
export function senderLine(m: { authorName?: string | null; authorKind?: 'person' | 'agent' | null }, selfName: string | null | undefined, when: string): string {
	return [senderName(m, selfName), when].filter(Boolean).join(' · ');
}

const WEEKDAYS = ['So.', 'Mo.', 'Di.', 'Mi.', 'Do.', 'Fr.', 'Sa.'];
const clock = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const dayStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
/** "Heute, 18:52", "Gestern, 16:05", "Mo., 30.11." in the local time zone; empty for a missing or broken value. */
export function chatTime(iso: string | null | undefined, now = new Date()): string {
	const d = iso ? new Date(iso) : null;
	if (!d || Number.isNaN(d.getTime())) return '';
	const days = Math.round((dayStart(now) - dayStart(d)) / 86_400_000);
	if (days === 0) return t('chat.time.today', { time: clock(d) });
	if (days === 1) return t('chat.time.yesterday', { time: clock(d) });
	return `${WEEKDAYS[d.getDay()]}, ${d.getDate()}.${d.getMonth() + 1}.`;
}
/** Just the clock time for "Gesendet 19:42". */
export const clockTime = (iso: string | null | undefined): string => {
	const d = iso ? new Date(iso) : null;
	return d && !Number.isNaN(d.getTime()) ? clock(d) : '';
};

// ---- event lines in the project chat (concept 10.3) -----------------------------------------------------------------
export const NO_CARD_ACCESS = () => t('chat.cardNoAccess');
/** One calm line for review asked, question asked and card done; every other kind is not a chat event. `done`: the card is done now. */
export function eventLine(item: FeedItem, opts: { done?: boolean } = {}): string | null {
	const doing =
		item.kind === 'review.requested' ? 'chat.event.review' : item.kind === 'question.asked' ? 'chat.event.question' : item.kind === 'task.status_changed' && opts.done ? 'chat.event.done' : null;
	if (!doing) return null;
	const who = item.actorType === 'Person' ? item.actorName?.trim() || t('chat.someone') : agentName(item.actorName);
	return t(doing, { who, card: `${item.taskTitle?.trim() ? `#${item.taskTitle.trim()}` : NO_CARD_ACCESS()}` });
}
export type TimelineEntry = { type: 'message'; at: string | null; message: ChatMessage } | { type: 'event'; at: string | null; id: string; text: string };
const stamp = (iso: string | null | undefined) => (iso ? Date.parse(iso) || 0 : 0);
/** Messages and event lines in time order; on a tie the message comes first. */
export function timeline(messages: readonly ChatMessage[], events: readonly FeedItem[], doneTasks: ReadonlySet<string> = new Set()): TimelineEntry[] {
	const lines: TimelineEntry[] = [];
	for (const e of events) {
		const text = eventLine(e, { done: !!e.taskID && doneTasks.has(e.taskID) });
		if (text) lines.push({ type: 'event', at: e.createdAt ?? null, id: e.id, text });
	}
	const all: TimelineEntry[] = [...messages.map((m) => ({ type: 'message' as const, at: m.createdAt, message: m })), ...lines];
	return all.map((x, i) => ({ x, i })).sort((a, b) => stamp(a.x.at) - stamp(b.x.at) || (a.x.type === b.x.type ? a.i - b.i : a.x.type === 'message' ? -1 : 1)).map((e) => e.x);
}

// ---- read state ---------------------------------------------------------------------------------------------------
/** Thread read: its count drops to 0 and leaves the total; the same object when nothing changes. */
export function applyRead(threads: ChatThreads, key: string): ChatThreads {
	const hit = threads.threads.find((x) => x.key === key);
	if (!hit || hit.unread === 0) return threads;
	return { ...threads, unreadTotal: Math.max(0, threads.unreadTotal - hit.unread), threads: threads.threads.map((x) => (x.key === key ? { ...x, unread: 0 } : x)) };
}
/** The account counter after a thread of `projectID` with `count` unread messages was read. */
export function applyReadToUnread(u: ChatUnread, projectID: string, key: string, count: number): ChatUnread {
	if (count <= 0) return u;
	return {
		total: Math.max(0, u.total - count),
		projects: u.projects.map((p) => (p.projectID === projectID ? { ...p, unread: Math.max(0, p.unread - count) } : p)).filter((p) => p.unread > 0),
		forYou: u.forYou.filter((e) => !(e.projectID === projectID && e.key === key))
	};
}
export const unreadOf = (u: ChatUnread | null | undefined, projectID: string): number => u?.projects.find((p) => p.projectID === projectID)?.unread ?? 0;
/** "Für dich" counts the conversations that concern the person next to the open questions and reviews. */
export const forYouTotal = (attention: number, u: ChatUnread | null | undefined): number => attention + (u?.forYou.length ?? 0);

// ---- messages -------------------------------------------------------------------------------------------------------
export interface ChatMessage {
	id: string;
	authorID: string;
	authorName: string | null;
	authorKind: 'person' | 'agent';
	body: string;
	createdAt: string | null;
}
export const fromProjectComment = (c: ProjectComment): ChatMessage => ({ id: c.id, authorID: c.authorID, authorName: c.authorName ?? null, authorKind: 'person', body: c.body, createdAt: c.createdAt ?? null });
export const fromTaskComment = (c: Comment): ChatMessage => ({ id: c.id, authorID: c.authorID, authorName: c.authorLabel ?? c.authorName ?? null, authorKind: c.authorKind === 'agent' ? 'agent' : 'person', body: c.body, createdAt: c.createdAt ?? null });

/** Screen-reader line for messages of others that appeared since `known`; null for the first load or nothing new. */
export function announceNew(known: readonly ChatMessage[] | null, next: readonly ChatMessage[], selfID: string | undefined): string | null {
	if (!known) return null;
	const seen = new Set(known.map((m) => m.id));
	const fresh = next.filter((m) => !seen.has(m.id) && m.authorID !== selfID);
	if (fresh.length === 0) return null;
	return fresh.length === 1 ? t('chat.announce.one', { name: senderName(fresh[0], null) }) : t('chat.announce.many', { count: fresh.length });
}

// ---- sending ------------------------------------------------------------------------------------------------------
/** A message on its way: shown under the history until the server confirmed it. */
export interface Outgoing {
	id: string;
	text: string;
	/** When the person pressed send (ms). */
	at: number;
	/** Idempotency key: a retry after a lost answer returns the original message. */
	key: string;
	state: 'sending' | 'waiting' | 'failed' | 'rejected';
	reason?: string;
}
/** waiting = no connection (sent by itself later), failed = the server did not answer (resend), rejected = the server refused. */
export function classifySendError(e: unknown, online: boolean): 'waiting' | 'failed' | 'rejected' {
	if (e instanceof ApiError) return e.status >= 400 && e.status < 500 && e.status !== 408 && e.status !== 429 ? 'rejected' : 'failed';
	return online ? 'failed' : 'waiting';
}

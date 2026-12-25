/** What the card window reads for a card, and reading it ahead when a person points at a card (card 2ECC9F8C). */
import { api, type Attachment, type Question, type TaskContext } from './api.js';
import type { CardRef } from './cardRef.js';
import type { ActionRequest } from './forYou.js';
import { rememberView, seenView, viewStamp } from './viewCache.js';

export interface LoadedCard {
	ctx: TaskContext | null;
	question: Question | null;
	request: ActionRequest | null;
	/** Read with the card; null when that read failed (the attachment section then reads them itself). */
	attachments: Attachment[] | null;
}

/** Last answer of each card (`viewCache`, card 0923C344): a card seen before is on screen at once. */
export const cardKeyOf = (c: CardRef) => `card:${c.type}:${c.id}`;

export async function fetchCard(c: CardRef): Promise<LoadedCard> {
	if (c.type === 'confirmation') return { ctx: null, question: null, request: await api.actionRequest(c.id), attachments: [] };
	let taskID = c.id;
	let question: Question | null = null;
	if (c.type === 'question') {
		question = await api.question(c.id);
		taskID = question.taskID;
	}
	const [ctx, attachments] = await Promise.all([api.taskContext(taskID), api.listAttachments(taskID).catch(() => null)]);
	if (question) question = ctx.questions.find((q) => q.id === question!.id) ?? question;
	return { ctx, question, request: null, attachments };
}

/** A mouse crossing a list must not read every card it passes. */
const HOVER_MS = 100;
const reading = new Map<string, { read: Promise<LoadedCard | null>; at: number }>();
/** When a card or line was last pressed: a read started before that may be older than the click. */
let pressedAt = 0;

/** The read started by pointing at the card, while it is still on its way. It may predate the click. */
export function readingAhead(c: CardRef): { read: Promise<LoadedCard | null>; old: boolean } | undefined {
	const entry = reading.get(cardKeyOf(c));
	return entry && { read: entry.read, old: entry.at < pressedAt };
}

function readAhead(card: CardRef): void {
	const key = cardKeyOf(card);
	if (reading.has(key) || seenView(key)) return;
	const stamp = viewStamp();
	const read = fetchCard(card)
		.then((loaded) => {
			rememberView(key, loaded, stamp);
			return loaded;
		})
		.catch(() => null)
		.finally(() => reading.delete(key));
	reading.set(key, { read, at: Date.now() });
}

/** What a list already said about a card: on screen while the card is still being read. */
const listed = new Map<string, string>();
export const listedText = (c: CardRef): string | undefined => listed.get(cardKeyOf(c));

/**
 * Reads the cards a list asks a person to act on, so that the button opens them filled: on a phone nothing points at a
 * card before the tap (card 2ECC9F8C).
 */
export function readAheadListed(entries: readonly { card: CardRef; text: string }[]): void {
	for (const { card, text } of entries) {
		listed.set(cardKeyOf(card), text);
		readAhead(card);
	}
}

/** `{@attach prefetchTask(id)}` on a card or line: pointing at it (or touching it) reads the card before the click. */
export function prefetchTask(id: string) {
	return (node: Element) => {
		let timer: ReturnType<typeof setTimeout> | undefined;
		const read = () => readAhead({ type: 'task', id });
		const enter = () => (timer = setTimeout(read, HOVER_MS));
		const leave = () => clearTimeout(timer);
		node.addEventListener('pointerenter', enter);
		node.addEventListener('pointerleave', leave);
		const press = () => {
			pressedAt = Date.now();
			read();
		};
		node.addEventListener('pointerdown', press);
		return () => {
			leave();
			node.removeEventListener('pointerenter', enter);
			node.removeEventListener('pointerleave', leave);
			node.removeEventListener('pointerdown', press);
		};
	};
}

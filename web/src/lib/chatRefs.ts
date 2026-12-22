/**
 * References inside a chat message (contracts/chat.yaml): `#[Kartentitel](task:<taskID>)` and `@[Name](user:<userID>)`.
 * The text stays plain text for agents; the screen shows chips with title or name, never the id. Parsing never produces markup:
 * every segment is rendered as a text node.
 */
export type RefSegment =
	| { kind: 'text'; text: string }
	| { kind: 'card'; title: string; id: string }
	| { kind: 'user'; name: string; id: string };

const ID = '[A-Za-z0-9-]{8,64}';
/** Label without brackets or line breaks, so a broken or nested token can never swallow the text around it. */
const TOKEN = new RegExp(`([#@])\\[([^\\[\\]\\n]{1,200})\\]\\((task|user):(${ID})\\)`, 'g');
const MAX_LABEL = 120;

export function parseRefs(body: string): RefSegment[] {
	const out: RefSegment[] = [];
	let last = 0;
	const text = (to: number) => {
		if (to > last) out.push({ kind: 'text', text: body.slice(last, to) });
	};
	for (const m of body.matchAll(TOKEN)) {
		const [whole, mark, label, type, id] = m;
		const title = label.trim();
		// `#` belongs to `task`, `@` to `user`; anything else stays text.
		if (!title || (mark === '#') !== (type === 'task')) continue;
		text(m.index!);
		out.push(type === 'task' ? { kind: 'card', title, id } : { kind: 'user', name: title, id });
		last = m.index! + whole.length;
	}
	text(body.length);
	return out;
}

const clean = (label: string, fallback: string) => label.replace(/[[\]]/g, '').replace(/\s+/g, ' ').trim().slice(0, MAX_LABEL) || fallback;
export const cardToken = (title: string, taskID: string) => `#[${clean(title, 'Karte')}](task:${taskID})`;
export const userToken = (name: string, userID: string) => `@[${clean(name, 'Person')}](user:${userID})`;

/** One line without tokens, for previews: `#Titel`, `@Name`. */
export function plainText(body: string): string {
	return parseRefs(body)
		.map((s) => (s.kind === 'text' ? s.text : s.kind === 'card' ? `#${s.title}` : `@${s.name}`))
		.join('');
}

export interface Trigger {
	kind: 'card' | 'user';
	query: string;
	/** Index of the `#` or `@`; the typed query ends at `end` (the caret). */
	start: number;
	end: number;
}
const MAX_QUERY = 40;

/** The `#` or `@` the caret is typing behind (at the start or after a blank, same line), or null. */
export function activeTrigger(text: string, caret: number): Trigger | null {
	for (let i = caret - 1; i >= 0 && caret - i <= MAX_QUERY + 1; i--) {
		const c = text[i];
		if (c === '\n' || c === '[' || c === ']' || c === '(' || c === ')') return null;
		if (c !== '#' && c !== '@') continue;
		if (i > 0 && !/\s/.test(text[i - 1])) return null;
		return { kind: c === '#' ? 'card' : 'user', query: text.slice(i + 1, caret), start: i, end: caret };
	}
	return null;
}

/** Replaces `#query` or `@query` by the token and one blank (not doubled when one follows already). */
export function applyPick(text: string, trigger: Trigger, token: string): { text: string; caret: number } {
	const after = text.slice(trigger.end);
	const gap = /^\s/.test(after) ? '' : ' ';
	const head = `${text.slice(0, trigger.start)}${token}${gap}`;
	return { text: head + after, caret: head.length + (gap ? 0 : 1) };
}

const matches = (value: string, query: string) => value.toLowerCase().includes(query.trim().toLowerCase());
export function filterCards<T extends { id: string; title: string }>(cards: readonly T[], query: string, limit = 8): T[] {
	return cards.filter((c) => matches(c.title, query)).slice(0, limit);
}
export function filterPeople<T extends { userID: string; displayName: string }>(people: readonly T[], query: string, limit = 8): T[] {
	return people.filter((p) => matches(p.displayName, query)).slice(0, limit);
}

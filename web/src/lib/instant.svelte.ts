/**
 * Instant effect (card AC2D6402): a tap shows its result at once, the server is told in the background. What is on screen
 * is always the last state from the server (`base`) with the running changes laid over it, never a changed base. A refused
 * change is therefore taken back by dropping it: only this entry springs back, whatever else was tapped meanwhile stays.
 *
 *   const shown = $derived(instant.show(key, base));
 *   instant.run(key, { what: 'Milch kaufen', patch: (t) => ({ ...t, status: 'done' }), send: () => api.updateTask(…) });
 *
 * Changes of one queue are sent one after the other, so a second tap uses the version the first one was given.
 */
import { SvelteMap } from 'svelte/reactivity';
import { ApiError } from './api.js';
import { auth } from './auth.svelte.js';
import { describeError } from './errors.js';
import { t } from './i18n/index.js';
import { notice } from './notice.svelte.js';
import { previewText } from './previewText.js';

export type Patch<T> = (shown: T) => T;
type Refresh = () => unknown;

export interface InstantChange<Shown, Answer> {
	/** What the person would call the entry (its title): a refusal names it, they may be on another page by then. */
	what: string;
	/** Lays the change over what is shown under the key. */
	patch: Patch<Shown>;
	/** The same tap also changes what is shown under other keys (a moved card: the card and the order of its board). */
	also?: { key: string; patch: Patch<never> }[];
	send: () => Promise<Answer>;
	/** Takes the server's answer into the base, in the moment the change is no longer laid over it. Without it the change stays until `refresh` is through. */
	adopt?: (answer: Answer) => void;
	/** Lists to read again in the background, once per function however many changes ask for it. */
	refresh?: Refresh[];
	/** Changes with the same queue are sent one after the other (default: the key). */
	queue?: string;
	/** Shows the refusal itself instead of the notice of the page; `false` leaves it to the notice after all. */
	onrefused?: (e: unknown) => unknown;
	/** Text the person typed: a refusal keeps it under this key (`unsent`), it is never lost with the change. */
	text?: { key: string; value: string };
	/**
	 * `send` makes a new entry from `text`: how to find it on the server when the answer gets lost, so it is neither called
	 * "not saved" nor made twice.
	 */
	created?: CreatedEntry;
}

export interface CreatedEntry {
	/** The title the server stores. */
	title: string;
	/** Ids of the entries that were there before. */
	known: string[];
	/** Reads the entries from the server. */
	list: () => Promise<Listed[]>;
	/** The entry was found after a lost answer: does what would have followed. Throws `Incomplete` when that fails. */
	finish?: (entry: Listed) => Promise<unknown>;
}
type Listed = { id: string; projectID?: string; title: string; createdAt?: string | null };

/** The entry is made, a step after it failed: the text is kept, and sending it again completes the same entry. */
export class Incomplete extends Error {
	constructor() {
		super('incomplete');
	}
}

/** No answer: the server may or may not have done it. */
export const isUnanswered = (e: unknown) => e instanceof ApiError && [0, 408, 502, 504].includes(e.status);

/** Id of an entry the server has not made yet. */
let made = 0;
export const temporaryID = () => `new:${++made}`;
export const isTemporary = (id: string) => id.startsWith('new:');

/** Refusals this close together are one message that names them all. */
const TOGETHER_MS = 5_000;
const RETRY_MS = 3_000;
/** Refused texts are kept on the device per account, so a reload or a closed app does not lose them. */
const storageKey = (account: string) => `todo.unsent.${account}`;
const unsureKey = (account: string) => `todo.unsure.${account}`;
/** The clock of the device may be this far ahead of the server's. */
const CLOCK_MS = 10 * 60_000;
type Tried = { known: string[]; since: number };

export interface Unsent {
	text: string;
	/** Why the server did not take it, in the words of the page. */
	reason: string;
	/** No answer came: it may be saved after all. */
	unsure?: boolean;
}

const askFirst = (e: Event) => e.preventDefault();

class Unsure extends Error {
	constructor(readonly cause: unknown) {
		super('unsure');
	}
}

class Instant {
	#changes = $state.raw<readonly { key: string; patch: Patch<unknown> }[]>([]);
	#queues = new Map<string, Promise<unknown>>();
	#running = 0;
	/** Saved, but the lists behind have not been read again. */
	#saved = new Set<unknown>();
	#refreshes = new Set<Refresh>();
	#refused: { what: string; at: number; unsure: boolean }[] = [];
	/** New entries whose answer got lost, by text key and text: looked up before they are sent again. */
	#tried = new Map<string, Tried>();
	#unsent = new SvelteMap<string, readonly Unsent[]>();
	#account: string | null = null;
	/** Bumped on an account change: answers of the previous account are dropped. */
	#gen = 0;

	/** `base` with the running changes of this key; the same object when there are none. */
	show<T>(key: string, base: T): T {
		let shown: unknown = base;
		for (const c of this.#changes) if (c.key === key) shown = c.patch(shown);
		return shown as T;
	}

	/** Shows the change at once and sends it. Resolves with false when the server refused; nothing has to wait for it. */
	async run<Shown, Answer>(key: string, change: InstantChange<Shown, Answer>): Promise<boolean> {
		const gen = this.#gen;
		const mine = [{ key, patch: change.patch }, ...(change.also ?? [])] as { key: string; patch: Patch<unknown> }[];
		const drop = () => (this.#changes = this.#changes.filter((c) => !mine.includes(c)));
		if (!this.#fresh().length) notice.clear();
		this.#changes = [...this.#changes, ...mine];
		this.#running++;
		this.#guard();
		const queue = change.queue ?? key;
		const turn = (this.#queues.get(queue) ?? Promise.resolve()).then(async () => {
			if (gen !== this.#gen) return;
			const answer = await this.#send(change);
			if (gen !== this.#gen) return;
			// `undefined` after a lost answer: the lookup has read the entry already.
			if (answer !== undefined) change.adopt?.(answer);
			if (change.refresh?.length && !change.adopt) for (const c of mine) this.#saved.add(c);
			else drop();
		});
		const settled = turn.catch(() => undefined);
		this.#queues.set(queue, settled);
		let ok = true;
		try {
			await turn;
		} catch (e) {
			ok = false;
			if (gen === this.#gen) {
				drop();
				const unsure = e instanceof Unsure || (!change.created && isUnanswered(e));
				const cause = e instanceof Unsure ? e.cause : e;
				const reason = e instanceof Incomplete ? t('instant.incompleteReason') : describeError(cause);
				if (change.text) this.keep(change.text.key, change.text.value, reason, unsure);
				if (!change.onrefused || (cause instanceof ApiError && cause.isUnauthorized) || change.onrefused(cause) === false) this.#report(change.what, cause, unsure);
			}
		}
		if (gen !== this.#gen) return false;
		if (this.#queues.get(queue) === settled) this.#queues.delete(queue);
		this.#running--;
		this.#guard();
		this.refresh(change.refresh ?? []);
		return ok;
	}

	/**
	 * Sends the change. A new entry whose answer got lost is looked up on the server: found means saved (`undefined`),
	 * not found means refused, and when the server cannot be asked it is `Unsure`. Sent again, it is looked up first.
	 */
	async #send<Shown, Answer>({ send, text, created }: InstantChange<Shown, Answer>): Promise<Answer | undefined> {
		if (!created || !text) return send();
		const key = `${text.key}\n${text.value}`;
		const before = this.#tried.get(key);
		const tried = before ?? { known: created.known, since: Date.now() };
		const there = async () =>
			(await created.list()).find(
				(x) => !tried.known.includes(x.id) && x.title === created.title && (!x.createdAt || Date.parse(x.createdAt) >= tried.since - CLOCK_MS)
			);
		const remember = (next: Tried | null) => {
			if (next) this.#tried.set(key, next);
			else if (!this.#tried.delete(key)) return;
			this.#store();
		};
		const ask = async () => {
			try {
				return await there();
			} catch (e) {
				remember(tried);
				throw new Unsure(e);
			}
		};
		const done = async (entry: Listed) => {
			try {
				await created.finish?.(entry);
			} catch (e) {
				remember(tried);
				throw e;
			}
			remember(null);
			return undefined;
		};
		const earlier = before && (await ask());
		if (earlier) return done(earlier);
		try {
			const answer = await send();
			remember(null);
			return answer;
		} catch (e) {
			if (!isUnanswered(e)) {
				// `Incomplete`: the entry is there, the next try must find it.
				remember(e instanceof Incomplete ? tried : null);
				throw e;
			}
			const found = await ask();
			// Not there now, but it may still arrive: the next try looks again.
			if (found) return done(found);
			remember(tried);
			throw e;
		}
	}

	/** Reads lists again in the background, together with those the running changes ask for. */
	refresh(reads: Refresh[]): void {
		for (const r of reads) this.#refreshes.add(r);
		if (this.#running === 0) void this.#refresh();
	}

	/** Is a change shown under the key that the lists behind do not know yet? */
	pending(key: string): boolean {
		return this.#changes.some((c) => c.key === key);
	}

	/** Typed texts the server did not take, oldest first, until a field has them sent again or discarded (`take`). */
	unsent(key: string): readonly Unsent[] {
		return this.#unsent.get(key) ?? [];
	}
	keep(key: string, text: string, reason = '', unsure = false): void {
		this.#unsent.set(key, [...this.unsent(key).filter((u) => u.text !== text), unsure ? { text, reason, unsure } : { text, reason }]);
		this.#store();
		this.#guard();
	}
	/** Removes one kept text (the newest without `text`) and returns it. */
	take(key: string, text = this.unsent(key).at(-1)?.text): string {
		const rest = this.unsent(key).filter((u) => u.text !== text);
		if (rest.length === this.unsent(key).length) return '';
		if (rest.length) this.#unsent.set(key, rest);
		else this.#unsent.delete(key);
		this.#store();
		this.#guard();
		return text ?? '';
	}
	/** The person does not want this kept text any more: typed again, it is a new entry. */
	discard(key: string, text = this.unsent(key).at(-1)?.text): void {
		this.#tried.delete(`${key}\n${text}`);
		this.take(key, text);
		this.#store();
	}
	/** Signed in as `account`: the refused texts of last time are back. */
	open(account: string): void {
		this.#account = account;
		try {
			const kept = JSON.parse(localStorage.getItem(storageKey(account)) ?? '[]') as [string, Unsent[]][];
			for (const [key, list] of kept) this.#unsent.set(key, list);
			for (const [key, tried] of JSON.parse(localStorage.getItem(unsureKey(account)) ?? '[]') as [string, Tried][]) this.#tried.set(key, tried);
		} catch {
			/* no storage (private mode, tests): kept in memory only */
		}
	}
	/** Signed out on purpose: nothing typed stays on the device. */
	forget(): void {
		try {
			if (this.#account) {
				localStorage.removeItem(storageKey(this.#account));
				localStorage.removeItem(unsureKey(this.#account));
			}
		} catch {
			/* nothing was stored */
		}
	}
	#store(): void {
		if (!this.#account) return;
		try {
			if (this.#unsent.size) localStorage.setItem(storageKey(this.#account), JSON.stringify([...this.#unsent]));
			else localStorage.removeItem(storageKey(this.#account));
			if (this.#tried.size) localStorage.setItem(unsureKey(this.#account), JSON.stringify([...this.#tried]));
			else localStorage.removeItem(unsureKey(this.#account));
		} catch {
			/* full or blocked: kept in memory only */
		}
	}

	/** Sign-out or account switch. */
	reset(): void {
		this.#gen++;
		this.#changes = [];
		this.#queues.clear();
		this.#saved.clear();
		this.#refreshes.clear();
		this.#unsent.clear();
		this.#tried.clear();
		this.#account = null;
		this.#refused = [];
		this.#running = 0;
		this.#guard();
	}

	/** Reads the lists again; the saved changes stay laid over the old state until the new one is there. */
	async #refresh(): Promise<void> {
		const gen = this.#gen;
		const reads = [...this.#refreshes];
		const covered = new Set(this.#saved);
		this.#refreshes.clear();
		this.#saved.clear();
		await Promise.all(reads.map((r) => this.#read(r)));
		if (gen === this.#gen && covered.size) this.#changes = this.#changes.filter((c) => !covered.has(c));
	}
	/** In the background: a failure is no message, the change itself was saved. One more try for a short interruption. */
	async #read(refresh: Refresh): Promise<void> {
		try {
			await refresh();
		} catch (e) {
			if (!(e instanceof ApiError) || (e.status !== 0 && e.status < 500)) return;
			await new Promise((r) => setTimeout(r, RETRY_MS));
			try {
				await refresh();
			} catch {
				/* the next live refresh brings it */
			}
		}
	}

	/** Leaving the page now would lose something: the browser asks first. Only then, a standing listener slows down going back. */
	#guard(): void {
		if (typeof window === 'undefined') return;
		if (this.#running > 0 || this.#unsent.size > 0) window.addEventListener('beforeunload', askFirst);
		else window.removeEventListener('beforeunload', askFirst);
	}

	#fresh() {
		return this.#refused.filter((r) => Date.now() - r.at < TOGETHER_MS);
	}
	#report(what: string, e: unknown, unsure: boolean): void {
		if (e instanceof ApiError && e.isUnauthorized) {
			auth.user = null;
			return;
		}
		const short = previewText(what);
		if (e instanceof Incomplete) {
			notice.text = t('instant.incomplete', { what: short });
			notice.conflict = false;
			return;
		}
		const name = short.length > 60 ? `${short.slice(0, 59)}…` : short;
		this.#refused = [...this.#fresh().filter((r) => r.what !== name), { what: name, at: Date.now(), unsure }];
		const names = this.#refused.map((r) => `„${r.what}“`).join(', ');
		const many = this.#refused.length > 1;
		const message = this.#refused.some((r) => r.unsure) ? (many ? 'instant.unsureMany' : 'instant.unsure') : many ? 'instant.refusedMany' : 'instant.refused';
		notice.text = t(message, { what: names, reason: describeError(e) });
		notice.conflict = e instanceof ApiError && e.isConflict;
	}
}
export const instant = new Instant();

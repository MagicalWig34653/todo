// Answering without jumping (card E6895483, step 1). An answered question or decided review confirms at once (optimistic),
// then its slot collapses smoothly so the cards below glide up; the server confirms in the background. A failure rolls the
// card back (the caller's notice explains it). Slots are keyed, so every list showing the same question or review agrees.

/** How long the confirmation stays in sight before the card collapses (the collapse itself is CSS, see SettleSlot). */
export const CONFIRM_MS = 200;
/** Length of the collapse transition in SettleSlot: a card leaves the list only after it, so nothing below moves at once. */
export const COLLAPSE_MS = 200;
/**
 * A done entry stays hidden this long after `release` (card 82DC34E0): a list that still holds the old state (another view,
 * a refresh that was already running) must not show it again before its next reload drops it.
 */
export const HOLD_MS = 5_000;

export const settleKey = {
	question: (id: string) => `question:${id}`,
	review: (taskID: string) => `review:${taskID}`,
	need: (id: string) => `need:${id}`
};

/** The person asked the system for less motion: JS transitions (which CSS cannot shorten) then take no time. */
export const calm = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Duration for a Svelte transition: `ms`, or 0 with reduced motion. */
export const motionMs = (ms: number) => (calm() ? 0 : ms);

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const DIALOG_POLL_MS = 500;
const dialogOpen = () => typeof document !== 'undefined' && !!document.querySelector('[role="dialog"]');

/** A card on its way out. */
type Entry = { text: string; gone: boolean };

class Settle {
	#entries = $state<Record<string, Entry>>({});
	#collapsing = new Set<Promise<unknown>>();
	/** Entries that left their list, kept after `release`: the counters asked before still include them. */
	#counted = $state<Record<string, { at: number; project?: string }>>({});
	#onCounted = () => {};
	/** Answers and decisions on their way or confirmed: key → when the server confirmed (undefined: not yet). */
	#sent = new Map<string, number | undefined>();
	#onConfirmed = () => {};

	/** `listener` runs whenever `goneAfter` changes its answer. */
	onCounted(listener: () => void) {
		this.#onCounted = listener;
	}

	/** `listener` runs once the server has confirmed an answer or decision: counters asked from then on contain it. */
	onConfirmed(listener: () => void) {
		this.#onConfirmed = listener;
	}

	/**
	 * Whether counters asked at `since` (ms) may or may not contain an answer or decision, because one was on its way at
	 * that time or later. Taking it off such a number could count it twice (card 2ECC9F8C).
	 */
	answeredDuring(since: number): boolean {
		return [...this.#sent.values()].some((done) => done === undefined || done >= since);
	}

	/**
	 * Resolves once every card that was just done has collapsed (at once if none is on its way). A list that takes over a
	 * reload earlier removes such a card in one frame and the cards below jump.
	 */
	async collapsed(): Promise<void> {
		await Promise.all(this.#collapsing);
	}

	/** The confirmation shown over the first matching slot key, or null. */
	status(keys: readonly string[]): string | null {
		for (const k of keys) if (this.#entries[k]) return this.#entries[k].text;
		return null;
	}

	gone(keys: readonly string[]): boolean {
		return keys.some((k) => this.#entries[k]?.gone);
	}

	/**
	 * How many done entries whose key starts with `prefix` started after `since` (ms): a server counter asked before the tap
	 * still counts them (card 82DC34E0, "N warten auf dich" stayed on the old number until the next reload). Counted from the
	 * tap, not the collapse: a fast server (< CONFIRM_MS) already left the entry out of a counter asked in between.
	 */
	goneAfter(prefix: string, since: number): number {
		let n = 0;
		for (const [k, e] of Object.entries(this.#counted)) if (k.startsWith(prefix) && e.at > since) n++;
		return n;
	}

	/** The projects of the entries `goneAfter` counts, one per entry, for the counters per project. */
	goneProjects(prefix: string, since: number): string[] {
		return Object.entries(this.#counted).flatMap(([k, e]) => (e.project && k.startsWith(prefix) && e.at > since ? [e.project] : []));
	}

	/**
	 * Shows `text` over the slot at once, collapses it after `CONFIRM_MS` unless `request` already failed, and rolls back
	 * when it fails. The entry stays after success until `release`, so a slow reload never brings the card back.
	 */
	async run(key: string, text: string, request: () => Promise<boolean>, confirmMs = CONFIRM_MS, project?: string): Promise<boolean> {
		if (this.#entries[key]) return false;
		const at = Date.now();
		this.#entries[key] = { text, gone: false };
		let result: boolean | undefined;
		const counts = key.startsWith('question:') || key.startsWith('review:');
		if (counts) this.#sent.set(key, undefined);
		const pending = request().then((ok) => {
			result = ok;
			if (counts && ok) {
				this.#sent.set(key, Date.now());
				this.#onConfirmed();
			} else this.#sent.delete(key);
			return ok;
		});
		const collapsing = wait(confirmMs + COLLAPSE_MS);
		this.#collapsing.add(collapsing);
		void collapsing.then(() => this.#collapsing.delete(collapsing));
		await wait(confirmMs);
		if (result !== false && this.#entries[key]) {
			this.#entries[key] = { text, gone: true };
			this.#counted[key] = { at, project };
			this.#onCounted();
		}
		const ok = await pending;
		if (!ok) {
			this.forget(key);
			return false;
		}
		// The slot is collapsed: wait for the end of the transition before the caller drops the card from its list.
		await wait(COLLAPSE_MS);
		return true;
	}

	/**
	 * After the caller's list reloaded. A done (collapsed) entry stays hidden for `HOLD_MS`, so an older state elsewhere
	 * cannot bring it back for a moment; an entry that never collapsed shows again at once.
	 */
	release(key: string) {
		const entry = this.#entries[key];
		if (!entry?.gone) {
			delete this.#entries[key];
			return;
		}
		// Lists behind an open dialog do not reload (live refresh defers them until it closes, see liveRefresh `busy`): the hold
		// starts once no dialog is open, so closing the card window does not show the old list for a moment.
		const hold = () => {
			if (this.#entries[key] !== entry) return;
			if (dialogOpen()) setTimeout(hold, DIALOG_POLL_MS);
			else setTimeout(() => this.#entries[key] === entry && delete this.#entries[key], HOLD_MS);
		};
		hold();
	}

	/** Shows the entry again at once: a failed action, or a decision that was undone. */
	forget(key: string) {
		delete this.#entries[key];
		this.#sent.delete(key);
		if (!this.#counted[key]) return;
		delete this.#counted[key];
		this.#onCounted();
	}
}

export const settle = new Settle();

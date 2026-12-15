import { undoRemainingMs } from './reviewUndo.js';

/** One thing the person did that can still be taken back (card 0261A61C). */
export interface UndoEntry {
	id: number;
	/** Same key = same thing: a new offer replaces the old one, and the card's own bar can drop it (`review:<taskID>`). */
	key?: string;
	/** What happened, e.g. „Beantwortet: „Ja““; shown next to the "Rückgängig" button. */
	message: string;
	/** End of the window (ISO string from the server or computed). */
	until: string;
	/** The card window already carries its own bar for this action (review decision): no toast inside the card. */
	inline?: boolean;
	/** Takes the action back; true when it worked. A refusal shows its own notice and returns false. */
	run: () => Promise<boolean>;
}
export type UndoOffer = Omit<UndoEntry, 'id'>;

/**
 * The shared stack behind the "Rückgängig" toast and Cmd+Z / Ctrl+Z: the latest action sits on top, older ones stay
 * available until their own window ends. An entry whose undo failed stays, so the person can try again.
 */
class UndoStack {
	entries = $state<UndoEntry[]>([]);
	busy = $state(false);
	/** Ticks once a second so entries expire and countdowns repaint. */
	now = $state(Date.now());
	#next = 1;
	#listeners = new Set<() => void>();
	#timer: ReturnType<typeof setInterval> | undefined;

	/** The entry Cmd+Z would take back right now. */
	get current(): UndoEntry | null {
		return this.#alive().at(-1) ?? null;
	}

	#alive(): UndoEntry[] {
		return this.entries.filter((e) => undoRemainingMs(e.until, this.now) > 0);
	}

	offer(entry: UndoOffer): void {
		this.now = Date.now();
		if (undoRemainingMs(entry.until, this.now) <= 0) return;
		this.entries = [...this.#alive().filter((e) => e.key === undefined || e.key !== entry.key), { ...entry, id: this.#next++ }];
		this.#timer ??= setInterval(() => this.#tick(), 1000);
	}

	#tick(): void {
		this.now = Date.now();
		const alive = this.#alive();
		if (alive.length !== this.entries.length) this.entries = alive;
		if (alive.length === 0 && this.#timer) {
			clearInterval(this.#timer);
			this.#timer = undefined;
		}
	}

	/** Takes back the latest entry. A second call while one is running does nothing. */
	async undo(): Promise<boolean> {
		if (this.busy) return false;
		this.now = Date.now();
		const entry = this.current;
		if (!entry) return false;
		this.busy = true;
		try {
			const ok = await entry.run();
			if (ok) {
				this.entries = this.entries.filter((e) => e.id !== entry.id);
				for (const fn of this.#listeners) fn();
			}
			return ok;
		} finally {
			this.busy = false;
		}
	}

	/** Called after every successful undo: views that live-refresh only outside dialogs (the open card) reload at once. */
	onUndone(fn: () => void): () => void {
		this.#listeners.add(fn);
		return () => this.#listeners.delete(fn);
	}

	/** Drops an entry without running it (the action was undone elsewhere, e.g. by the card's own bar). */
	drop(key: string): void {
		this.entries = this.entries.filter((e) => e.key !== key);
	}

	clear(): void {
		this.entries = [];
		this.busy = false;
		if (this.#timer) clearInterval(this.#timer);
		this.#timer = undefined;
	}
}

export const undoStack = new UndoStack();

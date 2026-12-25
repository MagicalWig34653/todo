import { api } from './api.js';
import { forgetHandled, onWrite, withoutHandled } from './handled.js';
import type { ReadStamp } from './planning.js';
import { deviceViews, type ViewStore } from './viewStore.js';

export type { ViewStore };

/**
 * The one store for the last answer of each page (cards 0923C344, 2ECC9F8C): a page seen before is painted from it at once
 * and the fresh answer replaces what changed. What this account dealt with meanwhile is taken out on the way (`handled`), so
 * an old view never brings it back. Kept on the device per account, removed on sign-out and account switch.
 */
const views = new Map<string, unknown>();
/** Keys whose last state is the one from the device, not yet read again since the start. */
const fromDevice = new Set<string>();
let disk: { user: string; store: ViewStore } | null = null;
let pending: ReturnType<typeof setTimeout> | null = null;
const WRITE_DELAY_MS = 1_000;

// The device copy follows an own action at once: a reload right after it must not show what was answered.
onWrite(() => void flushViews());

/** Take this BEFORE the request whose answer is remembered: an answer from before an own change is not stored. */
export const viewStamp = (): number => api.writeStamp();
export const readStamp = (): ReadStamp => ({ at: Date.now(), writes: viewStamp() });

export function seenView<T>(key: string): T | undefined {
	const value = views.get(key);
	return value === undefined ? undefined : withoutHandled(value as T);
}
/** Whether this key was read since the app started. */
export const readSinceStart = (key: string): boolean => views.has(key) && !fromDevice.has(key);
export function rememberView(key: string, value: unknown, stamp: number): void {
	if (stamp !== viewStamp()) return;
	views.set(key, value);
	fromDevice.delete(key);
	scheduleWrite();
}
export function forgetView(key: string): void {
	views.delete(key);
	scheduleWrite();
}

/** Forgets what is in memory (account change); the device copy goes with `wipeViews` or the next `openViews`. */
export function forgetViews(): void {
	if (pending) clearTimeout(pending);
	pending = null;
	disk = null;
	views.clear();
	fromDevice.clear();
}

/** Loads the device copy of this account; a copy of another account is removed. */
export async function openViews(user: string, store: ViewStore = deviceViews): Promise<void> {
	const entries = await store.read(user);
	if (entries.length === 0) await store.clear();
	for (const [key, value] of entries) {
		if (views.has(key)) continue;
		views.set(key, value);
		fromDevice.add(key);
	}
	disk = { user, store };
}

export async function flushViews(): Promise<void> {
	if (pending) clearTimeout(pending);
	pending = null;
	// Plain copies: pages hand over reactive objects, which the device store cannot clone.
	if (disk) await disk.store.write(disk.user, JSON.parse(JSON.stringify([...views].map(([k, v]) => [k, withoutHandled(v)]))));
}

/** Sign-out: nothing of the account stays. */
export async function wipeViews(store: ViewStore = deviceViews): Promise<void> {
	forgetViews();
	forgetHandled();
	await store.clear();
}

function scheduleWrite(): void {
	if (disk && !pending) pending = setTimeout(() => void flushViews(), WRITE_DELAY_MS);
}

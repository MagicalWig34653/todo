import { api } from './api.js';

/**
 * The one store for the last answer of each sub page (card 0923C344): a page seen before is painted from it at once and
 * the fresh answer replaces it. Without it every visit emptied the page and waited a full round trip, the "Denksekunde".
 *
 * It must never play back old data (card 82DC34E0), so an answer is only returned while no own change was sent since it
 * was asked for, and not after MAX_AGE_MS. In memory only, emptied on sign-out and account switch (`workspace.reset`).
 */
export const MAX_AGE_MS = 10 * 60_000;

const views = new Map<string, { stamp: number; at: number; value: unknown }>();

/** Take this BEFORE the request whose answer is remembered, so a change sent meanwhile invalidates it. */
export const viewStamp = (): number => api.writeStamp();

export function seenView<T>(key: string): T | undefined {
	const hit = views.get(key);
	return hit && hit.stamp === viewStamp() && Date.now() - hit.at <= MAX_AGE_MS ? (hit.value as T) : undefined;
}
export const rememberView = (key: string, value: unknown, stamp: number): void => void views.set(key, { stamp, at: Date.now(), value });
export const forgetView = (key: string): void => void views.delete(key);
export const forgetViews = (): void => views.clear();

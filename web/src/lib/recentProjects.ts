import { readJSON, writeJSON } from './localPrefs.js';

/** Recently opened projects of this device, newest first ("Zuletzt" in the area "Projekte", UX concept §3). */
const KEY = 'todo.recentProjects';
export const RECENT_MAX = 5;

/** Moves `id` to the front, drops duplicates, keeps at most RECENT_MAX entries. */
export function pushRecent(list: string[], id: string): string[] {
	return [id, ...list.filter((x) => x !== id)].slice(0, RECENT_MAX);
}

export function readRecent(): string[] {
	const v = readJSON<unknown>(KEY, []);
	return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, RECENT_MAX) : [];
}

export function rememberRecent(id: string): void {
	writeJSON(KEY, pushRecent(readRecent(), id));
}

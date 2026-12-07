import { ApiError, api } from './api.js';

/**
 * Whether the person may read a card that a chat message points to (`#[Titel](task:id)`). Only a clear refusal (403/404) counts as
 * "no access"; a network error or a server hiccup keeps the chip as it is, so a flaky line never hides a card. One lookup per card.
 */
const known = new Map<string, Promise<boolean>>();
export function mayReadCard(taskID: string): Promise<boolean> {
	let hit = known.get(taskID.toLowerCase());
	if (!hit) {
		hit = api.getPlanning(taskID).then(
			() => true,
			(e: unknown) => !(e instanceof ApiError && (e.status === 403 || e.status === 404))
		);
		known.set(taskID.toLowerCase(), hit);
	}
	return hit;
}

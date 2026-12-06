import { api, type Attachment } from './api.js';

/**
 * The attachment list of a card, shared for a moment: a review with several variants asks for the same list once per tile
 * (card BE8064D1), so equal asks within a few seconds share one request. A failed request is not kept.
 */
const TTL_MS = 3000;
const cache = new Map<string, { at: number; list: Promise<Attachment[]> }>();

export function attachmentsOf(taskID: string): Promise<Attachment[]> {
	const hit = cache.get(taskID);
	if (hit && Date.now() - hit.at < TTL_MS) return hit.list;
	const list = api.listAttachments(taskID);
	cache.set(taskID, { at: Date.now(), list });
	list.catch(() => cache.delete(taskID));
	return list;
}

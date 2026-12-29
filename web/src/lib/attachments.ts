import type { AttachmentRole } from './api.js';

export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
export const ATTACHMENT_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'application/pdf'] as const;
export const ATTACHMENT_ROLES: AttachmentRole[] = ['reference', 'progress', 'result'];

export type AttachmentProblem = 'empty' | 'too_large' | 'name';

/** Media type to declare: a known type as it is, any other file as a plain download (card 2ED1127F). */
export const declaredType = (type: string): string =>
	(ATTACHMENT_TYPES as readonly string[]).includes(type) ? type : 'application/octet-stream';

/** Client-side precheck mirroring the contract; the server validates again (magic bytes, checksum). */
export function checkFile(file: { name: string; size: number; type: string }): AttachmentProblem | null {
	if (file.size < 1) return 'empty';
	if (file.size > MAX_ATTACHMENT_BYTES) return 'too_large';
	const bytes = new TextEncoder().encode(file.name).length;
	if (bytes < 1 || bytes > 200 || /[\x00-\x1f\x7f/\\]/.test(file.name)) return 'name';
	return null;
}

/** Lowercase SHA-256 hex digest, as required by `BeginAttachment.checksum`. */
export async function sha256Hex(data: Blob | ArrayBuffer): Promise<string> {
	const buffer = data instanceof Blob ? await data.arrayBuffer() : data;
	const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', buffer));
	return Array.from(digest, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function formatSize(bytes: number): string {
	if (bytes < 1024) return `${bytes} B`;
	if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1).replace('.', ',')} KB`;
	return `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} MB`;
}

export const isImage = (mediaType: string) => mediaType.startsWith('image/');

/**
 * Shortens a file name in the middle ("Anfang…Ende"), so the start, a revision suffix like -r2 and the extension stay
 * visible (card 6E62CE6E). Counts code points, so emoji are never split.
 */
export function middleTruncate(name: string, max: number): string {
	const chars = Array.from(name);
	if (chars.length <= max) return name;
	const budget = Math.max(max - 1, 2);
	const tail = Math.ceil(budget * 0.55);
	return chars.slice(0, budget - tail).join('') + '…' + chars.slice(chars.length - tail).join('');
}

/** Short names for one list: a name whose shortened form would equal another one's is shown in full. */
export function shortNames(names: string[], max: number): string[] {
	const short = names.map((n) => middleTruncate(n, max));
	const owners = new Map<string, Set<string>>();
	short.forEach((s, i) => owners.set(s, (owners.get(s) ?? new Set()).add(names[i])));
	return short.map((s, i) => ((owners.get(s)?.size ?? 0) > 1 ? names[i] : s));
}

/** Upload time as "05.12.2026, 10:14" (Berlin); empty for rows from before the column existed. */
export function formatUploadTime(iso: string | null | undefined): string {
	if (!iso) return '';
	const d = new Date(iso);
	if (Number.isNaN(d.getTime())) return '';
	return new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(d);
}

/**
 * The time once above a tile grid: "14.12., 18:10" (Berlin, with the year only when it is another one) when every file
 * shows the same minute, else empty and each tile keeps its own line.
 */
export function sharedUploadTime(files: readonly { createdAt?: string | null }[], now = new Date()): string {
	const full = formatUploadTime(files[0]?.createdAt);
	if (!full || files.some((f) => formatUploadTime(f.createdAt) !== full)) return '';
	const [day, month, year, time] = full.split(/[., ]+/);
	const current = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', year: 'numeric' }).format(now);
	return `${day}.${month}.${year === current ? '' : year}, ${time}`;
}

/**
 * Which tiles of a review show before "Alle … Dateien zeigen" (card 5E6CA66C): 'open' on every screen, 'wide' only from
 * 640 px screen width (not on a phone), 'folded' nowhere. A computer shows the first six files, a phone four places; what
 * is no picture (the concept PDF) always shows and takes one of the phone's places.
 */
export function tileSpots(files: readonly { mediaType: string }[]): ('open' | 'wide' | 'folded')[] {
	let places = 4 - files.filter((f) => !isImage(f.mediaType)).length;
	return files.map((f, i) => (!isImage(f.mediaType) || places-- > 0 ? 'open' : i < 6 ? 'wide' : 'folded'));
}

/** Valid files first, superseded ones apart (shown greyed out and folded); the order within each stays. */
export function splitSuperseded<T extends { supersededAt?: string | null }>(items: T[]): { current: T[]; superseded: T[] } {
	return { current: items.filter((a) => !a.supersededAt), superseded: items.filter((a) => !!a.supersededAt) };
}
/** Equal files (same checksum) once each, the first of a group in the given order (card BE8064D1). */
export function dedupeFiles<T extends { checksum?: string; id: string }>(files: readonly T[]): T[] {
	const seen = new Set<string>();
	return files.filter((f) => {
		const key = f.checksum || f.id;
		if (seen.has(key)) return false;
		seen.add(key);
		return true;
	});
}

/** What the in-app viewer needs of an attachment (a card attachment or one carried by a chat message). */
export type ViewedFile = { id: string; filename: string; mediaType: string };

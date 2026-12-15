/** Cmd+Z on a Mac, Ctrl+Z elsewhere; Shift (redo) and Alt are left alone. */
export function isUndoShortcut(e: Pick<KeyboardEvent, 'key' | 'metaKey' | 'ctrlKey' | 'shiftKey' | 'altKey'>, mac: boolean): boolean {
	if (e.shiftKey || e.altKey || e.key.toLowerCase() !== 'z') return false;
	return mac ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey;
}

const TEXT_INPUT_TYPES = new Set(['text', 'search', 'email', 'url', 'tel', 'password', 'number', 'date', 'datetime-local', 'time', 'month', 'week']);

/** Text entry keeps the browser's own undo: Cmd+Z there changes the text only. */
export function isEditableTarget(target: EventTarget | null): boolean {
	const el = target as (Partial<HTMLElement> & { type?: string }) | null;
	if (!el || typeof el.tagName !== 'string') return false;
	const tag = el.tagName.toUpperCase();
	if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
	if (tag === 'INPUT') return TEXT_INPUT_TYPES.has((el.type ?? 'text').toLowerCase());
	if (el.isContentEditable) return true;
	return el.getAttribute?.('role') === 'textbox' || !!el.closest?.('[contenteditable=""], [contenteditable="true"], [role="textbox"]');
}

export const isMac = (): boolean => typeof navigator !== 'undefined' && /Mac|iPhone|iPad|iPod/.test(navigator.platform || navigator.userAgent);

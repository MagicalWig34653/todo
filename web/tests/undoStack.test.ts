import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isEditableTarget, isUndoShortcut } from '../src/lib/undoKeys.js';
import { undoStack } from '../src/lib/undoStack.svelte.js';

// Card 0261A61C: one shared "Rückgängig" for every undoable action; Cmd+Z / Ctrl+Z takes back the latest one outside text fields.
describe('undo shortcut', () => {
	const key = (over: Partial<Parameters<typeof isUndoShortcut>[0]> = {}) => ({ key: 'z', metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, ...over });

	it('is Cmd+Z on a Mac and Ctrl+Z elsewhere, in either letter case', () => {
		expect(isUndoShortcut(key({ metaKey: true }), true)).toBe(true);
		expect(isUndoShortcut(key({ metaKey: true, key: 'Z' }), true)).toBe(true);
		expect(isUndoShortcut(key({ ctrlKey: true }), false)).toBe(true);
		expect(isUndoShortcut(key({ ctrlKey: true }), true)).toBe(false);
		expect(isUndoShortcut(key({ metaKey: true }), false)).toBe(false);
	});
	it('leaves Shift (redo), Alt and other keys alone', () => {
		expect(isUndoShortcut(key({ metaKey: true, shiftKey: true }), true)).toBe(false);
		expect(isUndoShortcut(key({ metaKey: true, altKey: true }), true)).toBe(false);
		expect(isUndoShortcut(key({ metaKey: true, key: 'y' }), true)).toBe(false);
		expect(isUndoShortcut(key(), true)).toBe(false);
	});
});

describe('editable targets keep the browser undo', () => {
	const el = (tagName: string, extra: Record<string, unknown> = {}) => ({ tagName, isContentEditable: false, getAttribute: () => null, closest: () => null, ...extra });
	it('recognises text fields, selects and rich text', () => {
		expect(isEditableTarget(el('INPUT', { type: 'text' }) as unknown as EventTarget)).toBe(true);
		expect(isEditableTarget(el('TEXTAREA') as unknown as EventTarget)).toBe(true);
		expect(isEditableTarget(el('SELECT') as unknown as EventTarget)).toBe(true);
		expect(isEditableTarget(el('DIV', { isContentEditable: true }) as unknown as EventTarget)).toBe(true);
		expect(isEditableTarget(el('DIV', { getAttribute: (n: string) => (n === 'role' ? 'textbox' : null) }) as unknown as EventTarget)).toBe(true);
	});
	it('does not treat buttons, checkboxes or the page as text entry', () => {
		expect(isEditableTarget(el('BUTTON') as unknown as EventTarget)).toBe(false);
		expect(isEditableTarget(el('INPUT', { type: 'checkbox' }) as unknown as EventTarget)).toBe(false);
		expect(isEditableTarget(el('BODY') as unknown as EventTarget)).toBe(false);
		expect(isEditableTarget(null)).toBe(false);
	});
});

describe('undo stack', () => {
	beforeEach(() => {
		vi.useFakeTimers();
		vi.setSystemTime(new Date('2026-12-15T12:00:00Z'));
		undoStack.clear();
	});
	afterEach(() => vi.useRealTimers());

	const inSeconds = (s: number) => new Date(Date.now() + s * 1000).toISOString();

	it('offers an entry until its window ends', () => {
		undoStack.offer({ message: 'Beantwortet', until: inSeconds(30), run: async () => true });
		expect(undoStack.current?.message).toBe('Beantwortet');
		vi.advanceTimersByTime(31_000);
		expect(undoStack.current).toBeNull();
	});
	it('ignores an offer whose window is already over', () => {
		undoStack.offer({ message: 'Zu spät', until: inSeconds(-1), run: async () => true });
		expect(undoStack.current).toBeNull();
	});
	it('takes back the latest entry first and then the one before it', async () => {
		const order: string[] = [];
		undoStack.offer({ message: 'A', until: inSeconds(30), run: async () => (order.push('A'), true) });
		undoStack.offer({ message: 'B', until: inSeconds(30), run: async () => (order.push('B'), true) });
		expect(undoStack.current?.message).toBe('B');
		expect(await undoStack.undo()).toBe(true);
		expect(undoStack.current?.message).toBe('A');
		expect(await undoStack.undo()).toBe(true);
		expect(order).toEqual(['B', 'A']);
		expect(undoStack.current).toBeNull();
		expect(await undoStack.undo()).toBe(false);
	});
	it('keeps the entry when taking it back fails, so the person can try again', async () => {
		let ok = false;
		undoStack.offer({ message: 'Verschoben', until: inSeconds(30), run: async () => ok });
		expect(await undoStack.undo()).toBe(false);
		expect(undoStack.current?.message).toBe('Verschoben');
		ok = true;
		expect(await undoStack.undo()).toBe(true);
		expect(undoStack.current).toBeNull();
	});
	it('runs one undo at a time (a second Cmd+Z during a slow request does nothing)', async () => {
		let release!: () => void;
		const run = vi.fn(() => new Promise<boolean>((r) => (release = () => r(true))));
		undoStack.offer({ message: 'A', until: inSeconds(30), run });
		const first = undoStack.undo();
		expect(undoStack.busy).toBe(true);
		expect(await undoStack.undo()).toBe(false);
		release();
		expect(await first).toBe(true);
		expect(run).toHaveBeenCalledTimes(1);
		expect(undoStack.busy).toBe(false);
	});
	it('tells listeners after a successful undo only (an open card reloads at once)', async () => {
		const seen = vi.fn();
		const off = undoStack.onUndone(seen);
		let ok = false;
		undoStack.offer({ message: 'A', until: inSeconds(30), run: async () => ok });
		await undoStack.undo();
		expect(seen).not.toHaveBeenCalled();
		ok = true;
		await undoStack.undo();
		expect(seen).toHaveBeenCalledTimes(1);
		off();
	});
	it('hides inline entries from the toast but still takes them back with the shortcut', async () => {
		undoStack.offer({ message: 'Review', until: inSeconds(30), inline: true, run: async () => true });
		expect(undoStack.current?.inline).toBe(true);
		expect(await undoStack.undo()).toBe(true);
	});
});

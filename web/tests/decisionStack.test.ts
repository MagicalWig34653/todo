import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DecisionHolds, HOLD_MS, keyAction, orderStack, swipeAction, yesNo, type StackRef } from '../src/lib/decisionStack.js';

const ref = (id: string, minute: number): StackRef => ({ id, createdAt: `2026-12-26T10:${String(minute).padStart(2, '0')}:00Z` });

describe('order of the stack (card 8D7100AF)', () => {
	const all = [ref('old', 1), ref('new', 30), ref('mid', 10)];
	it('shows the newest first', () => {
		expect(orderStack(all, [], null)).toEqual(['new', 'mid', 'old']);
	});
	it('puts "Später" behind everything, in the order it was postponed, without changing the entries', () => {
		expect(orderStack(all, ['new'], null)).toEqual(['mid', 'old', 'new']);
		expect(orderStack(all, ['new', 'mid'], null)).toEqual(['old', 'new', 'mid']);
		expect(all.map((e) => e.id)).toEqual(['old', 'new', 'mid']);
	});
	it('brings the card that was taken back to the front', () => {
		expect(orderStack(all, [], 'old')).toEqual(['old', 'new', 'mid']);
	});
	it('ignores a front card that is gone', () => {
		expect(orderStack(all, [], 'gone')).toEqual(['new', 'mid', 'old']);
	});
	it('keeps the given order at equal times and puts entries without a time last', () => {
		expect(orderStack([ref('a', 1), ref('b', 1), { id: 'z', createdAt: null }], [], null)).toEqual(['a', 'b', 'z']);
	});
});

describe('what "Ja" and "Nein" mean', () => {
	const base = { kind: 'question', tapOnly: false, options: [] as string[], variants: null };
	it('exists for a review without variants', () => {
		expect(yesNo({ ...base, kind: 'review' })).toEqual({ yes: 'accept', no: 'changes' });
	});
	it('exists for a question answered with Ja and Nein, sending the offered words', () => {
		expect(yesNo({ ...base, options: ['Ja, gleich', 'Nein'] })).toEqual({ yes: 'Ja, gleich', no: 'Nein' });
	});
	it('does not exist for other choices, variants, plans, free text or upload, deletion and cost', () => {
		expect(yesNo({ ...base, options: ['Blau', 'Grün'] })).toBeNull();
		expect(yesNo({ ...base, options: ['Ja', 'Nein', 'Später'] })).toBeNull();
		expect(yesNo({ ...base, options: [] })).toBeNull();
		expect(yesNo({ ...base, options: ['Nein', 'Ja'] })).toBeNull();
		expect(yesNo({ ...base, options: ['Januar', 'Nie'] })).toBeNull();
		expect(yesNo({ ...base, kind: 'review', variants: [{ id: 'a', label: 'A' }] })).toBeNull();
		expect(yesNo({ ...base, kind: 'plan' })).toBeNull();
		expect(yesNo({ ...base, kind: 'review', tapOnly: true })).toBeNull();
		expect(yesNo({ ...base, options: ['Ja', 'Nein'], tapOnly: true })).toBeNull();
	});
});

describe('swipe', () => {
	it('reads right as Ja, left as Nein, down as Später and a short move as nothing', () => {
		expect(swipeAction(120, 5)).toBe('yes');
		expect(swipeAction(-120, 5)).toBe('no');
		expect(swipeAction(10, 120)).toBe('later');
		expect(swipeAction(10, -120)).toBeNull();
		expect(swipeAction(40, 10)).toBeNull();
	});
});

describe('keys', () => {
	const key = (k: string, mods: Partial<KeyboardEvent> = {}) => ({ key: k, metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, ...mods }) as KeyboardEvent;
	it('has one letter per action and digits for choices', () => {
		expect(keyAction(key('j'), true)).toBe('yes');
		expect(keyAction(key('n'), true)).toBe('no');
		expect(keyAction(key('s'), true)).toBe('later');
		expect(keyAction(key('a'), true)).toBe('reply');
		expect(keyAction(key('z'), true)).toBe('undo');
		expect(keyAction(key('2'), true)).toEqual({ choose: 1 });
	});
	it('takes Cmd+Z and Ctrl+Z as undo and leaves other shortcuts alone', () => {
		expect(keyAction(key('z', { metaKey: true }), false)).toBe('undo');
		expect(keyAction(key('z', { ctrlKey: true }), false)).toBe('undo');
		expect(keyAction(key('z', { metaKey: true, shiftKey: true }), true)).toBeNull();
		expect(keyAction(key('n', { metaKey: true }), true)).toBeNull();
		expect(keyAction(key('j', { altKey: true }), true)).toBeNull();
	});
	it('leaves the arrows to scrolling unless the focus is in the stack', () => {
		expect(keyAction(key('ArrowDown'), false)).toBeNull();
		expect(keyAction(key('ArrowDown'), true)).toBe('later');
		expect(keyAction(key('ArrowRight'), true)).toBe('yes');
		expect(keyAction(key('ArrowLeft'), true)).toBe('no');
	});
});

describe('held decisions', () => {
	beforeEach(() => vi.useFakeTimers());
	afterEach(() => vi.useRealTimers());

	it('sends after the waiting time and not before', async () => {
		const send = vi.fn().mockResolvedValue(true);
		const holds = new DecisionHolds();
		holds.hold('a', send);
		await vi.advanceTimersByTimeAsync(HOLD_MS - 1);
		expect(send).not.toHaveBeenCalled();
		await vi.advanceTimersByTimeAsync(1);
		expect(send).toHaveBeenCalledTimes(1);
		expect(send).toHaveBeenCalledWith(false);
	});
	it('never sends what was taken back', async () => {
		const send = vi.fn();
		const holds = new DecisionHolds();
		holds.hold('a', send);
		expect(holds.undo('a')).toBe(true);
		await vi.advanceTimersByTimeAsync(HOLD_MS * 2);
		expect(send).not.toHaveBeenCalled();
		expect(holds.undo('a')).toBe(false);
	});
	it('sends everything at once when the view is left, marked as leaving, and only once', async () => {
		const a = vi.fn();
		const b = vi.fn();
		const holds = new DecisionHolds();
		holds.hold('a', a);
		holds.hold('b', b);
		holds.flush(true);
		expect(a).toHaveBeenCalledWith(true);
		expect(b).toHaveBeenCalledWith(true);
		await vi.advanceTimersByTimeAsync(HOLD_MS * 2);
		expect(a).toHaveBeenCalledTimes(1);
		expect(holds.undo('a')).toBe(false);
	});
});

// The dates on the wire carry whole seconds only; the server sorted with more, so its order decides a tie.
describe('orderStack with equal times', () => {
	it('keeps the order in which the server sent the cards', () => {
		const at = '2026-12-26T10:00:00Z';
		expect(orderStack([{ id: 'question:b', createdAt: at }, { id: 'review:a', createdAt: at }], [], null)).toEqual(['question:b', 'review:a']);
	});
});

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Card 2ECC9F8C: a card read ahead by pointing may be older than the click (deleted meanwhile), one started by the
// press itself is the click's own answer.
describe('reading a card ahead', () => {
	const listeners = new Map<string, () => void>();
	const node = { addEventListener: (type: string, fn: () => void) => void listeners.set(type, fn), removeEventListener: () => undefined } as unknown as Element;
	beforeEach(() => {
		vi.useFakeTimers({ now: 1000 });
		vi.resetModules();
		vi.doMock('../src/lib/api', async () => {
			const real = await vi.importActual<typeof import('../src/lib/api')>('../src/lib/api');
			return { ...real, api: { writeStamp: () => 0, taskContext: () => new Promise(() => undefined), listAttachments: () => new Promise(() => undefined) } };
		});
	});
	afterEach(() => vi.useRealTimers());
	const card = { type: 'task', id: 't1' } as const;

	it('marks a read from pointing as older than the press', async () => {
		const { prefetchTask, readingAhead } = await import('../src/lib/cardData');
		prefetchTask('t1')(node);
		listeners.get('pointerenter')!();
		vi.advanceTimersByTime(150);
		vi.advanceTimersByTime(10);
		listeners.get('pointerdown')!();
		expect(readingAhead(card)?.old).toBe(true);
	});

	it('takes the read started by the press as the answer of the click', async () => {
		const { prefetchTask, readingAhead } = await import('../src/lib/cardData');
		prefetchTask('t1')(node);
		listeners.get('pointerdown')!();
		expect(readingAhead(card)?.old).toBe(false);
	});
});

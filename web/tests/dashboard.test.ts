import { describe, expect, it } from 'vitest';
import { t } from '../src/lib/i18n/index.js';
import { DEFAULT_LAYOUT, doneTasksKey, mergeLayout, moveWidget, resizeWidget, toggleWidget } from '../src/lib/dashboard.js';

const ids = (layout: { id: string }[]) => layout.map((w) => w.id);

describe('dashboard layout', () => {
	it('falls back to the default order without a stored layout; the greeting is not a movable widget', () => {
		expect(ids(mergeLayout(undefined))).toEqual(['openTasks', 'projects', 'utilization', 'flow', 'dueThisWeek', 'activity', 'nextDone']);
		expect(mergeLayout(null)).toEqual(DEFAULT_LAYOUT);
	});

	it('keeps the stored order, size and visibility, drops unknown ids and appends new widgets at the end', () => {
		const merged = mergeLayout([
			{ id: 'greeting', visible: true, size: 'large' },
			{ id: 'activity', visible: false, size: 'medium' },
			{ id: 'somethingElse', visible: true, size: 'small' },
			{ id: 'flow', visible: true, size: 'large' }
		]);
		expect(ids(merged)).toEqual(['activity', 'flow', 'openTasks', 'projects', 'utilization', 'dueThisWeek', 'nextDone']);
		expect(merged[0]).toEqual({ id: 'activity', visible: false, size: 'medium' });
	});

	it('moves, resizes and hides without touching the other widgets', () => {
		const start = mergeLayout(undefined);
		expect(ids(moveWidget(start, 'projects', -1)).slice(0, 2)).toEqual(['projects', 'openTasks']);
		expect(moveWidget(start, 'openTasks', -1)).toEqual(start);
		expect(moveWidget(start, 'nextDone', 1)).toEqual(start);
		expect(resizeWidget(start, 'openTasks', 'large').find((w) => w.id === 'openTasks')?.size).toBe('large');
		const hidden = toggleWidget(start, 'flow');
		expect(hidden.find((w) => w.id === 'flow')?.visible).toBe(false);
		expect(toggleWidget(hidden, 'flow')).toEqual(start);
	});
});

describe('next milestone wording', () => {
	it('names a single task in the singular', () => {
		expect(t(doneTasksKey(1), { done: 0, total: 1 })).toBe('0 von 1 Aufgabe erledigt');
		expect(t(doneTasksKey(3), { done: 2, total: 3 })).toBe('2 von 3 Aufgaben erledigt');
	});
});

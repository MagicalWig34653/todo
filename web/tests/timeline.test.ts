import { describe, expect, it } from 'vitest';
import {
	addDays, barOf, chartStart, dayDiff, DAY_PX, extraMilestones, STEP_DAYS, ZOOMS, groupRows, parseView, progressOf, shareOf, shiftInstant, ticks, viewQuery, weekStart, windowOf, restOf, spanOf, stateOf,
	type TimelineMilestone, type TimelineRow
} from '../src/lib/timeline';

const row = (taskID: string, patch: Partial<TimelineRow> = {}): TimelineRow => ({
	taskID, projectID: 'p1', title: taskID, status: 'open', version: 1, plannedAllDay: false, progress: { percent: 0, source: 'none', subtasksDone: 0, subtasksTotal: 0, criteriaDone: 0, criteriaTotal: 0 },
	milestoneIDs: [], blocked: false, canEdit: true, conflicts: [], ...patch
});

describe('calendar days', () => {
	it('adds and subtracts whole days across months, years and the clock change', () => {
		expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
		expect(addDays('2026-10-25', 1)).toBe('2026-10-26');
		expect(addDays('2027-03-01', -1)).toBe('2027-02-28');
		expect(dayDiff('2026-10-20', '2026-11-03')).toBe(14);
	});
	it('finds the Monday of a week', () => {
		expect(weekStart('2026-12-25')).toBe('2026-12-21');
		expect(weekStart('2026-12-21')).toBe('2026-12-21');
		expect(weekStart('2026-12-27')).toBe('2026-12-21');
	});
	it('keeps the Berlin wall clock when a due date moves over the clock change', () => {
		// 2027-03-27 09:00 CET -> 2027-03-28 09:00 CEST
		expect(shiftInstant('2027-03-27T08:00:00Z', 1)).toBe('2027-03-28T07:00:00.000Z');
	});
});

describe('window and axis', () => {
	it('starts on a Monday, one week before today on the chart and in the current week on the phone', () => {
		expect(windowOf('week', '2026-12-25', false)).toEqual({ from: '2026-12-14', to: '2027-03-08', days: 84 });
		expect(windowOf('week', '2026-12-25', true)).toEqual({ from: '2026-12-21', to: '2027-01-18', days: 28 });
		expect(windowOf('month', '2026-12-25', false).days).toBeLessThanOrEqual(400);
		expect(windowOf('day', '2026-12-25', true).days).toBe(7);
	});
	it('labels weeks for day and week zoom and months for the month zoom', () => {
		expect(ticks('week', '2026-12-21', 14).map((t) => [t.offset, t.label])).toEqual([[0, '21.12.'], [7, '28.12.']]);
		expect(ticks('month', '2026-12-14', 60).map((t) => t.label)).toEqual(['Jan 27', 'Feb 27']);
		expect(ticks('day', '2026-12-21', 3).map((t) => t.label)).toEqual(['Mo 21.', 'Di 22.', 'Mi 23.']);
	});
});

describe('bars', () => {
	const from = '2026-12-21';
	it('covers start to end inclusive', () => {
		expect(barOf(row('a', { start: '2026-12-22', end: '2026-12-24' }), from, 28)).toEqual({ kind: 'bar', offset: 1, length: 3, cutStart: false, cutEnd: false });
	});
	it('is a point with only a due date and an open bar with only a start', () => {
		expect(barOf(row('a', { end: '2026-12-23' }), from, 28)).toMatchObject({ kind: 'point', offset: 2, length: 1 });
		expect(barOf(row('a', { start: '2026-12-23' }), from, 28)).toMatchObject({ kind: 'open', offset: 2, length: 26 });
	});
	it('runs from end to start when the start lies after the due date', () => {
		expect(barOf(row('a', { start: '2026-12-26', end: '2026-12-23' }), from, 28)).toMatchObject({ kind: 'bar', offset: 2, length: 4 });
	});
	it('is cut at the window edges and missing outside of it', () => {
		expect(barOf(row('a', { start: '2026-12-01', end: '2027-03-01' }), from, 28)).toEqual({ kind: 'bar', offset: 0, length: 28, cutStart: true, cutEnd: true });
		expect(barOf(row('a', { start: '2026-12-01', end: '2026-12-02' }), from, 28)).toBeNull();
		expect(barOf(row('a'), from, 28)).toBeNull();
	});
	it('shows progress only when the server knows one', () => {
		expect(progressOf(row('a'))).toBeNull();
		expect(progressOf(row('a', { progress: { percent: 80, source: 'agent', subtasksDone: 0, subtasksTotal: 0, criteriaDone: 0, criteriaTotal: 0 } }))).toBe(80);
	});
});

describe('bars from the real work (card 7DEEAC43)', () => {
	const from = '2026-12-21', today = '2026-12-27';
	it('draws a finished card from its history, not from its plan', () => {
		const done = row('a', { status: 'done', workStart: '2026-12-22', workEnd: '2026-12-24', start: '2027-01-05', end: '2027-01-09' });
		expect(spanOf(done, today)).toEqual({ start: '2026-12-22', end: '2026-12-24' });
		expect(barOf(done, from, 28, today)).toEqual({ kind: 'bar', offset: 1, length: 3, cutStart: false, cutEnd: false });
		expect(stateOf(done)).toBe('done');
		expect(restOf(done, from, 28, today)).toBeNull();
	});
	it('fills only a running card by its share: reported progress on a planned card is not work done', () => {
		const progress = { percent: 80, source: 'agent', subtasksDone: 0, subtasksTotal: 0, criteriaDone: 0, criteriaTotal: 0 } as const;
		expect(shareOf(row('p', { progress }))).toBeNull();
		expect(shareOf(row('r', { status: 'in_progress', workStart: '2026-12-23', progress }))).toBe(80);
		expect(shareOf(row('d', { status: 'done', workStart: '2026-12-23', workEnd: '2026-12-24', progress }))).toBeNull();
	});
	it('draws a running card until today, also when it has no date at all', () => {
		const running = row('a', { status: 'in_progress', workStart: '2026-12-23' });
		expect(barOf(running, from, 28, today)).toMatchObject({ kind: 'bar', offset: 2, length: 5 });
		expect(stateOf(running)).toBe('running');
		expect(restOf(running, from, 28, today)).toBeNull();
	});
	it('keeps the planned rest of a running card as its own piece behind the work', () => {
		const running = row('a', { status: 'in_progress', workStart: '2026-12-23', end: '2026-12-30' });
		expect(barOf(running, from, 28, today)).toMatchObject({ offset: 2, length: 5 });
		expect(restOf(running, from, 28, today)).toEqual({ kind: 'bar', offset: 7, length: 3, cutStart: false, cutEnd: false });
		// A window after the work still shows the plan.
		expect(barOf(running, '2026-12-28', 28, today)).toBeNull();
		expect(restOf(running, '2026-12-28', 28, today)).toMatchObject({ offset: 0, length: 3 });
	});
	it('calls a card without history planned and leaves its plan as it is', () => {
		const planned = row('a', { start: '2026-12-28', end: '2026-12-30' });
		expect(stateOf(planned)).toBe('planned');
		expect(spanOf(planned, today)).toEqual({ start: '2026-12-28', end: '2026-12-30' });
		expect(stateOf(row('b', { status: 'done', end: '2026-12-22' }))).toBe('done');
	});
});

describe('groups', () => {
	const milestones: TimelineMilestone[] = [
		{ id: 'm1', projectID: 'p1', title: 'Version 2.0', dueAt: '2027-01-08T11:00:00Z', taskIDs: ['a'], canEdit: true },
		{ id: 'm2', projectID: 'p2', title: 'Version 2.1', dueAt: '2027-01-15T11:00:00Z', taskIDs: ['b'], canEdit: true },
		{ id: 'm3', projectID: 'p1', title: 'Far away', dueAt: '2028-01-01T11:00:00Z', taskIDs: ['z'], canEdit: true }
	];
	const rows = [row('b', { projectID: 'p2', milestoneIDs: ['m2'] }), row('a', { milestoneIDs: ['m1', 'm2'] }), row('c')];
	const names = { p1: 'Garden', p2: 'Kitchen' };
	it('groups by the earliest milestone, in milestone order, the rest last', () => {
		const groups = groupRows('milestone', rows, milestones, names, '2026-12-21', '2027-01-18');
		expect(groups.map((g) => [g.id, g.rows.map((r) => r.taskID)])).toEqual([['m1', ['a']], ['m2', ['b']], ['none', ['c']]]);
		expect(groups[0].marks).toEqual([{ id: 'm1', title: 'Version 2.0', day: '2027-01-08' }]);
	});
	it('groups by project name and puts the milestones of the project on its line', () => {
		const groups = groupRows('project', rows, milestones, names, '2026-12-21', '2027-01-18');
		expect(groups.map((g) => g.title)).toEqual(['Garden', 'Kitchen']);
		expect(groups[0].marks.map((m) => m.id)).toEqual(['m1']);
	});
});

describe('address', () => {
	it('keeps only what differs from the default', () => {
		expect(viewQuery({ zoom: 'week', group: 'milestone' })).toBe('');
		expect(viewQuery({ zoom: 'day', group: 'project', project: 'P-123456789' })).toBe('zoom=day&group=project&project=P-123456789');
		expect(parseView('zoom=nonsense&group=project&team=x')).toEqual({ zoom: 'week', group: 'project' });
		expect(parseView('projectGroup=G-123456789')).toEqual({ zoom: 'week', group: 'milestone', projectGroup: 'G-123456789' });
	});
});

describe('earlier and later on the chart', () => {
	const firstDay = (zoom: (typeof ZOOMS)[number], anchor: string) => {
		const w = windowOf(zoom, anchor, false);
		return addDays(w.from, chartStart(zoom, w.from, w.days, anchor));
	};
	it('moves the first visible day with every single step, whatever the weekday', () => {
		for (const zoom of ZOOMS) {
			for (let i = 0; i < 70; i++) {
				const anchor = addDays('2026-12-01', i);
				expect(firstDay(zoom, addDays(anchor, -STEP_DAYS[zoom])) < firstDay(zoom, anchor), `${zoom} earlier ${anchor}`).toBe(true);
				expect(firstDay(zoom, addDays(anchor, STEP_DAYS[zoom])) > firstDay(zoom, anchor), `${zoom} later ${anchor}`).toBe(true);
			}
		}
	});
	it('starts at most a month before the day asked for and never after it', () => {
		for (const zoom of ZOOMS) {
			const day = firstDay(zoom, '2026-12-25');
			expect(day <= '2026-12-25').toBe(true);
			expect(dayDiff(day, '2026-12-25') * DAY_PX[zoom]).toBeLessThanOrEqual(400);
		}
	});
});

describe('a card in several milestones', () => {
	const milestones: TimelineMilestone[] = ['a', 'b', 'c'].map((id) => ({ id, projectID: 'p1', title: id.toUpperCase(), taskIDs: ['t'], canEdit: true }));
	const card = row('t', { milestoneIDs: ['c', 'a', 'unknown'] });
	it('names the ones it is not grouped under; grouped by project all of them', () => {
		expect(extraMilestones('milestone', card, milestones)).toEqual(['C']);
		expect(extraMilestones('project', card, milestones)).toEqual(['A', 'C']);
	});
});

import { t } from '#lib/i18n/index.js';
import { longDay, progressOf, shortDay, stateOf, type TimelineRow } from '#lib/timeline.js';

/** The conflict of a row in words; the latest one first, a merely open prerequisite last. */
export function conflictText(row: TimelineRow): string {
	if (row.status === 'done') return '';
	const late = row.conflicts.filter((c) => c.lateDays !== undefined).sort((a, b) => b.lateDays! - a.lateDays!)[0];
	if (!late) return row.conflicts.some((c) => c.kind === 'prerequisite_open') ? t('timeline.conflict.waiting') : '';
	const days = late.lateDays === 1 ? t('timeline.day') : t('timeline.days', { count: late.lateDays! });
	return t(late.kind === 'after_due' ? 'timeline.conflict.afterDue' : 'timeline.conflict.later', { days });
}

/** The same in a few words, for the narrow name column of the chart; the detail has the reason. */
export function shortConflictText(row: TimelineRow): string {
	if (row.status === 'done') return '';
	const late = Math.max(0, ...row.conflicts.map((c) => c.lateDays ?? 0));
	if (late) return t('timeline.conflict.short', { days: late === 1 ? t('timeline.day') : t('timeline.days', { count: late }) });
	return row.conflicts.some((c) => c.kind === 'prerequisite_open') ? t('timeline.conflict.waitingShort') : '';
}

/** One or two words on where the card stands, shown beside its name. */
export function statusText(row: TimelineRow, today: string): string {
	const state = stateOf(row);
	if (state === 'done') return t('timeline.state.done');
	if (state === 'running') {
		if (row.status === 'in_review') return t('timeline.state.review');
		const progress = progressOf(row);
		return progress ? t('timeline.percent', { percent: progress }) : t('timeline.state.running');
	}
	const progress = progressOf(row);
	if (progress) return t('timeline.percent', { percent: progress });
	if (row.start) return row.start > today ? t('timeline.state.from', { day: shortDay(row.start) }) : '';
	return row.end ? t('timeline.state.due', { day: shortDay(row.end) }) : '';
}

/** Start and due date of a row in words; for worked cards the real days, then the due date. */
export function datesText(row: TimelineRow): string {
	if (row.workStart) {
		const work = row.workEnd
			? t(row.status === 'done' ? 'timeline.dates.worked' : 'timeline.dates.handedOver', { start: longDay(row.workStart), end: longDay(row.workEnd) })
			: t('timeline.dates.running', { start: longDay(row.workStart) });
		return row.dueAt && row.end ? `${work}, ${t('timeline.dates.due', { end: longDay(row.end) })}` : work;
	}
	if (row.start && row.end) return t('timeline.dates.both', { start: longDay(row.start), end: longDay(row.end) });
	if (row.end) return t('timeline.dates.due', { end: longDay(row.end) });
	return row.start ? t('timeline.dates.start', { start: longDay(row.start) }) : '';
}

/** Text version of a row for screen readers. */
export function rowText(row: TimelineRow): string {
	const progress = progressOf(row);
	return [row.title, datesText(row), progress === null ? '' : t('timeline.percent', { percent: progress }), conflictText(row), row.status === 'done' && !row.workStart ? t('timeline.done') : '']
		.filter(Boolean)
		.join(', ');
}

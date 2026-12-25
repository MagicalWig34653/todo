import { t } from '#lib/i18n/index.js';
import { longDay, progressOf, type TimelineRow } from '#lib/timeline.js';

/** The conflict of a row in words; the latest one first, a merely open prerequisite last. */
export function conflictText(row: TimelineRow): string {
	const late = row.conflicts.filter((c) => c.lateDays !== undefined).sort((a, b) => b.lateDays! - a.lateDays!)[0];
	if (!late) return row.conflicts.some((c) => c.kind === 'prerequisite_open') ? t('timeline.conflict.waiting') : '';
	const days = late.lateDays === 1 ? t('timeline.day') : t('timeline.days', { count: late.lateDays! });
	return t(late.kind === 'after_due' ? 'timeline.conflict.afterDue' : 'timeline.conflict.later', { days });
}

/** The same in a few words, for the narrow name column of the chart; the detail has the reason. */
export function shortConflictText(row: TimelineRow): string {
	const late = Math.max(0, ...row.conflicts.map((c) => c.lateDays ?? 0));
	if (late) return t('timeline.conflict.short', { days: late === 1 ? t('timeline.day') : t('timeline.days', { count: late }) });
	return row.conflicts.some((c) => c.kind === 'prerequisite_open') ? t('timeline.conflict.waitingShort') : '';
}

/** Start and due date of a row in words. */
export function datesText(row: TimelineRow): string {
	if (row.start && row.end) return t('timeline.dates.both', { start: longDay(row.start), end: longDay(row.end) });
	if (row.end) return t('timeline.dates.due', { end: longDay(row.end) });
	return row.start ? t('timeline.dates.start', { start: longDay(row.start) }) : '';
}

/** Text version of a row for screen readers. */
export function rowText(row: TimelineRow): string {
	const progress = progressOf(row);
	return [row.title, datesText(row), progress === null ? '' : t('timeline.percent', { percent: progress }), conflictText(row), row.status === 'done' ? t('timeline.done') : '']
		.filter(Boolean)
		.join(', ');
}

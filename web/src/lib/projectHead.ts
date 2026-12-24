import { t } from './i18n/index.js';
import type { Mark } from './sidebarAttention.js';

/** "13 von 20 Aufgaben erledigt" above the project name; nothing for a project without tasks. */
export function doneSummary(tasks: readonly { status: string }[], hiddenDone = 0): string {
	const total = tasks.length + hiddenDone;
	if (total === 0) return '';
	const done = tasks.filter((x) => x.status === 'done').length + hiddenDone;
	return t(total === 1 ? 'project.head.doneOne' : 'project.head.done', { done, total });
}

/** What in this project waits for the person, from the same numbers as the mark in the sidebar. */
export function waitingForYou(mark: Mark | undefined, canAnswer = true): string {
	const count = canAnswer ? (mark?.count ?? 0) : 0;
	if (!mark || count === 0) return '';
	const questions = count - mark.reviews - (mark.deploys ?? 0);
	if (questions === count) return t(count === 1 ? 'project.head.questionOne' : 'project.head.questions', { count });
	if (mark.reviews === count) return t(count === 1 ? 'project.head.reviewOne' : 'project.head.reviews', { count });
	return t(count === 1 ? 'project.head.thingOne' : 'project.head.things', { count });
}

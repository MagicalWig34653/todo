import { api, type Question } from './api.js';
import { t } from './i18n/index.js';
import { liveRefresh } from './liveRefresh.js';
import { attempt } from './notice.svelte.js';
import { undoStack } from './undoStack.svelte.js';

/** Review decision: the card window shows its own bar (`inline`), the toast covers everything outside it. */
export function offerReviewUndo(taskID: string, until: string | null | undefined, message: string | null): void {
	if (!until) return;
	undoStack.offer({
		key: `review:${taskID}`,
		message: message ?? t('cc.review.decided'),
		until,
		inline: true,
		run: async () => {
			const ok = await attempt(() => api.undoReviewDecision(taskID));
			liveRefresh.poke();
			return ok;
		}
	});
}

/** Answered question: takes the answer back, the question is open again and the waiting agent sees it. */
export function offerQuestionUndo(answered: Pick<Question, 'id' | 'undoUntil'>, answer: string): void {
	if (!answered.undoUntil) return;
	undoStack.offer({
		key: `question:${answered.id}`,
		message: t('settle.answered', { answer }),
		until: answered.undoUntil,
		run: async () => {
			const ok = await attempt(() => api.undoQuestionAnswer(answered.id));
			liveRefresh.poke();
			return ok;
		}
	});
}

import { ApiError } from './api.js';
import { auth } from './auth.svelte.js';
import { describeError } from './errors.js';
import { t } from './i18n/index.js';
import { previewText } from './previewText.js';

class Notice {
	text = $state<string | null>(null);
	conflict = $state(false);
	/** Open modal dialogs; while > 0 the notice is shown inside the dialog instead of the page banner behind it. */
	dialogs = $state(0);

	clear() {
		this.text = null;
		this.conflict = false;
	}
}

export const notice = new Notice();

/**
 * Runs a user action and turns failures into a visible notice.
 * On a version conflict `refresh` reloads the current server state so the user sees what changed.
 * Returns true when the action succeeded.
 */
export async function attempt(action: () => Promise<unknown>, refresh?: () => Promise<unknown>): Promise<boolean> {
	notice.clear();
	return run(action, refresh);
}

/**
 * A section loading its own data (on mount or after a change elsewhere), not a user action: it reports its own failure but
 * never removes or replaces the message that is already there. The card reloads its sections after a refused review decision
 * (card DA09D11A); a refused answer stays named (card 2ECC9F8C).
 */
export function attemptLoad(load: () => Promise<unknown>): Promise<boolean> {
	return run(load, undefined, true);
}

/**
 * `attempt` for an answer to a question: a refusal names the answer and the question, because the person may already be on
 * another page and the text they typed is gone with the card (card 2ECC9F8C).
 */
export async function attemptAnswer(question: string, answer: string, send: () => Promise<unknown>): Promise<boolean> {
	const ok = await attempt(send);
	if (!ok && notice.text) notice.text = refusedAnswer(question, answer, notice.text);
	return ok;
}

export function refusedAnswer(question: string, answer: string, reason: string): string {
	const short = previewText(question);
	return t('settle.answerNotSaved', { answer, question: short.length > 80 ? `${short.slice(0, 79)}…` : short, reason });
}

async function run(action: () => Promise<unknown>, refresh?: () => Promise<unknown>, background = false): Promise<boolean> {
	try {
		await action();
		return true;
	} catch (e) {
		if (e instanceof ApiError && e.isUnauthorized) {
			auth.user = null;
			return false;
		}
		if (background && notice.text) return false;
		notice.text = describeError(e);
		if (e instanceof ApiError && e.isConflict) {
			notice.conflict = true;
			try {
				await refresh?.();
			} catch {
				/* the notice already tells the user to reload */
			}
		}
		return false;
	}
}

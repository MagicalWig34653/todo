import { ApiError } from './api.js';
import { PasskeyError } from './auth.svelte.js';
import { de } from './i18n/de.js';
import { errorMessage, t } from './i18n/index.js';
import { pipelineReasonKey } from './pipeline.js';

/** Converts any thrown value into a localized, user-facing message. */
export function describeError(e: unknown): string {
	if (e instanceof PasskeyError) return errorMessage(e.reason);
	if (e instanceof ApiError) {
		if (e.status === 0) return t('error.network');
		if (e.sentence) return e.sentence;
		if (e.reason === 'last_admin_required') return t('settings.admin.accounts.lastAdmin');
		if (e.reason === 'invalid_token') return errorMessage(e.reason);
		if (e.reason === 'cannot_lock_self' || e.reason === 'account_anonymized' || e.reason === 'account_disabled') return errorMessage(e.reason);
		// A refusal the server explains (what is missing, why, who can change it) wins over every generic text.
		if (e.status === 403 && e.sentence) return e.sentence;
		// Pipeline refusals (stage 2): a plan decision from the feed, settings, retry.
		if (e.reason === 'agent_work_open') return t('card.move.agentWork');
		if (e.reason === 'task_has_open_agent_job') return t('trash.agentWork');
		if (e.reason === 'project_has_open_agent_job') return t('projects.deleteAgentWork');
		if (e.reason === 'plan_not_pending') return t('pipeline.error.notPending');
		const pipelineKey = pipelineReasonKey(e.reason);
		if (pipelineKey) return t(pipelineKey);
		if (e.isConflict) return t('conflict.body');
		if (e.status === 404) return t('error.not_found');
		if (e.status === 403) return t('error.forbidden');
		if (e.status === 413) return t('error.payload_too_large');
		if (e.status === 429) return t('error.too_many_requests');
		if (e.status === 503) return t('error.storage_unavailable');
		if (e.reason?.startsWith('upload_')) {
			const key = `error.${e.reason}`;
			return key in de ? errorMessage(e.reason) : t('error.upload_failed');
		}
		if (e.status === 422 && !(`error.${e.reason}` in de)) return t('error.unprocessable');
		return errorMessage(e.reason);
	}
	return t('error.generic');
}

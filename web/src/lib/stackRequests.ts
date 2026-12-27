import type { RoleAsk } from './api.js';
import type { StackRef } from './decisionStack.js';
import { bundleTitle, type DeletionBundle } from './deletionBundles.js';
import { splitSummary, type ForYouAccessRequest, type ForYouConfirmation } from './forYou.js';
import { t, type MessageKey } from './i18n/index.js';

/** Requests with controls of their own as entries of the stack, in "Für dich" and in the overview of a project. */
export function requestRefs(requests: {
	confirmations: readonly { item: ForYouConfirmation; done: boolean }[];
	bundles: readonly { id: string; item: DeletionBundle; done: boolean }[];
	access: readonly ForYouAccessRequest[];
	roles: readonly RoleAsk[];
}): StackRef[] {
	const kinds = ['delete_project', 'delete_task', 'transfer_project_owner', 'connect_service'];
	return [
		...requests.confirmations.map(({ item, done }) => ({
			id: `confirmation:${item.id}`,
			createdAt: item.createdAt,
			done,
			// The sentence the card itself shows; a target name alone ("alt.png") does not say what happens to it.
			label: splitSummary(item.summary, item.impact.excess).consequence,
			project: t(`confirm.kind.${kinds.includes(item.tool) ? item.tool : 'other'}` as MessageKey)
		})),
		...requests.bundles.map(({ id, item, done }) => ({ id: `bundle:${id}`, createdAt: item.createdAt, done, label: bundleTitle(item), project: item.projectName })),
		...requests.access.map((a) => ({ id: `access:${a.id}`, createdAt: a.lastAt, label: t('forYou.access.kind'), project: a.projectName })),
		...requests.roles.map((r) => ({ id: `role:${r.projectID}:${r.userID}`, createdAt: r.createdAt, label: t('stack.request.role'), project: r.projectName }))
	];
}

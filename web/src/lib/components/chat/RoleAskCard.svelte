<script lang="ts">
	import { api, type RoleAsk } from '#lib/api.js';
	import { attempt } from '#lib/notice.svelte.js';
	import { t } from '#lib/i18n/index.js';
	import { Status } from '#lib/components/ui/status/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Card } from '#lib/components/ui/card/index.js';

	/** "Rolle anfragen" seen by whoever manages the project: grant the role in one click or decline (card Chat 10a, N1). */
	let { item, ondone }: { item: RoleAsk; ondone: (item: RoleAsk) => void } = $props();
	let busy = $state(false);
	const role = $derived(t(`chat.roleName.${item.role}`));
	async function run(action: () => Promise<unknown>) {
		if (busy) return;
		busy = true;
		const ok = await attempt(async () => void (await action()));
		busy = false;
		if (ok) ondone(item);
	}
</script>

<Card class="flex flex-wrap items-center gap-x-3 gap-y-2" data-testid="role-ask" data-project={item.projectID} data-user={item.userID}>
	<div class="min-w-48 flex-1 basis-48">
		<Status state="waiting" class="mb-1">{t('chat.roleAsk.kind')}</Status>
		<p class="text-sm font-semibold break-words">{t('chat.roleAsk.title', { name: item.userName, role })}</p>
		<p class="text-muted-foreground text-xs">{t('chat.forYou.in', { project: item.projectName })}</p>
	</div>
	<div class="flex flex-wrap gap-2">
		<Button size="sm" disabled={busy} data-testid="role-ask-grant" aria-label={t('chat.roleAsk.grantNamed', { name: item.userName, role })} onclick={() => run(() => api.putGrant(item.projectID, 'person', item.userID, item.role))}>{t('chat.roleAsk.grant', { role })}</Button>
		<Button size="sm" variant="outline" disabled={busy} data-testid="role-ask-decline" aria-label={t('chat.roleAsk.declineNamed', { name: item.userName })} onclick={() => run(() => api.declineRoleAsk(item.projectID, item.userID))}>{t('chat.roleAsk.decline')}</Button>
	</div>
</Card>

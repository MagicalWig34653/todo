<script lang="ts">
	import { api, type AssistantAdminOverview } from '#lib/api.js';
	import { attempt } from '#lib/notice.svelte.js';
	import { t } from '#lib/i18n/index.js';
	import { Status } from '#lib/components/ui/status/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Card } from '#lib/components/ui/card/index.js';

	/** "Bei Lino anfragen" in "Für dich › Braucht dich" (concept 10.7): decide in one tap, same calls as Verwaltung › Assistent. */
	let { item, ondone }: { item: AssistantAdminOverview['requests'][number]; ondone: (id: string) => void } = $props();
	let busy = $state(false);
	async function decide(approve: boolean) {
		if (busy) return;
		busy = true;
		const ok = await attempt(async () => void (await api.decideAssistantRequest(item.id, approve)));
		busy = false;
		if (ok) ondone(item.id);
	}
</script>

<Card class="flex flex-wrap items-center gap-x-3 gap-y-2" data-testid="assistant-ask">
	<div class="min-w-48 flex-1 basis-48">
		<Status state="waiting" class="mb-1">{t('assistantChat.ask.kind')}</Status>
		<p class="text-sm font-semibold break-words">{t('assistantChat.ask.title', { name: item.name })}</p>
	</div>
	<div class="flex flex-wrap gap-2">
		<Button size="sm" disabled={busy} data-testid="assistant-ask-approve" aria-label={t('assistantChat.admin.approveLabel', { name: item.name })} onclick={() => decide(true)}>{t('assistantChat.admin.approve')}</Button>
		<Button size="sm" variant="outline" disabled={busy} data-testid="assistant-ask-decline" aria-label={t('assistantChat.admin.declineLabel', { name: item.name })} onclick={() => decide(false)}>{t('assistantChat.admin.decline')}</Button>
	</div>
</Card>

<script lang="ts">
	import { api } from '#lib/api.js';
	import type { AssistantChatStatus } from '#lib/api.js';
	import { t } from '#lib/i18n/index.js';
	import { requestStep } from '#lib/sideAssistant.js';
	import { Button } from '#lib/components/ui/button/index.js';

	/** Assistant not for this account (concept 10.12, `-r4`): says for whom it is, offers the request and the project chat. */
	interface Props {
		status: AssistantChatStatus;
		onprojectchat: () => void;
	}
	let { status, onprojectchat }: Props = $props();

	let asked = $state(false);
	let asking = $state(false);
	let failed = $state(false);
	const step = $derived(requestStep(status, asked));

	async function ask() {
		if (asking) return;
		asking = true;
		failed = false;
		try {
			await api.requestAssistantAccess();
			asked = true;
		} catch {
			failed = true;
		} finally {
			asking = false;
		}
	}
</script>

<div class="flex min-h-0 flex-1 flex-col items-stretch justify-center gap-3 p-5 text-center" data-testid="assistant-blocked">
	<h4 class="text-lg font-bold">{t('assistantChat.blocked.title')}</h4>
	<p class="text-muted-foreground text-sm">{t('assistantChat.blocked.hint')}</p>
	{#if step === 'ask'}
		<Button class="min-h-11 menu:min-h-9" disabled={asking} data-testid="assistant-ask-lino" onclick={ask}>{t('assistantChat.blocked.ask')}</Button>
	{:else if step === 'declined'}
		<p class="bg-muted rounded-lg px-3 py-2 text-sm font-semibold" role="status" data-testid="assistant-declined">{t('assistantChat.blocked.declined')}</p>
	{:else if step === 'asked'}
		<p class="bg-muted rounded-lg px-3 py-2 text-sm font-semibold" role="status" data-testid="assistant-asked">{t('assistantChat.blocked.asked')}</p>
	{/if}
	{#if failed}<p class="text-destructive text-xs" role="alert">{t('assistantChat.blocked.askFailed')}</p>{/if}
	<Button variant="outline" class="min-h-11 menu:min-h-9" data-testid="assistant-blocked-chat" onclick={onprojectchat}>{t('assistantChat.toProjectChat')}</Button>
</div>

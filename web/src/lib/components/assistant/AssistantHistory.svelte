<script lang="ts">
	import type { AssistantConversationSummary } from '#lib/api.js';
	import { t } from '#lib/i18n/index.js';
	import { conversationLine } from '#lib/sideAssistant.js';
	import { Button } from '#lib/components/ui/button/index.js';

	/** Earlier conversations (concept 10.4): first question, date, context, number of messages; each row opens, "Löschen" removes one. */
	interface Props {
		conversations: AssistantConversationSummary[] | null;
		failed: boolean;
		activeID: string | null;
		deleteFailed: boolean;
		onopen: (id: string) => void;
		ondelete: (id: string) => void;
		onnew: () => void;
		onreload: () => void;
	}
	let { conversations, failed, activeID, deleteFailed, onopen, ondelete, onnew, onreload }: Props = $props();
</script>

<div class="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3" data-testid="assistant-history">
	<h4 class="text-base font-bold">{t('assistantChat.history.title')}</h4>
	<p class="text-muted-foreground text-xs">{t('assistantChat.privateMany')}</p>
	{#if failed}
		<div class="flex flex-col items-start gap-2 text-sm" role="alert">
			<p>{t('assistantChat.loadFailed')}</p>
			<Button variant="outline" size="sm" onclick={onreload}>{t('assistantChat.reload')}</Button>
		</div>
	{:else if conversations === null}
		<p class="text-muted-foreground text-sm" role="status">{t('assistantChat.loading')}</p>
	{:else if conversations.length === 0}
		<p class="text-muted-foreground text-sm" data-testid="assistant-history-empty">{t('assistantChat.history.empty')}</p>
	{:else}
		<ul class="flex flex-col gap-1.5" aria-label={t('assistantChat.history.list')}>
			{#each conversations as c (c.id)}
				{@const line = conversationLine(c)}
				<li class={['flex items-start gap-2 rounded-xl', c.id === activeID && 'bg-ui-accent-soft']} data-testid="assistant-conversation-row" data-id={c.id}>
					<button
						type="button"
						class="hover:bg-muted/60 focus-visible:ring-ring/60 flex min-h-11 min-w-0 flex-1 flex-col items-start rounded-xl px-2.5 py-2 text-left outline-none focus-visible:ring-2"
						aria-label={t('assistantChat.history.open', { title: c.title, line })}
						data-testid="assistant-conversation-open"
						onclick={() => onopen(c.id)}
					>
						<span class="text-sm font-semibold [overflow-wrap:anywhere]">{c.title}</span>
						<span class="text-muted-foreground text-xs [overflow-wrap:anywhere]">{line}</span>
					</button>
					<Button
						variant="outline"
						size="sm"
						class="mt-1.5 mr-1.5 min-h-11 shrink-0 menu:min-h-8"
						aria-label={t('assistantChat.history.deleteLabel', { title: c.title })}
						data-testid="assistant-conversation-delete"
						onclick={() => ondelete(c.id)}>{t('assistantChat.history.delete')}</Button
					>
				</li>
			{/each}
		</ul>
	{/if}
	{#if deleteFailed}<p class="text-destructive text-xs" role="alert">{t('assistantChat.actionFailed')}</p>{/if}
	<div><Button data-testid="assistant-history-new" class="min-h-11 menu:min-h-9" onclick={onnew}>{t('assistantChat.history.new')}</Button></div>
</div>

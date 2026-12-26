<script lang="ts">
	import LoadingPlaceholder from '#lib/components/LoadingPlaceholder.svelte';
	import { tick } from 'svelte';
	import type { AssistantConversationSummary } from '#lib/api.js';
	import { t } from '#lib/i18n/index.js';
	import { conversationLine } from '#lib/sideAssistant.js';
	import { Button } from '#lib/components/ui/button/index.js';

	/** Earlier conversations (concept 10.4): first question, date, context, number of messages; each row opens, "Löschen" asks in the row and
	 * only "Gespräch löschen" removes it (card 9D693C74, like the app). */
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

	let confirming = $state<string | null>(null);
	let list = $state<HTMLUListElement>();
	/** Focus goes with the question: to "Abbrechen" when it opens, back to "Löschen" when it is cancelled. */
	async function ask(id: string | null, row: string, target: string) {
		confirming = id;
		await tick();
		list?.querySelector<HTMLElement>(`[data-id="${row}"] [data-testid="${target}"]`)?.focus();
	}
	const cancel = (id: string) => ask(null, id, 'assistant-conversation-delete');
	function onkeydown(e: KeyboardEvent, id: string) {
		if (e.key !== 'Escape') return;
		e.preventDefault(); // only the question closes, the assistant column stays
		void cancel(id);
	}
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
		<LoadingPlaceholder label={t('assistantChat.loading')} testid="assistant-history-loading" blocks={['col-span-2 h-10']} />
	{:else if conversations.length === 0}
		<p class="text-muted-foreground text-sm" data-testid="assistant-history-empty">{t('assistantChat.history.empty')}</p>
	{:else}
		<ul class="flex flex-col gap-1.5" aria-label={t('assistantChat.history.list')} bind:this={list}>
			{#each conversations as c (c.id)}
				{@const line = conversationLine(c)}
				<li class={['flex flex-col rounded-xl', c.id === activeID && 'surface-well']} data-testid="assistant-conversation-row" data-id={c.id}>
					<div class="flex items-start gap-2">
						<Button
							variant="ghost"
							class="h-auto min-h-11 min-w-0 flex-1 shrink flex-col items-start justify-start gap-0 rounded-xl px-2.5 py-2 text-left font-normal whitespace-normal"
							aria-label={t('assistantChat.history.open', { title: c.title, line })}
							data-testid="assistant-conversation-open"
							onclick={() => onopen(c.id)}
						>
							<span class="text-sm font-semibold [overflow-wrap:anywhere]">{c.title}</span>
							<span class="text-muted-foreground text-xs [overflow-wrap:anywhere]">{line}</span>
						</Button>
						{#if confirming !== c.id}
							<Button
								variant="outline"
								size="sm"
								class="mt-1.5 mr-1.5 min-h-11 shrink-0 menu:min-h-8"
								aria-label={t('assistantChat.history.deleteLabel', { title: c.title })}
								data-testid="assistant-conversation-delete"
								onclick={() => ask(c.id, c.id, 'assistant-conversation-cancel')}>{t('assistantChat.history.delete')}</Button
							>
						{/if}
					</div>
					{#if confirming === c.id}
						<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
						<div
							role="group"
							aria-labelledby="confirm-title-{c.id}"
							aria-describedby="confirm-text-{c.id}"
							class="border-border mx-2.5 flex flex-col gap-2 border-t py-2"
							onkeydown={(e) => onkeydown(e, c.id)}
						>
							<p id="confirm-title-{c.id}" class="text-sm font-semibold">{t('assistantChat.history.confirmTitle')}</p>
							<p id="confirm-text-{c.id}" class="text-xs [overflow-wrap:anywhere]">{t('assistantChat.history.confirmMessage', { title: c.title })}</p>
							<div class="flex flex-wrap gap-2">
								<Button variant="outline" size="sm" class="min-h-11 menu:min-h-8" data-testid="assistant-conversation-cancel" onclick={() => cancel(c.id)}>{t('common.cancel')}</Button>
								<Button
									variant="destructive"
									size="sm"
									class="min-h-11 menu:min-h-8"
									data-testid="assistant-conversation-confirm"
									onclick={() => {
										confirming = null;
										ondelete(c.id);
									}}>{t('assistantChat.history.confirm')}</Button
								>
							</div>
						</div>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}
	{#if deleteFailed}<p class="text-destructive text-xs" role="alert">{t('assistantChat.actionFailed')}</p>{/if}
	<div><Button data-testid="assistant-history-new" class="min-h-11 menu:min-h-9" onclick={onnew}>{t('assistantChat.history.new')}</Button></div>
</div>

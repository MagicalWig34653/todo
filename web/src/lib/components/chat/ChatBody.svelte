<script lang="ts">
	import { onMount } from 'svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { parseRefs } from '#lib/chatRefs.js';
	import { mayReadCard } from '#lib/chatCardAccess.js';
	import { cardDetail } from '#lib/cardDetail.svelte.js';
	import { t } from '#lib/i18n/index.js';

	/**
	 * Message text with references as chips: the card chip shows the title and opens the card, the person chip shows the
	 * name. Everything is rendered as text nodes (no markup from the message ever reaches the page).
	 */
	let { body }: { body: string } = $props();
	const segments = $derived(parseRefs(body));
	/** Cards the person may not read: the chip says so instead of showing a title that was typed by somebody else. */
	let denied = $state<ReadonlySet<string>>(new Set());
	onMount(() => {
		let gone = false;
		for (const id of new Set(segments.flatMap((s) => (s.kind === 'card' ? [s.id] : []))))
			void mayReadCard(id).then((ok) => !ok && !gone && (denied = new Set([...denied, id])));
		return () => (gone = true);
	});
	const chip = 'inline-flex max-w-full items-center rounded-md px-1.5 py-px align-baseline text-[0.8125rem] font-medium break-words';
</script>

<p class="text-sm break-words whitespace-pre-wrap [overflow-wrap:anywhere]" data-testid="chat-body">
	{#each segments as s, i (i)}
		{#if s.kind === 'text'}{s.text}{:else if s.kind === 'card' && denied.has(s.id)}<span class="{chip} bg-muted text-muted-foreground" data-testid="chat-chip-denied">{t('chat.cardNoAccess')}</span>{:else if s.kind === 'card'}<Button
				variant="ghost"
				size="xs"
				class="{chip} surface-well text-foreground h-auto min-h-6 shrink text-left whitespace-normal underline-offset-2 hover:underline"
				aria-label={t('chat.chip.card', { title: s.title })}
				data-testid="chat-chip-card"
				onclick={() => cardDetail.open({ type: 'task', id: s.id })}>#{s.title}</Button
			>{:else}<span class="{chip} bg-muted text-foreground" data-testid="chat-chip-user">@{s.name}</span>{/if}
	{/each}
</p>

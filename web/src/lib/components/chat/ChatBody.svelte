<script lang="ts">
	import { parseRefs } from '#lib/chatRefs.js';
	import { cardDetail } from '#lib/cardDetail.svelte.js';
	import { t } from '#lib/i18n/index.js';

	/**
	 * Message text with references as chips: the card chip shows the title and opens the card, the person chip shows the
	 * name. Everything is rendered as text nodes (no markup from the message ever reaches the page).
	 */
	let { body }: { body: string } = $props();
	const segments = $derived(parseRefs(body));
	const chip = 'inline-flex max-w-full items-center rounded-md px-1.5 py-px align-baseline text-[0.8125rem] font-medium break-words';
</script>

<p class="text-sm break-words whitespace-pre-wrap [overflow-wrap:anywhere]" data-testid="chat-body">
	{#each segments as s, i (i)}
		{#if s.kind === 'text'}{s.text}{:else if s.kind === 'card'}<button
				type="button"
				class="{chip} bg-ui-accent-soft text-ui-accent-ink hover:bg-ui-accent-soft/70 focus-visible:ring-ring/60 min-h-6 text-left underline-offset-2 outline-none hover:underline focus-visible:ring-2"
				aria-label={t('chat.chip.card', { title: s.title })}
				data-testid="chat-chip-card"
				onclick={() => cardDetail.open({ type: 'task', id: s.id })}>#{s.title}</button
			>{:else}<span class="{chip} bg-muted text-foreground" data-testid="chat-chip-user">@{s.name}</span>{/if}
	{/each}
</p>

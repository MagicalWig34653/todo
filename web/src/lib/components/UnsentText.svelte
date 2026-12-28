<script lang="ts">
	import { untrack } from 'svelte';
	import { instant } from '#lib/instant.svelte.js';
	import { t } from '#lib/i18n/index.js';
	import { uniqueKeys } from '#lib/keys.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Message } from '#lib/components/ui/message/index.js';

	/**
	 * Typed text the server refused (`instant`, card AC2D6402). It goes straight back into its field while that is `empty`;
	 * otherwise it waits here, so neither the refused nor the newly typed text is lost. Each refused text has its own entry.
	 */
	let { name, empty = false, shown, reasons = false, onrestore }: { name: string; empty?: boolean; /** Already in the field. */ shown?: string; /** No notice of the page says why: the box does. */ reasons?: boolean; onrestore: (text: string) => void } = $props();
	const waiting = $derived(instant.unsent(name).filter((u) => u.text !== shown));
	$effect(() => {
		if (waiting.length && empty) untrack(() => onrestore(instant.take(name)));
	});
</script>

{#if !empty}
	{#each uniqueKeys(waiting, (u) => u.text) as { item, key } (key)}
		<Message title={t(item.unsure ? 'instant.unsent.unsure' : 'instant.unsent')} data-testid="unsent-text">
			<span class="whitespace-pre-wrap">{item.text}</span>
			{#if reasons}<span class="block">{item.reason}</span>{/if}
			{#snippet action()}
				<span class="flex flex-wrap gap-1">
					<!-- The field keeps its focus: leaving it would send what is in it. -->
					<Button size="sm" variant="outline" data-testid="unsent-restore" onmousedown={(e: MouseEvent) => e.preventDefault()} onclick={() => onrestore(shown === undefined ? instant.take(name, item.text) : item.text)}>{t('instant.unsent.restore')}</Button>
					<Button size="sm" variant="ghost" onmousedown={(e: MouseEvent) => e.preventDefault()} onclick={() => instant.discard(name, item.text)}>{t('instant.unsent.discard')}</Button>
				</span>
			{/snippet}
		</Message>
	{/each}
{/if}

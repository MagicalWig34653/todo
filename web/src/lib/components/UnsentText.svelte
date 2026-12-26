<script lang="ts">
	import { untrack } from 'svelte';
	import { instant } from '#lib/instant.svelte.js';
	import { t } from '#lib/i18n/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Message } from '#lib/components/ui/message/index.js';

	/**
	 * Typed text the server refused (`instant`, card AC2D6402). It goes straight back into its field while that is `empty`;
	 * otherwise it waits here, so neither the refused nor the newly typed text is lost.
	 */
	let { name, empty = false, onrestore }: { name: string; empty?: boolean; onrestore: (text: string) => void } = $props();
	const text = $derived(instant.unsent(name));
	const restore = () => onrestore(instant.take(name));
	$effect(() => {
		if (text && empty) untrack(restore);
	});
</script>

{#if text && !empty}
	<Message title={t('instant.unsent')} data-testid="unsent-text">
		<span class="whitespace-pre-wrap">{text}</span>
		{#snippet action()}
			<span class="flex flex-wrap gap-1">
				<Button size="sm" variant="outline" data-testid="unsent-restore" onclick={restore}>{t('instant.unsent.restore')}</Button>
				<Button size="sm" variant="ghost" onclick={() => instant.take(name)}>{t('instant.unsent.discard')}</Button>
			</span>
		{/snippet}
	</Message>
{/if}

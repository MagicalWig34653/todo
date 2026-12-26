<script lang="ts">
	import { Button } from '#lib/components/ui/button/index.js';
	import { Message } from '#lib/components/ui/message/index.js';
	import { t } from '#lib/i18n/index.js';
	import { notice } from '#lib/notice.svelte.js';
	import { onMount } from 'svelte';

	/** A load that failed, said where the content would be: red lamp, what happened and the way out. */
	let { text, detail, onretry, testid, retryTestid, class: className }: { text: string; detail?: string; onretry?: () => unknown; testid?: string; retryTestid?: string; class?: string } = $props();

	// The failure is said here; the general message above the page would only repeat it. A conflict or a message inside a dialog stays.
	const quiet = () => {
		if (!notice.conflict && !notice.dialogs) notice.clear();
	};
	onMount(() => {
		quiet();
		const later = setTimeout(quiet);
		return () => clearTimeout(later);
	});
	async function retry() {
		await onretry?.();
		quiet();
	}
</script>

<Message tone="error" title={detail ? text : undefined} data-testid={testid} class={className}>
	{detail ?? text}
	{#snippet action()}
		{#if onretry}<Button variant="outline" size="sm" class="max-menu:h-11" data-testid={retryTestid} onclick={() => void retry()}>{t('common.retry')}</Button>{/if}
	{/snippet}
</Message>

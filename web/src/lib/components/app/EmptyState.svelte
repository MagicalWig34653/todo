<script lang="ts">
	import type { Component, Snippet } from 'svelte';

	let {
		title,
		icon: Icon,
		plain = false,
		children
	}: {
		title: string;
		icon?: Component<{ class?: string; 'aria-hidden'?: 'true' | boolean }>;
		/** Only the sentence, without the grey box: for a tile that already frames it. */
		plain?: boolean;
		children?: Snippet;
	} = $props();
</script>

<div data-slot="empty-state" class={['text-muted-foreground flex flex-col gap-2 text-sm', !plain && 'surface-well items-center rounded-2xl px-6 py-10 text-center']}>
	{#if Icon}<Icon class="size-6" aria-hidden="true" />{/if}
	<p>{title}</p>
	{@render children?.()}
</div>

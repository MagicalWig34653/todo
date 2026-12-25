<script lang="ts">
	import type { Component, Snippet } from 'svelte';

	let {
		title,
		icon: Icon,
		children
	}: { title: string; icon?: Component<{ class?: string; 'aria-hidden'?: 'true' | boolean }>; children?: Snippet } = $props();
</script>

<div data-slot="empty-state" class="text-muted-foreground surface-well flex flex-col items-center gap-2 rounded-2xl px-6 py-10 text-center text-sm">
	{#if Icon}<Icon class="size-6" aria-hidden="true" />{/if}
	<p>{title}</p>
	{@render children?.()}
</div>

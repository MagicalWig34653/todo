<script lang="ts">
	import { onMount } from 'svelte';

	/** Grey blocks in the shape of the content that is on its way; the wording is for screen readers only. */
	let { label, testid, blocks }: { label: string; testid: string; blocks: string[] } = $props();

	// Visible only after 200 ms, so a quick answer does not flicker; the space is held from the start.
	let shown = $state(false);
	onMount(() => {
		const timer = setTimeout(() => (shown = true), 200);
		return () => clearTimeout(timer);
	});
</script>

<div class="grid grid-cols-2 gap-2" role="status" data-testid={testid}>
	<span class="sr-only">{label}</span>
	{#each blocks as block, index (index)}
		<div class={['bg-muted/60 rounded-xl border motion-safe:animate-pulse', !shown && 'invisible', block]} data-placeholder aria-hidden="true"></div>
	{/each}
</div>

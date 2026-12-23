<script lang="ts">
	/** Text set in the dot font. Its colon looks like a cross, so two round dots are drawn over it; the text stays a plain colon. */
	let { text }: { text: string } = $props();
	const parts = $derived(text.split(':'));
</script>

{#each parts as part, i (i)}{#if i}<span data-slot="dot-colon">:</span>{/if}{part}{/each}

<style>
	[data-slot='dot-colon'] {
		position: relative;
		-webkit-text-fill-color: transparent;
	}
	[data-slot='dot-colon']::before,
	[data-slot='dot-colon']::after {
		content: '';
		position: absolute;
		left: calc(50% - 0.075em);
		width: 0.15em;
		height: 0.15em;
		border-radius: 50%;
		background: currentColor;
	}
	[data-slot='dot-colon']::before {
		top: 0.4em;
	}
	[data-slot='dot-colon']::after {
		top: 0.78em;
	}
</style>

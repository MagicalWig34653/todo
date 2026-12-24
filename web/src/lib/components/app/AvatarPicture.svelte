<script lang="ts">
	import { cn } from '#lib/utils.js';

	/** The picture laid over the initials; they stay underneath until it is there, and again when it cannot be loaded. */
	let { src, class: className }: { src: string; class?: string } = $props();
	let failed = $state<string | null>(null);
</script>

{#if failed !== src}
	<img {src} alt="" class={cn('pointer-events-none absolute inset-0 size-full object-cover', className)} onerror={() => (failed = src)} data-testid="avatar-picture" />
{/if}

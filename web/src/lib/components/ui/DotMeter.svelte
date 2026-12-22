<script lang="ts">
	import type { HTMLAttributes } from 'svelte/elements';
	import { filledDots } from '#lib/dotMeter.js';
	import { cn } from '#lib/utils.js';

	let {
		percent,
		dots = 20,
		class: className,
		...rest
	}: HTMLAttributes<HTMLDivElement> & { percent: number; dots?: number } = $props();

	const filled = $derived(filledDots(percent, dots));
</script>

<!-- Progress as a row of dots. The value is in the ARIA attributes, so the dots are never the only carrier. -->
<div class={cn('dot-meter', className)} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} {...rest}>
	{#each { length: dots }, i (i)}
		<span class:on={i < filled}></span>
	{/each}
</div>

<style>
	.dot-meter {
		display: flex;
		align-items: center;
		/* Compact from the left: wide columns must not pull the dots apart into a dotted line. */
		justify-content: flex-start;
		gap: 3px;
	}
	span {
		flex: 0 1 6px;
		min-width: 2px;
		aspect-ratio: 1;
		border-radius: 9999px;
		background: var(--dot-off);
	}
	span.on {
		background: var(--dot-on, var(--ui-accent));
	}
</style>

<script lang="ts">
	import Check from '@lucide/svelte/icons/check';
	import type { HTMLButtonAttributes } from 'svelte/elements';
	import { cn } from '#lib/utils.js';

	/** Round "done" key in front of a task; the ring carries the priority (also named elsewhere, never colour alone). */
	let {
		class: className,
		checked,
		priority = 0,
		...rest
	}: HTMLButtonAttributes & { checked: boolean; priority?: number } = $props();

	const ring = $derived(priority >= 3 ? 'border-destructive' : priority === 2 ? 'border-warning' : priority === 1 ? 'border-ui-accent' : 'border-muted-foreground/50');
</script>

<button
	type="button"
	data-slot="check-toggle"
	class={cn(
		'hit-area tactile-flat relative inline-flex size-[18px] shrink-0 items-center justify-center rounded-full border-2 hover:bg-accent data-[state=hover]:bg-accent disabled:opacity-50',
		ring,
		checked && 'bg-ui-accent border-ui-accent text-ui-accent-foreground',
		className
	)}
	aria-pressed={checked}
	{...rest}
>
	{#if checked}<Check class="size-3" aria-hidden="true" />{/if}
</button>

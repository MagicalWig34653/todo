<script lang="ts">
	import { cn } from '#lib/utils.js';

	/** Key to a chart or a row of ticks: each mark differs in shape, not only in colour. */
	let { items, class: className }: { items: { mark: 'done' | 'planned' | 'late' | 'waiting'; label: string }[]; class?: string } = $props();

	const MARK = {
		done: 'rounded-full bg-tick-on',
		planned: 'rounded-full border-[1.5px] border-text-2',
		late: 'rotate-45 rounded-[1px] bg-alert',
		waiting: 'rounded-full bg-signal ring-1 ring-warning'
	};
</script>

<ul data-slot="legend" class={cn('text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-1 text-[0.8125rem]', className)}>
	{#each items as item (item.mark)}
		<li class="flex items-center gap-1.5"><i class={['size-[9px] shrink-0', MARK[item.mark]]} data-mark={item.mark} aria-hidden="true"></i>{item.label}</li>
	{/each}
</ul>

<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import { cn } from '#lib/utils.js';

	/**
	 * Small dark screen at the head of a group: name, count and the count as dots. The number is the information, the dots
	 * are decoration to it. `tone`: waiting or running (`signal`), finished (`muted`).
	 */
	let {
		count,
		tone = 'ink',
		loading = false,
		title,
		actions,
		class: className,
		...rest
	}: Omit<HTMLAttributes<HTMLDivElement>, 'title'> & {
		count: number;
		tone?: 'ink' | 'signal' | 'muted';
		loading?: boolean;
		title: Snippet;
		actions?: Snippet;
	} = $props();

	const COLUMNS = 9;
	const ROWS = 4;
	const lit = $derived(loading ? 0 : Math.min(count, COLUMNS * ROWS));
	const fill = $derived(tone === 'signal' ? 'fill-signal' : tone === 'muted' ? 'fill-screen-ink-2' : 'fill-screen-ink');
</script>

<div data-slot="count-screen" class={cn('surface-screen-small @container flex flex-col gap-1 rounded-[13px] px-3 pt-2.5 pb-3', className)} aria-busy={loading || undefined} {...rest}>
	<div class="flex min-h-7 items-center gap-1.5">
		<div class="flex min-w-0 flex-1 items-center gap-1.5 text-sm font-semibold">{@render title()}</div>
		{@render actions?.()}
	</div>
	<div class="flex items-end justify-between gap-6">
		<span class="text-[3.125rem] leading-[0.85] font-extralight tracking-[-0.05em] tabular-nums" data-testid="lane-count">{loading ? '–' : count}</span>
		<svg class="hidden h-[52px] min-w-0 flex-1 @min-[9rem]:block" viewBox="0 0 118 52" preserveAspectRatio="xMaxYMax meet" aria-hidden="true">
			{#each { length: COLUMNS } as _, x (x)}
				{#each { length: ROWS } as _, y (y)}
					{@const on = x * ROWS + y < lit}
					<circle cx={7 + x * 13} cy={45 - y * 12.5} r={on ? 5 : 1.1} class={on ? fill : 'fill-screen-dot'} />
				{/each}
			{/each}
		</svg>
	</div>
</div>

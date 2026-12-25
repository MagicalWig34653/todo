<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import { cn } from '#lib/utils.js';

	/**
	 * Small dark screen at the head of a group: name, count and the count as dots. The number is the information, the dots
	 * are decoration to it. `tone`: waiting or running (`signal`), finished (`muted`). On the phone (two
	 * columns side by side) it is the small screen of the phone draft: quiet name, fewer dots, set into a rim.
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

	/** The dot field, wide and small: columns, rows, pitch and radii as in the drafts. */
	const WIDE = { columns: 9, rows: 4, step: 13, rise: 12.5, x: 7, y: 45, on: 5, off: 1.1, box: '0 0 118 52' };
	const SMALL = { columns: 6, rows: 3, step: 11.5, rise: 11, x: 6, y: 28, on: 4.3, off: 1, box: '0 0 70 34' };
	const fill = $derived(tone === 'signal' ? 'fill-signal' : tone === 'muted' ? 'fill-screen-ink-2' : 'fill-screen-ink');
</script>

{#snippet dots(field: typeof WIDE, className: string)}
	<svg class={className} viewBox={field.box} aria-hidden="true">
		{#each { length: field.columns } as _, x (x)}
			{#each { length: field.rows } as _, y (y)}
				{@const on = !loading && x * field.rows + y < count}
				<circle cx={field.x + x * field.step} cy={field.y - y * field.rise} r={on ? field.on : field.off} class={on ? fill : 'fill-screen-dot'} />
			{/each}
		{/each}
	</svg>
{/snippet}

<div data-slot="count-screen" class={cn('max-menu:bg-well relative rounded-[13px] max-menu:rounded-[20px] max-menu:p-[5px]', className)} aria-busy={loading || undefined} {...rest}>
	<div class="surface-screen-small @container flex flex-col gap-2 rounded-[15px] px-3 py-[11px] menu:gap-[13px] menu:rounded-[13px] menu:px-[13px]">
		<div class="max-menu:text-screen-ink-2 flex min-h-5 min-w-0 items-center gap-1.5 text-sm font-semibold max-menu:font-mono max-menu:text-xs max-menu:font-medium">{@render title()}</div>
		<div class="flex items-end justify-between gap-3">
			<span class="text-[2.75rem] leading-[0.8] font-extralight tracking-[-0.05em] tabular-nums menu:text-[3.125rem] menu:leading-[0.85]" data-testid="lane-count">{loading ? '–' : count}</span>
			{@render dots(WIDE, '-mt-[9.5px] hidden h-[52px] w-[118px] shrink @min-[12rem]:block')}
			{@render dots(SMALL, 'h-[34px] w-[70px] shrink @min-[12rem]:hidden')}
		</div>
	</div>
	{@render actions?.()}
</div>

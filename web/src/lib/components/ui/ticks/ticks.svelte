<script lang="ts">
	import type { HTMLAttributes } from 'svelte/elements';
	import { filledDots } from '#lib/dotMeter.js';
	import { cn } from '#lib/utils.js';

	/**
	 * Progress as a row (or column, bottom up) of ticks in ink; colour is kept for today, waiting and late. The value is in the ARIA attributes, so the ticks are never the only
	 * carrier. `marks` paints single ticks as a signal: today / waiting for you (`signal`), late (`alert`), a seat at work (`ok`).
	 */
	let {
		percent,
		count = 12,
		vertical = false,
		loading = false,
		marks = {},
		class: className,
		...rest
	}: HTMLAttributes<HTMLDivElement> & {
		percent: number;
		count?: number;
		vertical?: boolean;
		loading?: boolean;
		marks?: Record<number, 'signal' | 'alert' | 'ok'>;
	} = $props();

	const filled = $derived(filledDots(percent, count));
</script>

<div
	data-slot="ticks"
	class={cn('flex gap-[3px]', vertical ? 'h-full min-h-0 flex-col-reverse items-center' : 'items-center', className)}
	role="progressbar"
	aria-valuemin={0}
	aria-valuemax={100}
	aria-valuenow={loading ? undefined : percent}
	aria-busy={loading || undefined}
	{...rest}
>
	{#each { length: count }, i (i)}
		<i
			class={[
				'tick block shrink rounded-[2px]',
				vertical ? 'h-1 min-h-px w-6' : 'h-[17px] w-1',
				loading ? ['busy-pending bg-dot-off', vertical ? 'scale-x-50' : 'scale-y-50'] : marks[i] === 'signal' ? 'bg-signal' : marks[i] === 'alert' ? 'bg-alert' : marks[i] === 'ok' ? 'bg-success-fill' : i < filled ? ['bg-tick-on', vertical ? 'scale-x-[1.08]' : 'scale-y-[1.08]'] : 'bg-dot-off'
			]}
			style:--i={i}
			data-on={!loading && i < filled ? '' : undefined}
			data-tone={loading ? undefined : marks[i] === 'signal' ? 'wait' : marks[i] === 'alert' ? 'bad' : marks[i] === 'ok' ? 'ok' : i < filled ? 'on' : 'off'}
		></i>
	{/each}
</div>

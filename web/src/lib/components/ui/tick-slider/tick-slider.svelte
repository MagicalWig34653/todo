<script lang="ts">
	import type { HTMLInputAttributes } from 'svelte/elements';
	import { cn } from '#lib/utils.js';

	/**
	 * A value set on a row of ticks, by tap, drag or the arrow keys. A native range input lies over the ticks, so it keeps
	 * the behaviour and the names of the device; the taller tick marks the place.
	 */
	let {
		value = $bindable(),
		max = 30,
		disabled = false,
		class: className,
		...rest
	}: Omit<HTMLInputAttributes, 'value' | 'min' | 'max' | 'step' | 'type'> & { value: number; max?: number } = $props();
</script>

<div
	data-slot="tick-slider"
	class={cn('surface-well relative flex h-[3.875rem] w-full items-center rounded-2xl px-4 focus-within:outline-ring focus-within:outline-3 focus-within:outline-offset-3', disabled && 'opacity-50', className)}
>
	<span class="flex w-full items-center justify-between gap-px" aria-hidden="true">
		{#each { length: max + 1 }, i (i)}
			<i class={['block w-[3px] shrink rounded-[2px]', i === value ? 'bg-tick-on h-10' : i < value ? 'bg-tick-on h-[1.875rem]' : 'bg-dot-off h-[1.875rem]']} data-handle={i === value ? '' : undefined}></i>
		{/each}
	</span>
	<input type="range" min="0" {max} step="1" bind:value {disabled} class="absolute inset-x-2 inset-y-0 m-0 h-full w-[calc(100%-1rem)] cursor-pointer opacity-0 disabled:cursor-not-allowed" {...rest} />
</div>

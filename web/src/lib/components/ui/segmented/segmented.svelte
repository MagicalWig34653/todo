<script lang="ts" generics="T extends string">
	import type { Snippet } from 'svelte';
	import { t } from '#lib/i18n/index.js';
	import { cn } from '#lib/utils.js';

	/**
	 * Switch between a few views or values: the chosen one is a raised thumb that slides over. All segments are equally wide,
	 * so the thumb needs no measuring. `extra` adds a mark behind a label.
	 */
	let {
		options,
		value = $bindable(),
		label,
		disabled = false,
		loading = false,
		extra,
		class: className,
		onchange
	}: {
		options: { value: T; label: string; disabled?: boolean; testid?: string }[];
		value: T;
		label: string;
		disabled?: boolean;
		loading?: boolean;
		extra?: Snippet<[T]>;
		class?: string;
		onchange?: (value: T) => void;
	} = $props();

	const index = $derived(options.findIndex((o) => o.value === value));
	function choose(next: T) {
		if (next === value) return;
		value = next;
		onchange?.(next);
	}
</script>

<div
	data-slot="segmented"
	class={cn('surface-well relative inline-grid max-w-full min-w-0 auto-cols-fr grid-flow-col rounded-[0.9375rem] p-[5px]', disabled && 'opacity-50', className)}
	role="group"
	aria-label={label}
	aria-busy={loading || undefined}
>
	{#if index >= 0}
		<i
			class={['surface-key slide-thumb absolute top-[5px] bottom-2 left-[5px] rounded-[0.6875rem] shadow-[inset_0_1px_0_var(--key-highlight),0_3px_0_var(--key-rim),0_6px_10px_-2px_var(--drop)]', loading && 'busy-pending']}
			style:width={`calc((100% - 10px) / ${options.length})`}
			style:transform={`translateX(${index * 100}%)`}
			aria-hidden="true"
		></i>
	{/if}
	{#each options as option (option.value)}
		<button
			type="button"
			class="text-text-2 hover:text-foreground data-[state=hover]:text-foreground aria-pressed:text-foreground tactile-flat relative h-[38px] pointer-coarse:h-11 min-w-0 truncate rounded-[0.6875rem] px-3.5 max-[22rem]:px-1 text-[0.84375rem] font-medium aria-pressed:pb-[3px] aria-pressed:font-semibold disabled:pointer-events-none"
			aria-pressed={option.value === value}
			data-testid={option.testid}
			disabled={disabled || loading || option.disabled}
			onclick={() => choose(option.value)}
		>
			{#if loading && option.value === value}
				<!-- Same three dots as a loading key: visible even when nothing may move. -->
				<span class="opacity-0">{option.label}</span>
				<span class="absolute inset-0 flex items-center justify-center gap-1" aria-hidden="true">
					{#each { length: 3 }, i (i)}<i class="busy-dot size-1.5 rounded-full bg-current" style:--i={i}></i>{/each}
				</span>
			{:else}
				{option.label}{@render extra?.(option.value)}
			{/if}
		</button>
	{/each}
	{#if loading}<span class="sr-only" role="status">{t('common.loading')}</span>{/if}
</div>

<script lang="ts" generics="T extends string">
	import type { Snippet } from 'svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { cn } from '#lib/utils.js';

	/** Tabs of a page: keys in a well, the chosen one raised. Arrow keys, Home and End move; `extra` adds a mark or counter. */
	let {
		items,
		value,
		label,
		testid,
		idPrefix,
		controls,
		extra,
		onchange,
		class: className,
		itemClass
	}: {
		items: { value: T; label: string }[];
		value: T;
		label: string;
		/** `${testid}-${value}` on every tab. */
		testid: string;
		idPrefix?: string;
		controls?: string;
		extra?: Snippet<[T]>;
		onchange: (value: T) => void;
		class?: string;
		itemClass?: string;
	} = $props();

	let well = $state<HTMLDivElement>();
	const keys = () => well?.querySelectorAll<HTMLElement>('[role="tab"]');

	export function focus(target: T) {
		keys()?.[items.findIndex((item) => item.value === target)]?.focus();
	}

	function onkey(e: KeyboardEvent, i: number) {
		const n = items.length;
		const next = e.key === 'ArrowRight' ? (i + 1) % n : e.key === 'ArrowLeft' ? (i - 1 + n) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1;
		if (next < 0) return;
		e.preventDefault();
		onchange(items[next].value);
		keys()?.[next]?.focus();
	}
</script>

<div bind:this={well} data-slot="tabs" class={cn('surface-well flex gap-1 rounded-2xl p-[5px]', className)} role="tablist" aria-label={label} data-testid="{testid}s">
	{#each items as item, i (item.value)}
		{@const on = item.value === value}
		<!-- Corner of the well minus its padding, so the key follows the frame. -->
		<Button
			variant={on ? 'secondary' : 'ghost'}
			role="tab"
			id={idPrefix ? `${idPrefix}-${item.value}` : undefined}
			aria-selected={on}
			aria-controls={controls}
			tabindex={on ? 0 : -1}
			data-testid="{testid}-{item.value}"
			class={cn('h-[38px] rounded-[0.6875rem]', !on && 'text-text-2 font-medium', itemClass)}
			onclick={() => onchange(item.value)}
			onkeydown={(e: KeyboardEvent) => onkey(e, i)}
		>
			{item.label}{@render extra?.(item.value)}
		</Button>
	{/each}
</div>

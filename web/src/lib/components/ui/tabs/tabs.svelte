<script lang="ts" generics="T extends string">
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import { cn } from '#lib/utils.js';

	/** Tabs of a page: the chosen one is underlined in the accent. `extra` adds a mark behind a label. */
	let {
		tabs,
		value,
		label,
		testid,
		extra,
		onchange,
		class: className,
		...rest
	}: Omit<HTMLAttributes<HTMLDivElement>, 'onchange'> & {
		/** `state` shows a pointer state without a pointer (component catalog). */
		tabs: { value: T; label: string; state?: 'hover' | 'pressed' | 'focus' }[];
		value: T;
		label: string;
		testid?: string;
		extra?: Snippet<[T]>;
		onchange: (value: T) => void;
	} = $props();
</script>

<div data-slot="tabs" class={cn('flex gap-4 border-b', className)} role="tablist" aria-label={label} data-testid={testid ? `${testid}s` : undefined} {...rest}>
	{#each tabs as tab (tab.value)}
		<button
			type="button"
			role="tab"
			aria-selected={value === tab.value}
			data-state={tab.state}
			data-testid={testid ? `${testid}-${tab.value}` : undefined}
			class={[
				'tactile-flat -mb-px min-h-9 border-b-2 px-1 text-sm font-medium',
				value === tab.value ? 'border-ui-accent text-foreground' : 'text-muted-foreground hover:text-foreground data-[state=hover]:text-foreground border-transparent'
			]}
			onclick={() => onchange(tab.value)}
		>
			{tab.label}{@render extra?.(tab.value)}
		</button>
	{/each}
</div>

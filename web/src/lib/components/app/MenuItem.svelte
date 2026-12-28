<script lang="ts">
	import type { Snippet } from 'svelte';
	import { cn } from '#lib/utils.js';
	import Check from '@lucide/svelte/icons/check';

	let {
		onclick,
		danger = false,
		active = false,
		children,
		testid,
		disabled = false,
		loading = false,
		title,
		pressed,
		checked,
		state
	}: {
		onclick: () => void;
		danger?: boolean;
		active?: boolean;
		children: Snippet;
		testid?: string;
		disabled?: boolean;
		/** Waiting for the action of this row. */
		loading?: boolean;
		/** Shows hover, press or focus without a pointer (component catalog). */
		state?: 'hover' | 'pressed' | 'focus';
		title?: string;
		/** A choice of a group (status): named as pressed for screen readers and marked with a check, not only by colour. */
		pressed?: boolean;
		/** A choice in a menu (`role="menuitemradio"`); the menu moves the focus with the arrow keys. */
		checked?: boolean;
	} = $props();
</script>

<button
	type="button"
	disabled={disabled || loading}
	aria-busy={loading || undefined}
	data-state={state}
	{title}
	aria-pressed={pressed}
	role={checked === undefined ? undefined : 'menuitemradio'}
	aria-checked={checked}
	tabindex={checked === undefined ? undefined : -1}
	data-testid={testid}
	class={cn(
		'tactile-flat flex min-h-9 w-full items-center gap-2 rounded-lg px-2.5 text-left text-sm hover:bg-accent data-[state=hover]:bg-accent disabled:opacity-50',
		danger && 'text-destructive',
		active && 'bg-muted font-medium'
	)}
	{onclick}
>
	{@render children()}
	{#if loading}<i class="busy-dot ml-auto size-1.5 rounded-full bg-current" aria-hidden="true"></i>{/if}
	{#if pressed || checked}<Check class="text-foreground ml-auto size-4" aria-hidden="true" />{/if}
</button>

<script lang="ts">
	import type { HTMLInputAttributes } from 'svelte/elements';
	import { cn } from '#lib/utils.js';

	/** On or off, taking effect at once. Always used with a label; the position of the key says the state, the accent helps. */
	let {
		checked = $bindable(false),
		loading = false,
		disabled,
		class: className,
		...rest
	}: Omit<HTMLInputAttributes, 'type' | 'role'> & { loading?: boolean } = $props();
</script>

<input
	type="checkbox"
	role="switch"
	data-slot="switch"
	bind:checked
	class={cn(
		"switch surface-well checked:bg-ui-accent before:surface-key relative h-7 w-12 shrink-0 cursor-pointer appearance-none rounded-full before:absolute before:top-[0.1875rem] before:left-[0.1875rem] before:size-[1.375rem] before:rounded-full before:shadow-[inset_0_1px_0_var(--key-highlight),0_2px_0_var(--key-rim),0_3px_6px_-1px_var(--drop)] before:content-[''] checked:before:translate-x-5 data-[state=focus]:outline-ring disabled:cursor-default disabled:opacity-50 data-[state=focus]:outline-2 data-[state=focus]:outline-offset-2",
		/* Waiting shows as a yellow key, also where nothing may move. */
		loading && 'busy-pending before:bg-signal before:bg-none',
		className
	)}
	disabled={disabled || loading}
	aria-busy={loading || undefined}
	{...rest}
/>

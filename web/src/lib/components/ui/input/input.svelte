<script lang="ts">
	import type { HTMLInputAttributes } from 'svelte/elements';
	import { cn } from '#lib/utils.js';

	let {
		value = $bindable(),
		class: className,
		loading = false,
		flat = false,
		disabled,
		...rest
	}: HTMLInputAttributes & { loading?: boolean; flat?: boolean } = $props();
</script>

<input
	data-slot="input"
	bind:value
	class={cn(
		!flat && 'surface-well',
		'placeholder:text-muted-foreground flex h-10 w-full min-w-0 rounded-xl border border-transparent px-3 py-1 text-sm outline-none transition-colors hover:border-input data-[state=hover]:border-input focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40 data-[state=focus]:border-ring data-[state=focus]:ring-2 aria-invalid:border-destructive disabled:opacity-50',
		loading && 'busy-pending',
		className
	)}
	disabled={disabled || loading}
	aria-busy={loading || undefined}
	{...rest}
/>

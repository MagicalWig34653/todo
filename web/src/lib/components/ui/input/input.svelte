<script lang="ts">
	import type { HTMLInputAttributes } from 'svelte/elements';
	import { cn } from '#lib/utils.js';

	let {
		value = $bindable(),
		class: className,
		loading = false,
		flat = false,
		disabled,
		type,
		...rest
	}: HTMLInputAttributes & { loading?: boolean; flat?: boolean } = $props();
</script>

{#if type === 'file'}
	<!-- A file field takes no value from outside (the browser throws), so it is not bound. -->
	<input
		data-slot="input"
		type="file"
		class={cn(
			'text-muted-foreground file:surface-key file:text-foreground flex w-full min-w-0 rounded-xl text-sm file:mr-3 file:h-10 file:cursor-pointer file:rounded-xl file:border-0 file:px-4 file:text-sm file:font-medium focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:outline-none aria-invalid:ring-1 aria-invalid:ring-destructive disabled:opacity-50',
			loading && 'busy-pending',
			className
		)}
		disabled={disabled || loading}
		aria-busy={loading || undefined}
		{...rest}
	/>
{:else}
	<input
		data-slot="input"
		bind:value
		class={cn(
			!flat && 'surface-well',
			'placeholder:text-muted-foreground flex h-10 w-full min-w-0 rounded-xl border border-transparent px-3 py-1 text-sm outline-none transition-colors hover:border-input data-[state=hover]:border-input focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40 data-[state=focus]:border-ring data-[state=focus]:ring-2 aria-invalid:border-destructive disabled:opacity-50',
			loading && 'busy-pending',
			className
		)}
		{type}
		disabled={disabled || loading}
		aria-busy={loading || undefined}
		{...rest}
	/>
{/if}

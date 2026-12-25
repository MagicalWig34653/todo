<script lang="ts">
	import type { HTMLSelectAttributes } from 'svelte/elements';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import { cn } from '#lib/utils.js';

	let {
		value = $bindable(),
		class: className,
		children,
		loading = false,
		disabled,
		...rest
	}: HTMLSelectAttributes & { loading?: boolean } = $props();
</script>

<span class={cn('relative inline-flex min-w-0', className)}>
	<select
		data-slot="select"
		bind:value
		class="surface-key tactile tactile-sm aria-invalid:border-destructive focus-visible:ring-ring/40 h-9 w-full min-w-0 appearance-none rounded-[0.75rem] border border-transparent py-1 pr-8 pl-3 text-sm font-medium outline-none focus-visible:ring-2 disabled:opacity-50"
		disabled={disabled || loading}
		aria-busy={loading || undefined}
		{...rest}
	>
		{@render children?.()}
	</select>
	{#if loading}
		<i class="busy-pending bg-muted-foreground pointer-events-none absolute top-1/2 right-3 size-1.5 -translate-y-1/2 rounded-full" aria-hidden="true"></i>
	{:else}
		<ChevronDown class="text-muted-foreground pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2" aria-hidden="true" />
	{/if}
</span>

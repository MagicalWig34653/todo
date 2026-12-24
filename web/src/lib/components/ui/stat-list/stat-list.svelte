<script lang="ts">
	import { cn } from '#lib/utils.js';

	/** Figures as rows with dotted rules between them; works on a module and on the dark screen. `alert`: something is late. */
	let { items, loading = false, class: className }: { items: { label: string; value: string | number; alert?: boolean }[]; loading?: boolean; class?: string } = $props();
</script>

<dl data-slot="stat-list" class={cn('flex min-w-0 flex-col text-sm', className)} aria-busy={loading || undefined}>
	{#each items as item (item.label)}
		<div class="rule-dotted flex items-baseline justify-between gap-3 py-2">
			<dt class="min-w-0 opacity-75 [overflow-wrap:anywhere]">{item.label}</dt>
			<dd class={['font-mono font-medium tabular-nums', item.alert && 'text-destructive']}>{loading ? '–' : item.value}</dd>
		</div>
	{/each}
</dl>

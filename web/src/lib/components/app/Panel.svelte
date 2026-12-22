<script lang="ts">
	import { getContext, type Snippet } from 'svelte';
	import { cn } from '#lib/utils.js';

	/** Bordered card with optional title row. Used for settings-like groups (account, teams, search metadata). */
	let {
		title,
		description,
		action,
		children,
		class: className
	}: { title?: string; description?: string; action?: Snippet; children?: Snippet; class?: string } = $props();

	// Settings pages already head each section: a card with the same title does not say it again.
	const headed = getContext<(() => string[]) | undefined>('settings.sectionTitles');
	const shownTitle = $derived(title && headed?.().includes(title) ? undefined : title);
</script>

<section class={cn('bg-card text-card-foreground flex flex-col gap-3 rounded-xl border p-4 shadow-card sm:p-5', className)}>
	{#if shownTitle || description || action}
		<div class="flex flex-wrap items-start justify-between gap-2">
			<div class="min-w-0">
				{#if shownTitle}<h3 class="text-base leading-tight font-semibold [overflow-wrap:anywhere]">{shownTitle}</h3>{/if}
				{#if description}<p class="text-muted-foreground text-[13px] not-first:mt-1">{description}</p>{/if}
			</div>
			{#if action}<div class="flex items-center gap-2">{@render action()}</div>{/if}
		</div>
	{/if}
	{@render children?.()}
</section>

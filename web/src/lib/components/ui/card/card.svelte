<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import { t } from '#lib/i18n/index.js';
	import { cn } from '#lib/utils.js';

	/**
	 * Moulded module. With `onclick` or `href` it is something to open and moves like one (theme/motion.css).
	 * `loading` shows a placeholder in the shape of the content, never a bare text.
	 * A card with keys of its own stays a `div`; `lifts` gives it the movement, `signal` the ring of "waits for you", `late` the
	 * ring of "too late" and `hatched` the stripes of "being checked". `done` makes the title (`data-title`) quiet,
	 * `dragging` lifts the card off its column while it is moved.
	 */
	let {
		class: className,
		href,
		onclick,
		disabled = false,
		loading = false,
		lifts = false,
		signal = false,
		late = false,
		hatched = false,
		done = false,
		dragging = false,
		children,
		...rest
	}: HTMLAttributes<HTMLElement> & { href?: string; disabled?: boolean; loading?: boolean; lifts?: boolean; signal?: boolean; late?: boolean; hatched?: boolean; done?: boolean; dragging?: boolean; children?: Snippet } = $props();

	const tag = $derived(href && !disabled ? 'a' : onclick ? 'button' : 'div');
</script>

<svelte:element
	this={tag}
	data-slot="card"
	data-done={done ? '' : undefined}
	data-dragging={dragging ? '' : undefined}
	class={cn(
		'surface-module text-card-foreground block min-w-0 rounded-2xl p-4 text-left',
		tag !== 'div' && 'tactile-card w-full disabled:pointer-events-none disabled:opacity-50',
		lifts && 'tactile-card',
		hatched && 'surface-hatched',
		done && '[&_[data-title]]:text-text-2',
		dragging && 'card-dragging',
		signal ? 'card-ring-signal' : late && 'card-ring-late',
		className
	)}
	href={tag === 'a' ? href : undefined}
	type={tag === 'button' ? 'button' : undefined}
	disabled={tag === 'button' ? disabled || loading : undefined}
	aria-busy={loading || undefined}
	role={loading && tag === 'div' ? 'status' : undefined}
	aria-label={loading ? t('common.loading') : rest['aria-label']}
	{onclick}
	{...rest}
>
	{#if loading}
		<span class="flex flex-col gap-2" aria-hidden="true">
			<span class="bg-muted busy-pending h-3.5 w-3/5 rounded"></span>
			<span class="bg-muted busy-pending h-3 w-2/5 rounded" style:--i={1}></span>
		</span>
	{:else}
		{@render children?.()}
	{/if}
</svelte:element>

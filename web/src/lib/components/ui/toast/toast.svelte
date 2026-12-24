<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import { cn } from '#lib/utils.js';

	/**
	 * Short message on dark glass. With `onclose` it goes by itself after `duration`; with `action` it offers one way back
	 * ("Rückgängig"), whoever shows it then decides how long it stays. Where it sits on the page is up to the caller.
	 */
	let {
		children,
		action,
		onclose,
		duration = 3500,
		class: className,
		...rest
	}: HTMLAttributes<HTMLDivElement> & { children: Snippet; action?: Snippet; onclose?: () => void; duration?: number } = $props();

	$effect(() => {
		if (!onclose) return;
		const timer = setTimeout(onclose, duration);
		return () => clearTimeout(timer);
	});
</script>

<div
	data-slot="toast"
	class={cn('surface-screen flex w-fit max-w-full items-center gap-3 rounded-2xl ps-4 text-sm [&_:focus-visible]:outline-(--screen-ink)!', action ? 'py-1.5 pe-1.5' : 'py-3 pe-4', className)}
	role="status"
	{...rest}
>
	{#if !action}<i class="bg-success-fill size-2.5 shrink-0 rounded-full" aria-hidden="true"></i>{/if}
	<span class="min-w-0 [overflow-wrap:anywhere]">{@render children()}</span>
	{#if action}<span class="shrink-0">{@render action()}</span>{/if}
</div>

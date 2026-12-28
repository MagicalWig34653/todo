<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import { cn } from '#lib/utils.js';

	/**
	 * A message that stays where it belongs: a notice (yellow lamp) or an error (red lamp) with its way out in `action`
	 * ("Nochmal", "Schließen"). An error is announced at once, a notice politely. For what goes by itself use `toast`.
	 */
	let {
		tone = 'note',
		title,
		children,
		action,
		class: className,
		...rest
	}: Omit<HTMLAttributes<HTMLDivElement>, 'title'> & { tone?: 'note' | 'error'; title?: string; children?: Snippet; action?: Snippet } = $props();
</script>

<div data-slot="message" data-tone={tone} class={cn('surface-module flex flex-wrap items-center gap-3 rounded-2xl px-4 py-3 text-sm', className)} role={tone === 'error' ? 'alert' : 'status'} {...rest}>
	<i class={['mt-1 size-2.5 shrink-0 self-start rounded-full', tone === 'error' ? 'bg-alert' : 'bg-signal ring-warning ring-1']} aria-hidden="true"></i>
	<div class="min-w-0 flex-1 basis-44 [overflow-wrap:anywhere]">
		{#if title}<p class="font-semibold">{title}</p>{/if}
		{#if children}<p class={title ? 'text-muted-foreground' : undefined}>{@render children()}</p>{/if}
	</div>
	{#if action}<span class="ms-auto max-w-full min-w-0 [&_button]:h-auto [&_button]:min-h-8 [&_button]:max-w-full [&_button]:shrink [&_button]:whitespace-normal">{@render action()}</span>{/if}
</div>

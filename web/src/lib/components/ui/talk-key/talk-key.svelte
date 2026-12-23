<script lang="ts">
	import type { HTMLButtonAttributes } from 'svelte/elements';
	import Mic from '@lucide/svelte/icons/mic';
	import { cn } from '#lib/utils.js';

	/**
	 * The round, always orange talk key with its short word underneath. `label` is the accessible name, `warning` adds the dot
	 * that says something keeps a conversation from working.
	 */
	let {
		label,
		short,
		warning = false,
		class: className,
		...rest
	}: HTMLButtonAttributes & { label: string; short: string; warning?: boolean } = $props();
</script>

<button type="button" data-slot="talk-key" class={cn('talk-key flex flex-col items-center gap-1.5 rounded-2xl outline-none', className)} aria-label={label} {...rest}>
	<span class="talk-cap tactile relative inline-flex size-13 items-center justify-center rounded-full">
		<Mic class="size-5" aria-hidden="true" />
		{#if warning}<span class="bg-signal ring-background absolute top-0 right-0 size-3 rounded-full ring-2" aria-hidden="true" data-testid="talk-key-warning"></span>{/if}
	</span>
	<span class="text-muted-foreground font-mono text-[12px]/[16.5px]" aria-hidden="true">{short}</span>
</button>

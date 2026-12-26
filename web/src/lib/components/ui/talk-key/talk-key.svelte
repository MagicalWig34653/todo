<script lang="ts">
	import type { HTMLButtonAttributes } from 'svelte/elements';
	import Mic from '@lucide/svelte/icons/mic';
	import { cn } from '#lib/utils.js';

	/**
	 * The round, always orange talk key with its short word underneath (`small`: without the word, for the phone bar). `label` is
	 * the accessible name, `warning` adds the dot that says something keeps a conversation from working.
	 */
	let {
		label,
		short,
		warning = false,
		small = false,
		class: className,
		...rest
	}: HTMLButtonAttributes & { label: string; short?: string; warning?: boolean; small?: boolean } = $props();
</script>

<button type="button" data-slot="talk-key" class={cn('talk-key flex flex-col items-center gap-1.5 rounded-2xl outline-none', className)} aria-label={label} {...rest}>
	<span class={['talk-cap tactile relative inline-flex items-center justify-center rounded-full', small ? 'size-[min(2.75rem,44px)]' : 'size-[3.375rem]']}>
		<Mic class="size-5" aria-hidden="true" />
		{#if warning}<span class="bg-signal ring-background absolute top-0 right-0 size-3 rounded-full ring-2" aria-hidden="true" data-testid="talk-key-warning"></span>{/if}
	</span>
	{#if !small}<span class="text-muted-foreground font-mono text-xs max-xl:text-[0.6875rem] max-xl:tracking-tight" aria-hidden="true">{short}</span>{/if}
</button>

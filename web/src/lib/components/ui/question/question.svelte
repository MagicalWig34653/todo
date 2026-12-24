<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import { Card } from '#lib/components/ui/card/index.js';
	import { Status, type StatusState } from '#lib/components/ui/status/index.js';
	import { cn } from '#lib/utils.js';

	/**
	 * Frame of everything that asks you something (question, review): state with its word, where it belongs, then the text
	 * and the controls. `hatched`: there is something to check first,
	 * `signal`: the ring of "waits for you", where the frame stands among other things.
	 */
	let {
		kind,
		state = 'waiting',
		context,
		hatched = false,
		signal = false,
		head,
		children,
		class: className,
		...rest
	}: HTMLAttributes<HTMLElement> & { kind: string; state?: StatusState; context?: string; hatched?: boolean; signal?: boolean; head?: Snippet; children?: Snippet } = $props();
</script>

<Card {hatched} {signal} class={cn('flex flex-col gap-3 text-sm', className)} {...rest}>
	<div class="min-w-0">
		<Status {state} class="mb-1.5">{kind}</Status>
		{#if context}<p class="text-muted-foreground mb-0.5 text-xs">{context}</p>{/if}
		{@render head?.()}
	</div>
	{@render children?.()}
</Card>

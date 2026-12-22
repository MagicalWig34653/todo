<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import { cn } from '#lib/utils.js';

	/** Message on a page outside the workspace, set into a recess. `error` colours it; pass `role` for screen readers. */
	let { error = false, class: className, children, ...rest }: HTMLAttributes<HTMLParagraphElement> & { error?: boolean; children?: Snippet } = $props();
</script>

<p class={cn('surface-well rounded-xl px-3.5 py-3 text-sm [overflow-wrap:anywhere]', error && 'text-destructive', className)} {...rest}>
	{@render children?.()}
</p>

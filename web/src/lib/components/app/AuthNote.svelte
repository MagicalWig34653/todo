<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import { cn } from '#lib/utils.js';

	/**
	 * Message on a page outside the workspace, set into a recess, with a lamp: red for `error`, green for `ok`, else yellow.
	 * The text always says it too; pass `role` for screen readers.
	 */
	let { error = false, ok = false, class: className, children, ...rest }: HTMLAttributes<HTMLParagraphElement> & { error?: boolean; ok?: boolean; children?: Snippet } = $props();
</script>

<p class={cn('surface-well flex gap-3 rounded-xl px-3.5 py-3 text-sm [overflow-wrap:anywhere]', error && 'text-destructive', className)} {...rest}>
	<i aria-hidden="true" class={cn('mt-1.5 size-2 shrink-0 rounded-full bg-current', error ? 'text-destructive' : ok ? 'text-success' : 'text-warning')} data-testid="note-lamp"></i>
	<span class="min-w-0">{@render children?.()}</span>
</p>

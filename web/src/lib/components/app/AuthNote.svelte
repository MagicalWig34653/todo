<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import { cn } from '#lib/utils.js';

	/**
	 * Message on a page outside the workspace, set into a recess, with a lamp by meaning: red `error`, green `ok`, yellow
	 * `waiting` (running or waiting for you), grey `info`. The text always says it too; pass `role` for screen readers.
	 */
	let { tone = 'info', class: className, children, ...rest }: HTMLAttributes<HTMLParagraphElement> & { tone?: 'info' | 'ok' | 'waiting' | 'error'; children?: Snippet } = $props();

	const LAMP = { info: 'bg-muted-foreground', ok: 'bg-success', waiting: 'bg-signal ring-1 ring-warning', error: 'bg-destructive' };
</script>

<p class={cn('surface-well flex gap-3 rounded-xl px-3.5 py-3 text-sm [overflow-wrap:anywhere]', tone === 'error' && 'text-destructive', className)} {...rest}>
	<i aria-hidden="true" class={cn('mt-1.5 size-2 shrink-0 rounded-full', LAMP[tone])} data-testid="note-lamp" data-tone={tone}></i>
	<span class="min-w-0">{@render children?.()}</span>
</p>

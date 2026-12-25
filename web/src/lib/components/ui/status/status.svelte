<script lang="ts" module>
	import type { Component } from 'svelte';
	import Circle from '@lucide/svelte/icons/circle';
	import CircleCheck from '@lucide/svelte/icons/circle-check';
	import CircleHelp from '@lucide/svelte/icons/circle-question-mark';
	import Contrast from '@lucide/svelte/icons/contrast';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';

	export type StatusState = 'open' | 'progress' | 'waiting' | 'done' | 'late';

	/* Traffic light: grey open, yellow in progress or waiting, green done, red late. Each state has its own symbol, too. */
	const LOOK: Record<StatusState, { icon: Component; chip: string; symbol: string; text: string }> = {
		open: { icon: Circle, chip: 'surface-well text-muted-foreground', symbol: 'text-muted-foreground', text: 'text-muted-foreground' },
		progress: { icon: Contrast, chip: 'surface-well text-foreground', symbol: 'text-warning', text: 'text-foreground' },
		waiting: { icon: CircleHelp, chip: 'bg-signal text-signal-ink font-semibold', symbol: 'text-signal-ink', text: 'text-warning' },
		done: { icon: CircleCheck, chip: 'surface-well text-foreground', symbol: 'text-success-fill', text: 'text-success' },
		late: { icon: TriangleAlert, chip: 'surface-well text-destructive', symbol: 'text-destructive', text: 'text-destructive' }
	};
</script>

<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import { cn } from '#lib/utils.js';

	/**
	 * State of a task or project as symbol and word, never colour alone. `plain`: in a row, where it must read as text and
	 * not as something to press.
	 */
	let { state, plain = false, class: className, children, ...rest }: HTMLAttributes<HTMLSpanElement> & { state: StatusState; plain?: boolean; children: Snippet } = $props();
	const look = $derived(LOOK[state]);
	const Icon = $derived(look.icon);
</script>

<span
	data-slot="status"
	data-state-name={state}
	class={cn('inline-flex max-w-full items-center gap-1.5 text-xs font-medium [overflow-wrap:anywhere]', plain ? look.text : ['rounded-lg px-2 py-1', look.chip], className)}
	{...rest}
>
	<Icon class={cn('size-3.5 shrink-0', plain && state === 'waiting' ? 'text-warning' : look.symbol)} aria-hidden="true" />{@render children()}
</span>

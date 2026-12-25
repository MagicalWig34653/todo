<script lang="ts">
	import type { HTMLTextareaAttributes } from 'svelte/elements';
	import { cn } from '#lib/utils.js';

	/** `flat`: no well, for text that reads like the page until it is edited. */
	let { value = $bindable(), ref = $bindable(null), class: className, flat = false, ...rest }: HTMLTextareaAttributes & { flat?: boolean; ref?: HTMLTextAreaElement | null } = $props();
</script>

<textarea
	bind:this={ref}
	bind:value
	class={cn(
		!flat && 'surface-well min-h-20',
		'placeholder:text-muted-foreground flex w-full rounded-xl border border-transparent px-3 py-2 text-sm outline-none transition-colors hover:border-input focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40 aria-invalid:border-destructive disabled:opacity-50',
		className
	)}
	{...rest}
></textarea>

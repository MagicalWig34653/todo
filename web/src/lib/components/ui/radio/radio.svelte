<script lang="ts">
	import type { HTMLInputAttributes } from 'svelte/elements';
	import { cn } from '#lib/utils.js';

	/** One of several: a lamp in the text colour shows the choice, like the checkbox tick. Group by `name`; the wording is the caller's label. */
	let { class: className, ...rest }: Omit<HTMLInputAttributes, 'type'> = $props();
</script>

<input
	type="radio"
	data-slot="radio"
	class={cn(
		'surface-well border-muted-foreground checked:border-tick-on checked:bg-tick-on border-2 size-[18px] shrink-0 cursor-pointer appearance-none rounded-full disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:outline-destructive aria-invalid:outline-2',
		className
	)}
	{...rest}
/>

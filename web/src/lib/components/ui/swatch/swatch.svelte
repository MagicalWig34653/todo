<script lang="ts">
	import type { HTMLButtonAttributes } from 'svelte/elements';
	import { cn } from '#lib/utils.js';

	/** Round key to pick a colour; the colour is data (project and column colours), the name is in `aria-label`. */
	let { class: className, color, selected = false, ...rest }: HTMLButtonAttributes & { color: string; selected?: boolean } = $props();
</script>

<button
	type="button"
	data-slot="swatch"
	class={cn('tactile-flat size-9 rounded-full border-2', selected ? 'border-foreground' : 'hover:border-muted-foreground data-[state=hover]:border-muted-foreground border-transparent', className)}
	style:background-color={color}
	aria-pressed={selected}
	{...rest}
></button>

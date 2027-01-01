<script lang="ts">
	import { cn } from '#lib/utils.js';
	import Cloud from '@lucide/svelte/icons/cloud';
	import Laptop from '@lucide/svelte/icons/laptop';

	/**
	 * Who answers the assistant: round mark with cloud (API, violet) or laptop (runner, teal). Never colour alone: the icon
	 * differs and the word stands beside it. `muted` = this way cannot answer right now.
	 */
	let { route, muted = false, class: className }: { route: 'api' | 'runner'; muted?: boolean; class?: string } = $props();
	const Icon = $derived(route === 'api' ? Cloud : Laptop);
</script>

<span
	class={cn(
		'text-background inline-flex size-5 shrink-0 items-center justify-center rounded-full',
		muted ? 'bg-muted-foreground' : route === 'api' ? 'bg-route-api' : 'bg-route-runner',
		className
	)}
	data-route={route}
	aria-hidden="true"
>
	<Icon class="size-3" />
</span>

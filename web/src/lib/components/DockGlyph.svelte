<script lang="ts">
	import type { Area } from '#lib/areas.js';

	/** Solid symbols of the phone bar (draft "iPhone App"): they stay readable on glass where thin lines would not. */
	let { area, class: className }: { area: Area; class?: string } = $props();
</script>

<svg viewBox="0 0 24 24" fill="currentColor" class={className} aria-hidden="true">
	{#if area === 'home'}
		<rect x="2.5" y="2.5" width="8.4" height="10.6" rx="2.4" /><rect x="13.1" y="2.5" width="8.4" height="6.2" rx="2.4" /><rect x="13.1" y="10.9" width="8.4" height="10.6" rx="2.4" /><rect x="2.5" y="15.3" width="8.4" height="6.2" rx="2.4" />
	{:else if area === 'tasks'}
		{#each [[4.5, 13], [12, 13], [19.5, 8]] as [y, width] (y)}<circle cx="4.2" cy={y} r="2.5" /><rect x="9.2" y={y - 2} {width} height="4" rx="2" />{/each}
	{:else if area === 'projects'}
		<rect x="2.2" y="2.5" width="5.6" height="19" rx="2.4" /><rect x="9.2" y="2.5" width="5.6" height="12" rx="2.4" /><rect x="16.2" y="2.5" width="5.6" height="15.5" rx="2.4" />
	{:else if area === 'timeline'}
		<rect x="2.2" y="3" width="12" height="4.6" rx="2.3" /><rect x="7" y="9.7" width="13" height="4.6" rx="2.3" /><rect x="11.5" y="16.4" width="10.3" height="4.6" rx="2.3" />
	{:else if area === 'search'}
		<circle cx="10" cy="10" r="6.7" fill="none" stroke="currentColor" stroke-width="3.4" /><path d="M15.6 15.6 21 21" stroke="currentColor" stroke-width="4" stroke-linecap="round" />
	{:else}
		<circle cx="12" cy="7" r="4.6" /><path d="M3.2 21a8.8 7.4 0 0 1 17.6 0z" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round" />
	{/if}
</svg>

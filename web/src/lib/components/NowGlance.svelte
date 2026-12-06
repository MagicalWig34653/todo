<script lang="ts">
	import { onMount } from 'svelte';
	import { nowGlance } from '#lib/nowGlance.svelte.js';
	import NowBlockView from './now/NowBlock.svelte';

	/**
	 * "Jetzt" on the start page: the tiles stand at the top, the sections ("Läuft gerade", "Zuletzt fertig", "Ohne Lebenszeichen")
	 * below "Braucht dich". The tiles instance loads and refreshes for both.
	 */
	let { part, onwaiting }: { part: 'tiles' | 'rest'; onwaiting?: () => void } = $props();
	onMount(() => (part === 'tiles' ? nowGlance.start() : undefined));
</script>

{#if nowGlance.shown}
	<div class="@container"><NowBlockView block={nowGlance.shown} ref={nowGlance.ref} now={nowGlance.now} {part} {onwaiting} /></div>
{/if}

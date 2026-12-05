<script lang="ts">
	import Timestamp from './Timestamp.svelte';

	/**
	 * Quiet audit times on board cards: "erstellt vor 3 Tagen · zuletzt geändert vor 2 Std.". The change part only shows when the
	 * card changed after its creation. In a narrow column the change part wraps onto a second line instead of being cut off.
	 */
	let { created, updated }: { created?: string | null; updated?: string | null } = $props();
	const changed = $derived(!!created && !!updated && Date.parse(updated) - Date.parse(created) >= 1000);
</script>

<p class="text-muted-foreground flex min-w-0 flex-wrap gap-x-1 text-xs" data-tabular data-testid="board-card-times">
	<span class="whitespace-nowrap"><Timestamp value={created} label="time.created" />{#if changed}{' ·'}{/if}</span>{#if changed}<span class="whitespace-nowrap"><Timestamp value={updated} label="time.updated" /></span>{/if}
</p>

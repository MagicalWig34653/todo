<script lang="ts">
	import Timestamp from './Timestamp.svelte';

	/**
	 * Quiet one-line audit times on board cards: "erstellt vor 3 Tagen · geändert vor 2 Std.". The change part only shows
	 * when the card changed noticeably after its creation (more than a minute), so a fresh card keeps one short entry.
	 */
	let { created, updated }: { created?: string | null; updated?: string | null } = $props();
	const changed = $derived(!!created && !!updated && Date.parse(updated) - Date.parse(created) > 60_000);
</script>

<p class="text-muted-foreground h-4 min-w-0 truncate text-xs" data-tabular data-testid="board-card-times">
	<Timestamp value={created} label="time.created" />{#if changed}{' · '}<Timestamp value={updated} label="time.changed" />{/if}
</p>

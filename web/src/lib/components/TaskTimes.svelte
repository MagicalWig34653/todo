<script lang="ts">
	import Timestamp from './Timestamp.svelte';

	/**
	 * Quiet audit times on board cards: "erstellt vor 3 Tagen · geändert vor 2 Std.". The change part only shows when the
	 * card changed after its creation. "geändert" is the short form of "zuletzt geändert" (card details): the long form
	 * does not fit a narrow board column next to "gerade eben". In a narrow column the change part wraps onto a second line instead of being cut off.
	 */
	let { created, updated }: { created?: string | null; updated?: string | null } = $props();
	const changed = $derived(!!created && !!updated && Date.parse(updated) - Date.parse(created) >= 1000);
</script>

<!-- A lane at its narrowest leaves about 116 px: a step smaller there, so "geändert gerade eben" stays whole. -->
<div class="@container min-w-0">
	<p class="text-muted-foreground flex min-w-0 flex-wrap gap-x-1 text-xs @max-[8rem]:text-[11px] @max-[8rem]:tracking-tight" data-tabular data-testid="board-card-times">
		<span class="whitespace-nowrap"><Timestamp value={created} label="time.created" />{#if changed}{' ·'}{/if}</span>{#if changed}<span class="whitespace-nowrap"><Timestamp value={updated} label="time.changed" /></span>{/if}
	</p>
</div>

<script lang="ts">
	import { instant } from '#lib/instant.svelte.js';
	import { NO_PENDING, pendingKey } from '#lib/pendingCards.js';
	import { t } from '#lib/i18n/index.js';
	import { Card } from '#lib/components/ui/card/index.js';

	/** Cards just typed into a quick-add line, shown until the server has made them (they have no id yet, so nothing to press). */
	let { projectID, place }: { projectID: string; place: string } = $props();
	const waiting = $derived(instant.show(pendingKey(projectID), NO_PENDING).filter((x) => x.place === place));
</script>

{#each waiting as x (x.id)}
	<Card class="text-muted-foreground px-3.5 py-3 text-sm font-medium [overflow-wrap:anywhere]" aria-busy="true" title={t('instant.creating')} data-testid="pending-card">{x.title}</Card>
{/each}

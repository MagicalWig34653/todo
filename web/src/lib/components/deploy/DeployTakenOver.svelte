<script lang="ts">
	import { t } from '#lib/i18n/index.js';

	/** Card DE32C0E7: the server change of a closed pull request is in the planned state, so it is uploaded over. */
	let { number }: { number?: number } = $props();
</script>

{#if number !== undefined}
	<p class="text-muted-foreground mt-1 text-xs" data-testid="deploy-taken-over">{number ? t('deploy.takenOver', { n: number }) : t('deploy.takenOverUnknown')}</p>
{/if}

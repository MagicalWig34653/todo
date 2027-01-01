<script lang="ts">
	import { t } from '#lib/i18n/index.js';

	/** The reported numbers of a Zerg card. What was not reported is not shown. */
	let { agents, quotaPercent, note }: { agents?: number | null; quotaPercent?: number | null; note?: string } = $props();
</script>

{#if agents != null || quotaPercent != null}
	<dl class="flex min-w-0 flex-col gap-1 text-sm" data-testid="zerg-facts">
		{#if agents != null}
			<div class="flex flex-wrap justify-between gap-x-3"><dt>{t('mode.agents')}</dt><dd class="ms-auto font-mono font-semibold whitespace-nowrap" data-testid="zerg-agents">{agents}</dd></div>
		{/if}
		{#if quotaPercent != null}
			<div class="flex flex-wrap justify-between gap-x-3"><dt>{t('mode.quota')}</dt><dd class="ms-auto font-mono font-semibold whitespace-nowrap" data-testid="zerg-quota">{t('mode.quotaValue', { used: quotaPercent })}</dd></div>
		{/if}
		{#if note}<div class="text-xs">{note}</div>{/if}
	</dl>
{/if}

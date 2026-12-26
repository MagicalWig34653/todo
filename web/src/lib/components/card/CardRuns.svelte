<script lang="ts">
	import type { JobListItem } from '#lib/api.js';
	import { JOB_STATUS } from '#lib/agentsLogic.js';
	import { t, type MessageKey } from '#lib/i18n/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Status } from '#lib/components/ui/status/index.js';
	import Timestamp from '../Timestamp.svelte';

	/**
	 * Agent runs of the card outside the pipeline (its own runs are in "Ausführung"): state and progress for everybody who may read
	 * the card (ADR 0055). Texts come from the runner and are shown as plain text; runs are stopped in the settings.
	 */
	let { runs, failed = false, onretry }: { runs: JobListItem[]; failed?: boolean; onretry: () => void } = $props();
</script>

<section class="flex min-w-0 flex-col gap-2" aria-labelledby="card-runs-title" data-testid="card-runs">
	<h3 class="label-mono" id="card-runs-title">{t('agents.cardRuns')}</h3>
	{#if failed}
		<div class="flex flex-wrap items-center gap-2 text-sm" role="alert" data-testid="card-runs-failed">
			<span>{t('agents.cardRunsFailed')}</span>
			<Button size="sm" variant="outline" onclick={onretry}>{t('common.retry')}</Button>
		</div>
	{/if}
	{#if runs.length > 0}
	<ul class="surface-module flex flex-col divide-y rounded-2xl">
		{#each runs as r (r.job.id)}
			<li class="flex min-w-0 flex-col gap-1 px-4 py-3" data-testid="card-run" data-state={r.job.state}>
				<div class="flex flex-wrap items-center gap-2">
					<Status state={JOB_STATUS[r.job.state]}>{t(`agents.job.${r.job.state}` as MessageKey)}</Status>
					<span class="text-muted-foreground text-xs">{t(`agents.mode.${r.job.mode}` as MessageKey)}</span>
					{#if r.createdAt}<span class="text-muted-foreground ml-auto text-xs" data-tabular><Timestamp value={r.createdAt} /></span>{/if}
				</div>
				{#if r.job.progress}<p class="[overflow-wrap:anywhere] whitespace-pre-wrap">{r.job.progress}</p>{/if}
			</li>
		{/each}
	</ul>
	{/if}
</section>

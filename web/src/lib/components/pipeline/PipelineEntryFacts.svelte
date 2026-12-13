<script lang="ts">
	import type { PipelineRework, PipelineStation, PipelineStep, PipelineStuck } from '#lib/api.js';
	import { t } from '#lib/i18n/index.js';
	import { trailSteps } from '#lib/pipelineRight.js';
	import { clockTime } from '#lib/pipelineTime.js';

	/** What the orchestrator reported for one entry: verdict, why it hangs, rework and the time of each station change. */
	let { ref, station, stuck, rework, trail }: {
		ref: Date; station?: PipelineStation | null; stuck?: PipelineStuck | null; rework?: PipelineRework | null; trail?: PipelineStep[] | null;
	} = $props();
	const steps = $derived(trailSteps(trail));
</script>

{#if station}
	<p data-testid="pipeline-entry-state">
		{t(`pipelineOverview.state.${station.id}.${station.state}`)}{#if station.round}{' · '}{t('pipelineOverview.round', { round: station.round })}{/if}{#if station.since}{' · '}{t('pipelineOverview.sinceTime', { time: clockTime(station.since, ref) })}{/if}
	</p>
	{#if station.reason}<p class="text-muted-foreground">{station.reason}</p>{/if}
{/if}
{#if stuck}<p class="text-warning-ink font-semibold">{stuck.reason}</p>{/if}
{#if rework}
	<p data-testid="pipeline-entry-rework"><strong>{t('pipelineOverview.rework', { round: rework.round })}</strong>{#if rework.reason}: {rework.reason}{/if}</p>
{/if}
{#if steps.length}
	<div data-testid="pipeline-entry-path">
		<p class="text-muted-foreground mt-1 text-xs font-semibold">{t('pipelineOverview.path')}</p>
		<ol class="text-muted-foreground text-xs">
			{#each steps as step, index (index)}
				<li><time datetime={step.at}>{clockTime(step.at, ref)}</time>{' · '}{t(`pipelineOverview.${step.station}`)}{#if step.result}{' '}{step.result === 'passed' ? '✓' : '✗'}{/if}</li>
			{/each}
		</ol>
	</div>
{/if}

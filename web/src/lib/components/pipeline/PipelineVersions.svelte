<script lang="ts">
	import type { PipelineRelease, PipelineVersion } from '#lib/api.js';
	import { cardDetail } from '#lib/cardDetail.svelte.js';
	import { t } from '#lib/i18n/index.js';
	import { clockTime } from '#lib/clockTime.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import Archive from '@lucide/svelte/icons/archive';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';

	/** "Version" station: per project what was released (the package) and what has been merged since. `cards` lists them (detail). */
	let { releases, ref, cards = false }: { releases: PipelineRelease[]; ref: Date; cards?: boolean } = $props();

	const count = (version: PipelineVersion) => (version.cards?.length ?? 0) + (version.moreCards ?? 0);
	function line(version: PipelineVersion, fallback: 'published' | 'collecting') {
		const state = version.state ?? fallback;
		const time = clockTime(version.since, ref);
		const total = count(version);
		return [
			`${t(`pipelineOverview.${state}`)} ${version.version?.trim() || t('pipelineOverview.noVersion')}`,
			time ? (state === 'published' ? time : t('pipelineOverview.sinceTime', { time })) : '',
			version.cards ? t(total === 1 ? 'pipelineOverview.cardsOne' : 'pipelineOverview.cardsMany', { count: total }) : ''
		].filter(Boolean).join(' · ');
	}
</script>

<ul class="grid gap-1.5">
	{#each releases as release (release.projectID ?? release.project)}
		<li class={['surface-well min-w-0 rounded-xl p-2.5 text-xs [overflow-wrap:anywhere]', release.stuck && 'border-warning border-l-4']} data-testid="pipeline-release">
			<p class="text-sm font-semibold">{release.project}</p>
			{#each [['published', release.published], ['collecting', release.pending]] as const as [kind, version] (kind)}
				{#if version}
					<p class={['mt-1 flex items-start gap-1.5', kind === 'published' ? '' : 'text-muted-foreground']} data-testid={`pipeline-version-${kind}`}>
						{#if kind === 'published'}<Archive class="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />{/if}
						<span>{line(version, kind)}</span>
					</p>
					{#if cards && version.cards?.length}
						<ul class="mt-1 grid gap-1 pl-5">
							{#each version.cards as card, index (card.taskID ?? index)}
								<li>
									{#if card.taskID}<Button variant="link" class="text-foreground h-auto min-h-11 justify-start px-0 text-left text-xs underline underline-offset-2 whitespace-normal" onclick={() => cardDetail.open({ type: 'task', id: card.taskID! })}>{card.card}</Button>
									{:else}{card.card}{/if}
								</li>
							{/each}
							{#if version.moreCards}<li class="text-muted-foreground">{t('pipelineOverview.moreCards', { count: version.moreCards })}</li>{/if}
						</ul>
					{/if}
				{/if}
			{/each}
			{#if release.stuck}
				<p class="text-warning-ink mt-1 flex items-start gap-1.5 font-semibold"><TriangleAlert class="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />{release.stuck.reason}</p>
			{/if}
		</li>
	{/each}
</ul>

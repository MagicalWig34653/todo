<script lang="ts">
	import { Card } from '#lib/components/ui/card/index.js';
	import { t } from '#lib/i18n/index.js';
	import { metricTile, type Metric, type Rating, type Thresholds } from '#lib/usage.js';
	import { Badge, type BadgeVariant } from '#lib/components/ui/badge/index.js';
	import CircleCheck from '@lucide/svelte/icons/circle-check';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
	import OctagonX from '@lucide/svelte/icons/octagon-x';
	import Info from '@lucide/svelte/icons/info';
	import CircleDashed from '@lucide/svelte/icons/circle-dashed';

	let { metrics, thresholds }: { metrics: Metric[]; thresholds: Thresholds } = $props();

	const LOOK: Record<Rating, { variant: BadgeVariant; icon: typeof Info }> = {
		good: { variant: 'success', icon: CircleCheck },
		medium: { variant: 'warning', icon: TriangleAlert },
		bad: { variant: 'destructive', icon: OctagonX },
		info: { variant: 'outline', icon: Info },
		unknown: { variant: 'default', icon: CircleDashed }
	};
</script>

<section aria-labelledby="costs-metrics-title">
	<h3 id="costs-metrics-title" class="label-mono mb-2">{t('usage.metrics.title')}</h3>
	<ul class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
		{#each metrics as metric (metric.id)}
			{@const tile = metricTile(metric, thresholds)}
			{@const Icon = LOOK[tile.rating].icon}
			<li class="flex min-w-0" data-testid="costs-tile" data-metric={tile.id} data-rating={tile.rating}>
				<Card class="flex w-full flex-col gap-1.5">
				<h4 class="text-muted-foreground text-[0.8125rem] font-medium">{tile.label}</h4>
				<div class="flex flex-wrap items-center justify-between gap-2">
					<span class="text-2xl leading-tight font-light tracking-tight" data-tabular>{tile.value}</span>
					<Badge variant={LOOK[tile.rating].variant} data-testid="costs-rating"><Icon aria-hidden="true" />{tile.ratingLabel}</Badge>
				</div>
				<p class="text-muted-foreground text-[0.8125rem] leading-snug">{tile.why}</p>
				</Card>
			</li>
		{/each}
	</ul>
</section>

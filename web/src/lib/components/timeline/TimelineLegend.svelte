<script lang="ts">
	import { t } from '#lib/i18n/index.js';
	import { barTone, shareTone } from './bars.js';

	/** Key to the bars: the same tones as on the timeline, each also told apart by shape. */
	let { arrows = false }: { arrows?: boolean } = $props();
</script>

<ul class="text-muted-foreground mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 px-1 text-xs" data-testid="timeline-legend">
	<li class="flex items-center gap-1.5"><i class={['h-3 w-6 rounded', barTone('done', false, null)]} aria-hidden="true"></i>{t('timeline.legend.done')}</li>
	<li class="flex items-center gap-1.5">
		<i class={['relative h-3 w-6 overflow-hidden rounded', barTone('running', false, 60)]} aria-hidden="true"><span class={['absolute inset-y-0 left-0 w-3/5', shareTone(false)]}></span></i>{t('timeline.legend.running')}
	</li>
	<li class="flex items-center gap-1.5"><i class={['h-3 w-6 rounded', barTone('planned', false, null)]} aria-hidden="true"></i>{t('timeline.legend.planned')}</li>
	<li class="flex items-center gap-1.5"><i class={['h-3 w-6 rounded', barTone('planned', true, null)]} aria-hidden="true"></i>{t('timeline.legend.late')}</li>
	<li class="flex items-center gap-1.5"><i class="bg-foreground size-2.5 rotate-45" aria-hidden="true"></i>{t('timeline.legend.milestone')}</li>
	<li class="flex items-center gap-1.5"><i class="bg-destructive h-3.5 w-0.5" aria-hidden="true"></i>{t('timeline.today')}</li>
	{#if arrows}<li>{t('timeline.legend.arrow')}</li>{/if}
</ul>

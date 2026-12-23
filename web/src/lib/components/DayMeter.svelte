<script lang="ts">
	import { Ticks } from './ui/ticks/index.js';
	import { dayProgress } from '#lib/counts.js';
	import { filledDots } from '#lib/dotMeter.js';
	import { t } from '#lib/i18n/index.js';
	import { workspace } from '#lib/workspace.svelte.js';

	/**
	 * Day gauge of the device rail: how much of today's work is done, as a column of ticks filling from the bottom.
	 * Display only: no pointer, no focus, the numbers are its accessible name.
	 */
	const TICKS = 32;
	/** `strip`: the lying form for phones, above the bottom bar. */
	let { strip = false }: { strip?: boolean } = $props();
	// The day changes under an open app: read the clock again every minute.
	let now = $state(new Date());
	$effect(() => {
		const timer = setInterval(() => (now = new Date()), 60_000);
		return () => clearInterval(timer);
	});
	const day = $derived(dayProgress(workspace.tasks, now));
	const filled = $derived(day.total ? filledDots((day.done / day.total) * 100, TICKS) : 0);
	const loaded = $derived(workspace.tasksLoaded);
	const label = $derived(!loaded ? t('common.loading') : day.total ? t('day.label', { done: day.done, total: day.total }) : t('day.labelNone'));
</script>

{#if strip}
	<div class="device-well day-meter flex w-full cursor-default items-center gap-3 px-3 py-2 select-none" role="img" aria-label={label} title={label} data-testid="day-meter">
		<span class="text-muted-foreground shrink-0 font-mono text-xs" aria-hidden="true">{t('day.title')}</span>
		<Ticks class="min-w-0 flex-1 justify-between overflow-hidden" count={TICKS} percent={day.total ? (day.done / day.total) * 100 : 0} loading={!loaded} aria-hidden="true" />
		<span class="flex shrink-0 items-baseline gap-1 leading-tight" aria-hidden="true">
			{#if loaded && day.total}
				<span class="text-lg font-light tabular-nums" data-testid="day-done">{day.done}</span>
				<span class="text-muted-foreground font-mono text-xs">{t('day.of', { total: day.total })}</span>
			{:else if loaded}
				<span class="text-muted-foreground font-mono text-xs">{t('day.none')}</span>
			{/if}
		</span>
	</div>
{:else}
<div class="device-well day-meter flex min-h-0 w-full flex-1 cursor-default flex-col items-center gap-2 overflow-hidden px-1 py-3 select-none" role="img" aria-label={label} title={label} data-testid="day-meter">
	<span class="text-muted-foreground font-mono text-xs" aria-hidden="true">{t('day.title')}</span>
	<!-- Bottom up: the first tick is the lowest one; on a low window the ticks shrink together. -->
	<span class="flex min-h-0 w-full flex-1 flex-col-reverse items-center gap-[3px] overflow-hidden [@media(max-height:520px)]:invisible" aria-hidden="true">
		{#each { length: TICKS }, i (i)}
			<i style:--i={i} class={['tick block h-1 min-h-px w-6 shrink rounded-sm', i < filled ? 'bg-ui-accent' : i === filled && loaded && day.total > 0 ? 'bg-foreground' : 'bg-foreground/15']} data-on={i < filled ? '' : undefined}></i>
		{/each}
	</span>
	<span class="flex flex-col items-center text-center leading-tight" aria-hidden="true">
		{#if loaded && day.total}
			<span class="text-[1.375rem] font-light tabular-nums" data-testid="day-done">{day.done}</span>
			<span class="text-muted-foreground font-mono text-xs">{t('day.of', { total: day.total })}</span>
		{:else if loaded}
			<span class="text-muted-foreground font-mono text-xs">{t('day.none')}</span>
		{/if}
	</span>
</div>
{/if}

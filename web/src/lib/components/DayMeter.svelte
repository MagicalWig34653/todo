<script lang="ts">
	import { Ticks } from './ui/ticks/index.js';
	import { dayProgress } from '#lib/counts.js';
	import { filledDots } from '#lib/dotMeter.js';
	import { t } from '#lib/i18n/index.js';
	import { workspace } from '#lib/workspace.svelte.js';

	/**
	 * Day gauge: how much of today's work is done, as black ticks with a yellow one for "now". On the device rail a column
	 * filling from the bottom; `strip`: the lying form for phones, `count` ticks wide. Display only: no pointer, no focus, the
	 * numbers are its accessible name.
	 */
	let { strip = false, count = 36 }: { strip?: boolean; count?: number } = $props();
	/** The rail shows as many ticks as fit, up to the 44 of the draft (4 px each, 5 px apart). */
	const MAX = 44;
	let room = $state(0);
	const ticks = $derived(strip ? count : Math.max(0, Math.min(MAX, Math.floor((room + 5) / 9))));
	// The day changes under an open app: read the clock again every minute.
	let now = $state(new Date());
	$effect(() => {
		const timer = setInterval(() => (now = new Date()), 60_000);
		return () => clearInterval(timer);
	});
	const day = $derived(dayProgress(workspace.tasks, now));
	const percent = $derived(day.total ? (day.done / day.total) * 100 : 0);
	const loaded = $derived(workspace.tasksLoaded);
	/** The yellow tick stands on the first open one; a finished day has none. */
	const marks = $derived<Record<number, 'signal'>>(loaded && day.total > 0 && day.done < day.total ? { [filledDots(percent, ticks)]: 'signal' } : {});
	const label = $derived(!loaded ? t('common.loading') : day.total ? t('day.label', { done: day.done, total: day.total }) : t('day.labelNone'));
</script>

{#if strip}
	<!-- "Heute" goes first when the strip is narrow; the column never grows past its place. -->
	<div class="@container grid min-w-0 flex-1 cursor-default grid-cols-[minmax(0,1fr)] gap-[5px] select-none" role="img" aria-label={label} title={label} data-testid="day-meter">
		<span class="flex flex-wrap justify-between gap-x-2 font-mono text-[length:min(0.75rem,12px)] leading-tight" aria-hidden="true">
			<span class={['text-muted-foreground whitespace-nowrap', loaded && !day.total ? '@max-[9rem]:hidden' : '@max-[7rem]:hidden']}>{t('day.title')}</span>
			{#if loaded && day.total}<span class="text-foreground"><span data-testid="day-done">{day.done}</span>&nbsp;{t('day.of', { total: day.total })}</span>
			{:else if loaded}<span class="text-foreground">{t('day.none')}</span>{/if}
		</span>
		<Ticks class="justify-between gap-px [&_i]:h-3.5 [&_i]:w-[3.5px] max-[22rem]:[&_i]:w-[2.5px]" count={ticks} {percent} {marks} loading={!loaded} aria-hidden="true" />
	</div>
{:else}
	<div class="device-well flex min-h-0 w-12 flex-1 cursor-default flex-col items-center gap-3 overflow-hidden py-3.5 select-none xl:w-[3.375rem]" role="img" aria-label={label} title={label} data-testid="day-meter">
		<span class="text-muted-foreground font-mono text-xs" aria-hidden="true">{t('day.title')}</span>
		<!-- Bottom up: the first tick is the lowest one; a low window shows fewer. -->
		<span class="flex min-h-0 w-full flex-1 items-center justify-center overflow-hidden" bind:clientHeight={room} aria-hidden="true">
			<Ticks class="h-auto gap-[5px] [&_i]:h-1 [&_i]:w-[22px]" vertical count={ticks} {percent} {marks} loading={!loaded} />
		</span>
		<span class="flex flex-col items-center text-center leading-tight" aria-hidden="true">
			{#if loaded && day.total}
				<span class="text-[1.375rem] leading-[1.1] font-light tabular-nums" data-testid="day-done">{day.done}</span>
				<span class="text-muted-foreground font-mono text-xs">{t('day.of', { total: day.total })}</span>
			{:else if loaded}
				<span class="text-muted-foreground font-mono text-xs">{t('day.none')}</span>
			{/if}
		</span>
	</div>
{/if}

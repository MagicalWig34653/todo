<script lang="ts">
	import type { SharedSeats } from '#lib/api.js';
	import { groupSeats, isStale, lastReportText, ownerOnlyText, sharedIntroText, sharedNoSeatsText, sharedSeatCounts, sharedStaleText, sharedTitle, summaryText } from '#lib/seats.js';
	import { situationLine } from '#lib/seatsSituation.js';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
	import SeatGroups from './SeatGroups.svelte';
	import QueueTile from './QueueTile.svelte';
	import { queueCountText, sharedQueueView } from '#lib/seatsQueue.js';
	import { t } from '#lib/i18n/index.js';

	/**
	 * Seats a team member shares (ADR 0049): count line instead of the quota header, the seat tiles, the stale note.
	 * `primary`: the page head already names owner and team and shows the last report, so the section has no heading of its own.
	 */
	let { block, ref, primary = false }: { block: SharedSeats; ref: Date; primary?: boolean } = $props();

	const groups = $derived(groupSeats(block.seats));
	// Same line as the owner's (Abnahme f-4db85d4a R4 A1): seats the Brain reports only as a number count too, named "ohne Kachel".
	const counts = $derived(sharedSeatCounts(block));
	const summary = $derived(summaryText(counts));
	const hiddenSeats = $derived(counts.hiddenRunning ?? 0);
	const line = $derived(situationLine({ unknown: 0, hidden: hiddenSeats }));
	const stale = $derived(isStale(block, ref));
	const headingID = $derived(`seats-shared-${block.ownerID}`);
	/** The owner's queue as the server filtered it (C10D41E1, chapter seats): numbers, type, priority, deadline; no buttons. */
	const queue = $derived(sharedQueueView(block.queue));
	const checking = $derived(block.checking ?? 0);
	const hasQueue = $derived(queue.ranked.length + queue.stuck.length + checking > 0);
	const hasOther = $derived([...queue.ranked.map((r) => r.entry), ...queue.stuck].some((e) => e.otherProject));
	const queueID = $derived(`seats-shared-queue-${block.ownerID}`);
</script>

<section
	class={['flex flex-col gap-4', !primary && 'border-t pt-6']}
	aria-labelledby={primary ? undefined : headingID}
	aria-label={primary ? sharedTitle(block) : undefined}
	data-testid="seats-shared"
	data-owner={block.ownerName}
>
	{#if !primary}
		<div class="flex flex-col gap-1">
			<div class="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
				<h3 id={headingID} class="text-lg font-semibold [overflow-wrap:anywhere]" data-testid="seats-shared-title">{sharedTitle(block)}</h3>
				<span class="text-muted-foreground text-[13px]" data-testid="seats-shared-last-report">{lastReportText(block.updatedAt, ref)}</span>
			</div>
			<p class="text-muted-foreground text-sm [overflow-wrap:anywhere]" data-testid="seats-shared-intro">{sharedIntroText(block)}</p>
		</div>
	{/if}
	{#if stale}
		<div class="bg-warning-soft text-warning-ink border-warning/40 flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-sm" role="status" data-testid="seats-stale">
			<TriangleAlert class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
			<p><span class="font-semibold">{lastReportText(block.updatedAt, ref)}</span> {sharedStaleText(block.ownerName)}</p>
		</div>
	{/if}
	<p class="flex flex-wrap items-baseline gap-x-3 gap-y-0.5" data-testid="seats-shared-counts">
		<span class="text-sm"
			><span class="font-medium" data-testid="seats-summary">{summary}</span>{#if hiddenSeats > 0}<span class="font-medium" data-testid="situation-hidden" data-count={hiddenSeats}
					>{' · '}{t('seats.situation.hiddenPart', { count: hiddenSeats })}</span
				><span class="text-muted-foreground" data-testid="situation-note">. {line.note}</span>{/if}</span
		>
		<span class="text-muted-foreground text-xs" data-testid="seats-owner-only">{ownerOnlyText(block.ownerName)}</span>
	</p>
	<div class={['grid grid-cols-1 gap-8', hasQueue && '@4xl:grid-cols-[minmax(0,1fr)_minmax(18rem,20rem)] @4xl:gap-6']}>
		<div class="@container min-w-0">
			{#if groups.length === 0}
				<p class="text-muted-foreground text-sm" data-testid="seats-none">{sharedNoSeatsText(block.ownerName)}</p>
			{:else}
				<SeatGroups {groups} {ref} level={primary ? 3 : 4} idPrefix="seats-shared-{block.ownerID}" owner={block.ownerName} />
			{/if}
		</div>
		{#if hasQueue}
			<section class="flex min-w-0 flex-col gap-3" aria-labelledby={queueID} data-testid="seats-queue">
				<div class="flex flex-col gap-1">
					<svelte:element this={primary ? 'h3' : 'h4'} id={queueID} class="text-lg font-semibold">
						{t('seats.queue.title')} <span class="text-muted-foreground text-sm font-normal whitespace-nowrap">({queueCountText(queue)})</span>
					</svelte:element>
					<p class="text-muted-foreground text-sm" data-testid="queue-member-hint">{t('seats.queue.memberHint', { owner: block.ownerName })}</p>
					{#if hasOther}<p class="text-muted-foreground text-sm" data-testid="queue-other-hint">{t('seats.queue.otherHint', { owner: block.ownerName })}</p>{/if}
				</div>
				{#if queue.ranked.length > 0}
					<ol class="flex flex-col gap-2.5" data-testid="queue-order" aria-label={t('seats.queue.order')}>
						{#each queue.ranked as r (r.number)}<QueueTile entry={r.entry} number={r.number} {ref} owner={block.ownerName} />{/each}
					</ol>
				{/if}
				{#if queue.stuck.length > 0}
					<ul class="flex flex-col gap-2.5" data-testid="queue-stuck" aria-label={t('seats.queue.stuck')}>
						{#each queue.stuck as e (e.position)}<QueueTile entry={e} {ref} owner={block.ownerName} />{/each}
					</ul>
				{/if}
				{#if checking > 0}
					<p class="text-muted-foreground text-sm" data-testid="queue-checking-count">
						{checking === 1 ? t('seats.queue.checkingCountOne') : t('seats.queue.checkingCount', { count: checking })}
					</p>
				{/if}
			</section>
		{/if}
	</div>
</section>

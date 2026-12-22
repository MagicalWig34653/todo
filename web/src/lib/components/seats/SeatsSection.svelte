<script lang="ts">
	import type { SeatInstant, SeatsTeamVisibility } from '#lib/api.js';
	import { t } from '#lib/i18n/index.js';
	import LoadingPlaceholder from '../LoadingPlaceholder.svelte';
	import { navigate } from '#lib/navigate.js';
	import { useSeatsData } from '#lib/seatsData.svelte.js';
	import { instantSlot } from '#lib/seatsQueue.js';
	import { idleWithWorkText } from '#lib/seatsSituation.js';
	import { groupSeats, isStale, lastReportText, seatCounts, seatsLayout, seatsView, sharedIntroText, withInstant } from '#lib/seats.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import Explainer from '../app/Explainer.svelte';
	import SeatsHeader from './SeatsHeader.svelte';
	import SeatGroups from './SeatGroups.svelte';
	import SeatsVisibility from './SeatsVisibility.svelte';
	import SharedSeatsBlock from './SharedSeatsBlock.svelte';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
	import OctagonAlert from '@lucide/svelte/icons/octagon-alert';
	import Workflow from '@lucide/svelte/icons/workflow';

	const seats = useSeatsData();
	const ref = $derived(seats.ref);
	const layout = $derived(seatsLayout(seats.data ?? { snapshot: null }));
	const snapshot = $derived(layout.own);
	const primary = $derived(layout.primary);
	const mode = $derived(seatsView(snapshot, ref));
	const reportedAt = $derived(snapshot?.updatedAt ?? primary?.updatedAt ?? null);
	const reportStale = $derived(primary ? isStale(primary, ref) : mode === 'stale');
	const visibleTo = $derived(snapshot ? (seats.data?.visibleTo ?? []) : []);
	const setVisibleTo = (visibleTo: SeatsTeamVisibility[]) => seats.update({ visibleTo });
	const assignment = $derived(seats.data?.instant ?? null);
	const setAssignment = (instant: SeatInstant | null) => seats.update({ instant });
	const ownSeats = $derived(snapshot ? withInstant(snapshot.seats, assignment) : []);
	const groups = $derived(groupSeats(ownSeats));
	const counts = $derived(seatCounts(assignment ? ownSeats : (snapshot?.seats ?? []), snapshot?.header));
	const idle = $derived(idleWithWorkText(snapshot?.header));
	const byHand = $derived({ assignment, onchange: setAssignment, offer: !snapshot || !instantSlot(snapshot).starting });
</script>

<section class="@container/seats" aria-labelledby="seats-heading" data-testid="seats-view">
	<header class="mb-4 flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
		<div class="min-w-0">
			<h3 id="seats-heading" class="text-lg font-semibold" data-testid="seats-heading">{t('seats.title')}</h3>
			<Explainer class="mt-1" text={primary ? sharedIntroText(primary) : t('seats.hint')} />
			{#if visibleTo.length > 0}<SeatsVisibility list={visibleTo} onchange={setVisibleTo} />{/if}
		</div>
		<div class="flex shrink-0 flex-wrap items-center gap-2">
			{#if reportedAt && !reportStale}
				<!-- The page head already says "Live"; here only how old the Brain's report is. -->
				<span class="text-muted-foreground text-[13px]" role="status" aria-live="polite" data-testid="seats-last-report">{lastReportText(reportedAt, ref)}</span>
			{/if}
			{#if snapshot}
				<Button href="/pipeline" variant="outline" class="min-h-11" onclick={(event) => {
					if (event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
					event.preventDefault();
					navigate({ view: 'pipeline' });
				}}>
					<Workflow aria-hidden="true" />{t('nav.pipeline')}
				</Button>
			{/if}
		</div>
	</header>

	{#if seats.loading && !seats.data}
		<!-- Shape of the content: four quota boxes, then seat tiles. -->
		<LoadingPlaceholder label={t('seats.loading')} testid="seats-loading" blocks={['h-16', 'h-16', 'h-16', 'h-16', 'col-span-2 h-28', 'col-span-2 h-28']} />
	{:else if !seats.data}
		<div role="alert" class="flex flex-col items-start gap-2" data-testid="seats-error">
			<p class="text-sm">{t('seats.error')}</p>
			<Button variant="outline" class="max-menu:h-10" onclick={() => seats.load()}>{t('seats.retry')}</Button>
		</div>
	{:else}
		{#if seats.failed}<p class="text-warning-ink mb-3 text-sm" role="alert" data-testid="seats-refresh-failed">{t('seats.errorStale')}</p>{/if}
		{#if layout.empty}
			<div data-testid="seats-empty">
				<p class="text-sm font-medium">{t('seats.empty')}</p>
				<p class="text-muted-foreground text-sm">{t('seats.emptyHint')}</p>
			</div>
		{:else if primary}
			<SharedSeatsBlock block={primary} {ref} primary />
		{:else if snapshot}
			{#if mode === 'stale'}
				<div class="bg-warning-soft text-warning-ink border-warning/40 mb-4 flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-sm" role="status" data-testid="seats-stale">
					<TriangleAlert class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
					<p><span class="font-semibold">{lastReportText(snapshot.updatedAt, ref)}</span> {t('seats.staleNote')}</p>
				</div>
			{/if}
			<SeatsHeader header={snapshot.header} {counts} {ref} />
			{#if snapshot.header.hiddenRunning}
				<p class="text-muted-foreground mb-4 text-sm" data-testid="situation-hidden" data-count={snapshot.header.hiddenRunning}>
					{t('seats.hiddenRunning', { count: snapshot.header.hiddenRunning })}
				</p>
			{/if}
			{#if idle}
				<p class="border-red-700/40 bg-red-700/10 text-red-700 dark:border-red-300/40 dark:bg-red-400/15 dark:text-red-300 mb-4 flex items-start gap-2 rounded-xl border p-3 text-sm [overflow-wrap:anywhere]" role="status" data-testid="seats-idle-with-work">
					<OctagonAlert class="size-4 shrink-0" aria-hidden="true" />{idle}
				</p>
			{/if}
			<div class="@container min-w-0">
				{#if groups.length === 0}
					<p class="text-muted-foreground text-sm" data-testid="seats-none">{t('seats.noSeats')}</p>
				{:else}
					<SeatGroups {groups} {ref} instant={byHand} capacity level={3} />
				{/if}
			</div>
		{/if}
		{#if layout.sections.length > 0}
			<div class="mt-8 flex flex-col gap-8">
				{#each layout.sections as block (block.ownerID)}<SharedSeatsBlock {block} {ref} />{/each}
			</div>
		{/if}
	{/if}
</section>

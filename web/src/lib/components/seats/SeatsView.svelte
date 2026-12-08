<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import { rememberView, seenView, viewStamp } from '#lib/viewCache.js';
	import { api, type SeatInstant, type SeatsResponse, type SeatsTeamVisibility } from '#lib/api.js';
	import { t } from '#lib/i18n/index.js';
	import { liveRefresh, startLiveRefresh } from '#lib/liveRefresh.js';
	import { allowRefetch, serverClock } from '#lib/now.js';
	import { queueView, instantSlot } from '#lib/seatsQueue.js';
	import { auth } from '#lib/auth.svelte.js';
	import { ordersView, situationCounts, waitingForMe, waitsForMe } from '#lib/seatsSituation.js';
	import { groupSeats, isStale, lastReportText, seatCounts, seatsLayout, seatsView, sharedIntroText, summaryText, withInstant } from '#lib/seats.js';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import PageHeader from '../app/PageHeader.svelte';
	import EmptyState from '../app/EmptyState.svelte';
	import SeatsHeader from './SeatsHeader.svelte';
	import SeatGroups from './SeatGroups.svelte';
	import SeatsVisibility from './SeatsVisibility.svelte';
	import SharedSeatsBlock from './SharedSeatsBlock.svelte';
	import SeatsQueue from './SeatsQueue.svelte';
	import SituationHead from './SituationHead.svelte';
	import BrainOrders from './BrainOrders.svelte';
	import Armchair from '@lucide/svelte/icons/armchair';
	import Radio from '@lucide/svelte/icons/radio';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';

	const seen = seenView<{ data: SeatsResponse; at: number }>('seats');
	let data = $state<SeatsResponse | null>(seen?.data ?? null);
	let failed = $state(false);
	let loading = $state(true);
	/** Re-evaluates relative ages without refetching (every 30 s). */
	let now = $state(new Date());
	let lastFetchAt: number | null = seen?.at ?? null;

	/** Relative texts follow the server clock (kept running between fetches), not the device clock. */
	const ref = $derived(data && lastFetchAt !== null ? serverClock(data.serverTime, lastFetchAt, now.getTime()) : now);
	/** Own seats on top, then the seats team members share (ADR 0049); without own seats the first shared block takes the page head. */
	const layout = $derived(seatsLayout(data ?? { snapshot: null }));
	const snapshot = $derived(layout.own);
	const primary = $derived(layout.primary);
	const mode = $derived(seatsView(snapshot, ref));
	const reportedAt = $derived(snapshot?.updatedAt ?? primary?.updatedAt ?? null);
	/** An old report gets no green "Live" next to it, and its age stands once, in the yellow note (Abnahme R2 M1, R3 N2). */
	const reportStale = $derived(primary ? isStale(primary, ref) : mode === 'stale');
	const visibleTo = $derived(snapshot ? (data?.visibleTo ?? []) : []);
	function setVisibleTo(next: SeatsTeamVisibility[]) {
		if (data) data = { ...data, visibleTo: next };
	}
	const assignment = $derived(data?.instant ?? null);
	function setAssignment(next: SeatInstant | null) {
		if (data) data = { ...data, instant: next };
	}
	const ownSeats = $derived(snapshot ? withInstant(snapshot.seats, assignment) : []);
	/** Situation picture (card 42EBA1D0): the four head numbers, and the filter "Wartet auf mich" (card 382D5679). */
	const me = $derived(auth.user?.id ?? null);
	/** Numbers follow the Brain's report; the instant seat that is only offered counts once a card waits on it. */
	const counted = $derived(assignment ? ownSeats : (snapshot?.seats ?? []));
	const situation = $derived(situationCounts(counted, snapshot?.header));
	const mine = $derived(waitingForMe(snapshot?.seats ?? [], me));
	const overdueOrders = $derived(snapshot ? ordersView(snapshot.orders, ref).overdue : 0);
	let onlyMine = $state(false);
	const shownSeats = $derived(snapshot ? (onlyMine ? ownSeats.filter((s) => waitsForMe(s, me)) : ownSeats) : []);
	const groups = $derived(groupSeats(shownSeats));
	const counts = $derived(seatCounts(counted, snapshot?.header));
	/** While a job from the queue is promised to the instant seat, no card is offered by hand (one thing at a time). */
	const byHand = $derived({ assignment, onchange: setAssignment, offer: !snapshot || !instantSlot(snapshot).starting });
	/** Numbered entries for the jump link on the phone (the queue sits below the seats there). */
	const waiting = $derived(snapshot ? queueView(snapshot).ranked.length : 0);
	function setSnapshot(next: typeof snapshot) {
		if (data && next) data = { ...data, snapshot: next };
	}

	async function load() {
		const stamp = viewStamp();
		try {
			const next = await api.seats();
			lastFetchAt = Date.now();
			rememberView('seats', { data: next, at: lastFetchAt }, stamp);
			data = next;
			failed = false;
			now = new Date();
		} catch {
			failed = true;
		} finally {
			loading = false;
		}
	}
	async function refresh() {
		if (!allowRefetch(lastFetchAt, Date.now(), liveRefresh.mode === 'poll' ? 'poll' : 'live')) return;
		await load();
	}

	let ticker: ReturnType<typeof setInterval> | undefined;
	onMount(() => {
		void load();
		const unsubscribe = startLiveRefresh(refresh);
		ticker = setInterval(() => (now = new Date()), 30_000);
		return () => {
			unsubscribe();
		};
	});
	onDestroy(() => clearInterval(ticker));
</script>

<div class="@container/seats" data-testid="seats-view">
	<PageHeader title={t('seats.title')} description={primary ? sharedIntroText(primary) : t('seats.hint')} testid="view-heading">
		{#snippet actions()}
			{#if reportedAt && !reportStale}
				<span class="inline-flex flex-wrap items-center gap-1.5" role="status" aria-live="polite">
					<!-- A failed refresh shows the last known state: not "Live" (Abnahme R3, M1). -->
					{#if !failed}<Badge variant="success" data-testid="seats-live"><Radio class="size-3" aria-hidden="true" />{t('seats.live')}</Badge>{/if}
					<span class="text-muted-foreground text-[13px]" data-testid="seats-last-report">{lastReportText(reportedAt, ref)}</span>
				</span>
			{/if}
		{/snippet}
		{#snippet below()}
			{#if visibleTo.length > 0}<SeatsVisibility list={visibleTo} onchange={setVisibleTo} />{/if}
		{/snippet}
	</PageHeader>

	{#if loading && !data}
		<p class="text-muted-foreground text-sm" role="status" data-testid="seats-loading">{t('seats.loading')}</p>
	{:else if !data}
		<div role="alert" class="flex flex-col items-start gap-2" data-testid="seats-error">
			<p class="text-sm">{t('seats.error')}</p>
			<Button variant="outline" class="max-menu:h-10" onclick={() => load()}>{t('seats.retry')}</Button>
		</div>
	{:else}
		{#if failed}<p class="text-warning-ink mb-3 text-sm" role="alert" data-testid="seats-refresh-failed">{t('seats.errorStale')}</p>{/if}
		{#if layout.empty}
			<div data-testid="seats-empty">
				<EmptyState title={t('seats.empty')} icon={Armchair}><p>{t('seats.emptyHint')}</p></EmptyState>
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
			{#if waiting > 0}
				<a
					href="#warteschlange"
					class="text-ui-accent-ink mb-4 inline-flex min-h-10 items-center text-sm font-medium underline underline-offset-4 @4xl/seats:hidden"
					data-testid="queue-jump">{t('seats.queue.jump', { count: waiting })}</a
				>
			{/if}
			<!-- What runs comes first (Abnahme B9): head numbers, then the tiles; orders and quota below, overdue orders linked from the head. -->
			<SituationHead counts={situation} header={snapshot.header} {mine} {onlyMine} ontoggle={() => (onlyMine = !onlyMine)} {overdueOrders} summary={summaryText(counts)} />
			<!-- Seats left, queue right (Lino's choice A); on the phone the queue sits below the seats (card 15E7AF83). -->
			<div class="grid grid-cols-1 gap-8 @4xl/seats:grid-cols-[minmax(0,1fr)_minmax(18rem,20rem)] @4xl/seats:gap-6" data-testid="seats-columns">
				<div class="@container min-w-0">
					{#if onlyMine && groups.length === 0}
						<p class="text-muted-foreground text-sm" data-testid="seats-none-mine">{t('seats.waitingForMeNone')}</p>
					{:else if groups.length === 0}
						<p class="text-muted-foreground text-sm" data-testid="seats-none">{t('seats.noSeats')}</p>
					{:else}
						<SeatGroups {groups} {ref} {me} instant={byHand} />
					{/if}
				</div>
				<SeatsQueue {snapshot} {ref} {assignment} onupdate={setSnapshot} />
			</div>
			<div class="mt-8 flex flex-col gap-6">
				<BrainOrders orders={snapshot.orders ?? []} {ref} />
				<SeatsHeader header={snapshot.header} {counts} {ref} summary={false} />
			</div>
		{/if}
		{#if layout.sections.length > 0}
			<div class="mt-8 flex flex-col gap-8">
				{#each layout.sections as block (block.ownerID)}<SharedSeatsBlock {block} {ref} />{/each}
			</div>
		{/if}
	{/if}
</div>

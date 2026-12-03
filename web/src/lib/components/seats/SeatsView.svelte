<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import { api, type SeatsResponse } from '#lib/api.js';
	import { t } from '#lib/i18n/index.js';
	import { liveRefresh, startLiveRefresh } from '#lib/liveRefresh.js';
	import { allowRefetch, serverClock } from '#lib/now.js';
	import { groupSeats, groupTitle, lastReportText, seatCounts, seatsView } from '#lib/seats.js';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import PageHeader from '../app/PageHeader.svelte';
	import EmptyState from '../app/EmptyState.svelte';
	import SeatsHeader from './SeatsHeader.svelte';
	import SeatTile from './SeatTile.svelte';
	import Armchair from '@lucide/svelte/icons/armchair';
	import Radio from '@lucide/svelte/icons/radio';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';

	let data = $state<SeatsResponse | null>(null);
	let failed = $state(false);
	let loading = $state(true);
	let live = $state(false);
	/** Re-evaluates relative ages without refetching (every 30 s). */
	let now = $state(new Date());
	let lastFetchAt: number | null = null;

	/** Relative texts follow the server clock (kept running between fetches), not the device clock. */
	const ref = $derived(data && lastFetchAt !== null ? serverClock(data.serverTime, lastFetchAt, now.getTime()) : now);
	const snapshot = $derived(data?.snapshot ?? null);
	const mode = $derived(seatsView(snapshot, ref));
	const groups = $derived(snapshot ? groupSeats(snapshot.seats) : []);
	const counts = $derived(seatCounts(snapshot?.seats ?? [], snapshot?.header));

	async function load() {
		try {
			const next = await api.seats();
			lastFetchAt = Date.now();
			data = next;
			failed = false;
			now = new Date();
			live = liveRefresh.mode === 'live';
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
		const unmode = liveRefresh.onMode((m) => {
			if (data) live = m === 'live';
		});
		ticker = setInterval(() => (now = new Date()), 30_000);
		return () => {
			unsubscribe();
			unmode();
		};
	});
	onDestroy(() => clearInterval(ticker));
</script>

<div class="@container" data-testid="seats-view">
	<PageHeader title={t('seats.title')} description={t('seats.hint')} testid="view-heading">
		{#snippet actions()}
			{#if snapshot}
				<span class="inline-flex flex-wrap items-center gap-1.5" role="status" aria-live="polite">
					<Badge variant="success" data-testid="seats-live"><Radio class="size-3" aria-hidden="true" />{live ? t('seats.live') : t('seats.liveAuto')}</Badge>
					<span class="text-muted-foreground text-[13px]" data-testid="seats-last-report">{lastReportText(snapshot.updatedAt, ref)}</span>
				</span>
			{/if}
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
		{#if failed}<p class="text-warning mb-3 text-sm" role="alert" data-testid="seats-refresh-failed">{t('seats.errorStale')}</p>{/if}
		{#if !snapshot}
			<div data-testid="seats-empty">
				<EmptyState title={t('seats.empty')} icon={Armchair}><p>{t('seats.emptyHint')}</p></EmptyState>
			</div>
		{:else}
			{#if mode === 'stale'}
				<div class="bg-warning-soft text-warning border-warning/40 mb-4 flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-sm" role="status" data-testid="seats-stale">
					<TriangleAlert class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
					<p><span class="font-semibold">{lastReportText(snapshot.updatedAt, ref)}</span> {t('seats.staleNote')}</p>
				</div>
			{/if}
			<SeatsHeader header={snapshot.header} {counts} {ref} />
			{#if groups.length === 0}
				<p class="text-muted-foreground text-sm" data-testid="seats-none">{t('seats.noSeats')}</p>
			{:else}
				<div class="flex flex-col gap-6" data-testid="seats-groups">
					{#each groups as g (g.kind)}
						<section aria-labelledby="seats-group-{g.kind}" data-testid="seats-group" data-kind={g.kind}>
							<h3 id="seats-group-{g.kind}" class="mb-2 text-base font-semibold">{groupTitle(g.kind, g.seats.length)}<span class="text-muted-foreground ml-2 text-sm font-normal">({g.seats.length})</span></h3>
							<ul class="grid grid-cols-1 gap-3 @xl:grid-cols-2" aria-labelledby="seats-group-{g.kind}">
								{#each g.seats as seat (seat.id)}<SeatTile {seat} {ref} />{/each}
							</ul>
						</section>
					{/each}
				</div>
			{/if}
		{/if}
	{/if}
</div>

<script lang="ts">
	import { onMount, tick, untrack } from 'svelte';
	import type { QueueEntry, SeatsSnapshot } from '#lib/api.js';
	import { auth } from '#lib/auth.svelte.js';
	import { cardDetail } from '#lib/cardDetail.svelte.js';
	import { t } from '#lib/i18n/index.js';
	import { navigate } from '#lib/navigate.js';
	import { durationText } from '#lib/now.js';
	import {
		itemIdentity, itemVersion, pipelineCounts, pipelineItems, readPipelineVisit, reportedStages, savePipelineVisit, unavailableStages,
		type PipelineItem, type PipelineStage, type PipelineVisit, type ReportedStage
	} from '#lib/pipelineOverview.js';
	import { isStale, seatName } from '#lib/seats.js';
	import { ordersView, reviewWait, waitingForInfo } from '#lib/seatsSituation.js';
	import { useSeatsData } from '#lib/seatsData.svelte.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import PageHeader from '../app/PageHeader.svelte';
	import Dialog from '../app/Dialog.svelte';
	import BrainOrders from '../seats/BrainOrders.svelte';
	import SeatsQueue from '../seats/SeatsQueue.svelte';
	import SeatTile from '../seats/SeatTile.svelte';
	import QueueTile from '../seats/QueueTile.svelte';
	import PipelineConnectors from './PipelineConnectors.svelte';
	import Archive from '@lucide/svelte/icons/archive';
	import ArrowUpRight from '@lucide/svelte/icons/arrow-up-right';
	import CircleDot from '@lucide/svelte/icons/circle-dot';
	import CircleHelp from '@lucide/svelte/icons/circle-help';
	import Clock3 from '@lucide/svelte/icons/clock-3';
	import FlaskConical from '@lucide/svelte/icons/flask-conical';
	import GitMerge from '@lucide/svelte/icons/git-merge';
	import Inbox from '@lucide/svelte/icons/inbox';
	import RefreshCw from '@lucide/svelte/icons/refresh-cw';
	import Rocket from '@lucide/svelte/icons/rocket';
	import ShieldCheck from '@lucide/svelte/icons/shield-check';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
	import UserRound from '@lucide/svelte/icons/user-round';

	const seats = useSeatsData();
	// Shared seat responses belong to the member view in Places. Never feed them to the owner's Pipeline.
	const snapshot = $derived(seats.data?.snapshot ?? null);
	const ref = $derived(seats.ref);
	const me = $derived(auth.user?.id ?? null);
	const stale = $derived(snapshot ? isStale(snapshot, ref) : false);
	const items = $derived(pipelineItems(snapshot, me));
	const orders = $derived(ordersView(snapshot?.orders, ref));

	let detail = $state<ReportedStage>('ready');
	let selectedSeat = $state<string | null>(null);
	let detailOpen = $state(false);
	let onlyMine = $state(false);
	let projectFilter = $state('');
	let search = $state('');
	let track = $state<HTMLElement>();
	const projectKey = (item: PipelineItem) => item.seat?.projectID ?? item.queue?.projectID ?? item.project;
	const projects = $derived([...new Map(items.filter((item) => item.project).map((item) => [projectKey(item), item.project]))]);
	const activeProject = $derived(projects.some(([key]) => key === projectFilter) ? projectFilter : '');
	const scopedItems = $derived(activeProject ? items.filter((item) => projectKey(item) === activeProject) : items);
	const counts = $derived(pipelineCounts(scopedItems));
	const mine = $derived(scopedItems.filter((item) => item.mine));
	const searchTerm = $derived(search.trim().toLocaleLowerCase('de-DE'));
	const searchHits = $derived(searchTerm ? scopedItems.filter((item) => (!onlyMine || item.mine) &&
		`${item.project} ${item.title}`.toLocaleLowerCase('de-DE').includes(searchTerm)) : []);
	const layoutKey = $derived(JSON.stringify([onlyMine, scopedItems.map((item) => [item.id, item.stage])]));
	let showAllNew = $state(false);
	let visit = $state<PipelineVisit | null>(null);
	let loadedVisitFor: string | null = null;
	const recent = $derived(visit === null ? [] : scopedItems.filter((item) => visit?.[itemIdentity(item)] !== itemVersion(item)));
	const recentIDs = $derived(new Set(recent.map((item) => item.id)));

	$effect(() => {
		const account = me;
		const report = snapshot;
		const current = items;
		untrack(() => {
			if (!account || !report || loadedVisitFor === account) return;
			loadedVisitFor = account;
			visit = readPipelineVisit(account) ?? savePipelineVisit(account, current);
		});
	});
	function markSeen() {
		if (me) visit = savePipelineVisit(me, items);
		showAllNew = false;
	}

	const stageIcon = { ready: Inbox, work: RefreshCw, waiting: Clock3, test: FlaskConical, review: ShieldCheck, merge: GitMerge, release: Archive, use: Rocket };
	const stageName = (id: PipelineStage) => t(`pipelineOverview.${id}`);
	const title = (item: PipelineItem) => item.title.trim() || t('pipelineOverview.unnamed');
	const stageItems = (stage: ReportedStage) => scopedItems.filter((item) => item.stage === stage && (!onlyMine || item.mine));
	const stuckItems = $derived(stageItems('work').filter((item) => item.status === 'stuck'));
	const oldestStuck = $derived(stuckItems.reduce((oldest, item) => {
		const since = item.at ? Date.parse(item.at) : NaN;
		return Number.isFinite(since) ? Math.min(oldest, since) : oldest;
	}, Infinity));
	const stageJam = $derived(Number.isFinite(oldestStuck) ? t('pipelineOverview.jamSince', { duration: durationText((ref.getTime() - oldestStuck) / 1000) }) : '');
	const shownDetail = $derived(stageItems(detail).filter((item) => !selectedSeat || item.seat?.id === selectedSeat));
	const readySnapshot = $derived(snapshot ? {
		...snapshot,
		queue: shownDetail.flatMap((item) => item.queue ? [item.queue] : [])
	} : null);
	const workStatus = {
		working: 'pipelineOverview.workRunning', waiting: 'pipelineOverview.workWaiting',
		stuck: 'pipelineOverview.workStuck', unknown: 'pipelineOverview.workUnknown'
	} as const;

	const partition = (label: 'partsWaiting' | 'partsStuck', total: number, yours: number) => [
		t(total === 1 ? `pipelineOverview.${label}One` : `pipelineOverview.${label}`, { count: total }),
		yours > 0 ? `(${t('pipelineOverview.partsMine', { count: yours })}${total > yours ? `, ${t('pipelineOverview.partsOther', { count: total - yours })}` : ''})` : ''
	].filter(Boolean).join(' ');
	const breakdown = $derived([
		t(counts.working === 1 ? 'pipelineOverview.partsWorkingOne' : 'pipelineOverview.partsWorking', { count: counts.working }),
		partition('partsWaiting', counts.waiting, counts.mineWaiting),
		partition('partsStuck', counts.stuck, counts.mineStuck),
		counts.unknown > 0 ? t('pipelineOverview.partsUnknown', { count: counts.unknown }) : ''
	].filter(Boolean).join(' + '));
	const reportTime = $derived.by(() => {
		if (!snapshot) return '';
		const reported = new Date(snapshot.updatedAt);
		const older = reported.toDateString() !== ref.toDateString();
		return reported.toLocaleString('de-DE', {
			...(older ? { day: '2-digit', month: '2-digit' } : {}),
			hour: '2-digit', minute: '2-digit'
		});
	});

	async function jumpToWork() {
		onlyMine = false;
		await tick();
		anchors.work?.focus({ preventScroll: true });
		anchors.work?.scrollIntoView({ block: 'center', behavior: reduced ? 'auto' : 'smooth' });
	}

	function openStage(stage: ReportedStage, trigger: HTMLButtonElement, seatID: string | null = null) {
		// WebKit does not focus a button on pointer activation. The dialog restores the focused trigger on close.
		trigger.focus({ preventScroll: true });
		detail = stage;
		selectedSeat = seatID;
		detailOpen = true;
	}
	$effect(() => {
		if (cardDetail.visible) detailOpen = false;
	});

	async function updateQueue(next: SeatsSnapshot) {
		if (snapshot?.updatedAt === next.updatedAt) seats.update({ snapshot: { ...snapshot, queue: next.queue } });
		await seats.load();
	}
	function openItem(item: PipelineItem, trigger: HTMLButtonElement) {
		if (item.ref) cardDetail.open(item.ref);
		else openStage(item.stage, trigger, item.seat?.id);
	}
	const queueEntries = (list: PipelineItem[]): QueueEntry[] => list.flatMap((item) => item.queue ? [item.queue] : []);

	type Flight = { key: string; item: PipelineItem; x: number; y: number; offsets: string; alongWire: boolean; duration: number; delay: number };
	let connectors = $state<ReturnType<typeof PipelineConnectors>>();
	const motionNode = (item: PipelineItem) => item.stage === 'work' ? `work:${item.seat?.id ?? item.id}` : item.stage;
	let anchors = $state<Partial<Record<ReportedStage, HTMLButtonElement>>>({});
	let flights = $state<Flight[]>([]);
	let highlighted = $state<ReportedStage[]>([]);
	let hidden = $state(false);
	let reduced = $state(false);
	let previous: PipelineItem[] | null = null;
	let previousReport: string | null = null;
	let animationMounted = false;
	let highlightTimer: ReturnType<typeof setTimeout>;
	const animationActive = $derived(!hidden && !stale && !seats.failed);
	$effect(() => {
		if (!animationActive) flights = [];
	});
	const visiblePoint = (rect: DOMRect | undefined) => rect && rect.top >= 0 && rect.bottom <= innerHeight && rect.left >= 0 && rect.right <= innerWidth;

	function highlight(stages: ReportedStage[]) {
		if (!stages.length) return;
		highlighted = [...new Set([...highlighted, ...stages])];
		clearTimeout(highlightTimer);
		highlightTimer = setTimeout(() => (highlighted = []), 900);
	}

	onMount(() => {
		const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
		const updateMotion = () => {
			reduced = motion.matches;
			if (reduced) flights = [];
		};
		const updateVisibility = () => {
			hidden = document.hidden;
			if (hidden) flights = [];
		};
		animationMounted = true;
		updateMotion();
		updateVisibility();
		motion.addEventListener('change', updateMotion);
		document.addEventListener('visibilitychange', updateVisibility);
		return () => {
			animationMounted = false;
			motion.removeEventListener('change', updateMotion);
			document.removeEventListener('visibilitychange', updateVisibility);
			clearTimeout(highlightTimer);
		};
	});

	$effect.pre(() => {
		const current = items;
		const report = snapshot?.updatedAt ?? null;
		const active = animationActive;
		untrack(() => {
			const prior = previous;
			const oldReport = previousReport;
			previous = active && report ? current : null;
			previousReport = report;
			if (!active || !report || report === oldReport || !prior) return;
			const old = new Map(prior.map((item) => [item.id, item]));
			const changes = current.filter((item) => {
				const before = old.get(item.id);
				return !before || itemVersion(before) !== itemVersion(item);
			});
			const moves = changes.filter((item) => old.has(item.id) && old.get(item.id)?.stage !== item.stage &&
				(!activeProject || projectKey(item) === activeProject) && (!onlyMine || item.mine));
			if (!moves.length) return;
			if (reduced || changes.length > 5 || detailOpen) {
				highlight(moves.map((item) => item.stage));
				return;
			}
			const starts = moves.map((item) => {
				const before = old.get(item.id)!;
				return { rect: anchors[before.stage]?.getBoundingClientRect(), route: connectors?.sampleRoute(motionNode(before), motionNode(item)), before };
			});
			void tick().then(() => {
				if (!animationMounted || previousReport !== report || !animationActive || reduced) return;
				const direct: ReportedStage[] = [];
				const next: Flight[] = [];
				moves.forEach((item, index) => {
					const { rect: from, route: oldRoute, before } = starts[index];
					const to = anchors[item.stage]?.getBoundingClientRect();
					if (flights.length + next.length >= 3 || !from || !to || !visiblePoint(from) || !visiblePoint(to)) {
						direct.push(item.stage);
						return;
					}
					const route = oldRoute ?? connectors?.sampleRoute(motionNode(before), motionNode(item));
					const [x, y] = route?.points[0] ?? [from.left + from.width / 2, from.top + from.height / 2];
					const dx = to.left + to.width / 2 - x;
					const dy = to.top + to.height / 2 - y;
					const offsets = [0.25, 0.5, 0.75, 1].map((progress, index) => {
						const [pointX, pointY] = route?.points[index + 1] ?? [x + progress * dx, y + progress * dy];
						return `--x${index + 1}:${pointX - x}px;--y${index + 1}:${pointY - y}px;`;
					}).join('');
					const duration = Math.min(1500, Math.max(600, (route?.length ?? Math.hypot(dx, dy)) * 2));
					next.push({ key: `${report}:${item.id}`, item, x, y, offsets, alongWire: Boolean(route), duration, delay: next.length * 180 });
				});
				flights = [...flights, ...next];
				highlight(direct);
			});
		});
	});

	function arrived(flight: Flight) {
		flights = flights.filter((current) => current.key !== flight.key);
		highlight([flight.item.stage]);
	}
</script>

{#snippet workItem(item: PipelineItem, compact = false, branched = true)}
	{@const number = item.seat?.id.match(/(?:^|[- #])(\d+)$/)?.[1]}
	<button
		data-pipeline-node={branched && !compact ? `work:${item.seat?.id ?? item.id}` : undefined}
		type="button"
		class={['work-item', item.status === 'stuck' && 'work-stuck', compact && 'work-compact']}
		aria-label={compact ? `${item.seat ? seatName(item.seat) : ''} · ${title(item)} · ${item.project} · ${t(workStatus[item.status])}` : undefined}
		onclick={(event) => openStage('work', event.currentTarget, item.seat?.id)}
		data-testid="pipeline-work-item"
	>
		<span class="work-ring" aria-hidden="true">
			<span class="work-rotor" data-pipeline-motion={item.status}><RefreshCw class="size-full" /></span>
			{#if number}<span class="work-number">{number}</span>{/if}
		</span>
		<span class="min-w-0">
			{#if item.seat && !number}<span class="text-muted-foreground block text-xs font-medium">{seatName(item.seat)}</span>{/if}
			{#if compact}
				<span class="block text-xs font-medium">{item.project || title(item)}</span>
			{:else}
				<span class="block text-sm font-semibold">{#if item.project}<span class="text-muted-foreground">{item.project}</span>{' · '}{/if}{title(item)}</span>
				<span class="text-muted-foreground block text-xs font-medium">{t(workStatus[item.status])}</span>
				{#if item.activity}<span class="text-muted-foreground block text-xs">{item.activity}</span>{/if}
				{#if item.mine}<span class="text-ui-accent-ink mt-1 flex items-center gap-1 text-xs font-semibold"><UserRound class="size-3" aria-hidden="true" />{t('pipelineOverview.mine')}</span>{/if}
			{/if}
		</span>
		{#if recentIDs.has(item.id)}<span class="new-dot" role="img" aria-label={t('pipelineOverview.legendNew')}></span>{/if}
	</button>
{/snippet}

{#snippet station(id: ReportedStage)}
	{@const Icon = stageIcon[id]}
	{@const entries = stageItems(id)}
	{@const hasNew = entries.some((item) => recentIDs.has(item.id))}
	{@const hasMine = entries.some((item) => item.mine)}
	{@const jam = id === 'work' && stuckItems.length > 0}
	{@const movingHere = flights.filter((flight) => flight.item.stage === id).length}
	<div data-testid={`pipeline-stage-${id}`} class={['station', `station-${id}`]}>
		<button
			type="button"
			data-pipeline-node={id === 'work' ? 'work' : undefined}
			class={['stage-head', jam && 'stage-jam', hasMine && !jam && 'stage-mine', highlighted.includes(id) && 'stage-arrived']}
			aria-label={stageName(id)}
			aria-describedby={`pipeline-stage-status-${id}`}
			bind:this={anchors[id]}
			onclick={(event) => openStage(id, event.currentTarget)}
		>
			<span class="stage-title flex flex-wrap items-center gap-1.5 text-sm font-semibold">
				<Icon class="size-4 shrink-0" aria-hidden="true" />{stageName(id)}
				{#if entries.length > 0}<span class="stage-count">{Math.max(0, entries.length - movingHere)}</span>{/if}
				{#if hasNew}<span class="new-dot" role="img" aria-label={t('pipelineOverview.legendNew')}></span>{/if}
			</span>
			<span id={`pipeline-stage-status-${id}`} class="grid gap-1 text-xs">
				{#if entries.length === 0}<span class="text-muted-foreground">{t('pipelineOverview.emptyStage')}</span>
				{:else}<span class="sr-only">{entries.length}</span>{/if}
				{#if jam}
					<span class="text-warning-ink flex items-center gap-1 font-semibold">
						<TriangleAlert class="size-3.5 shrink-0" aria-hidden="true" />{t('pipelineOverview.jam')} · {stuckItems.length}{stageJam ? ` · ${stageJam}` : ''}
					</span>
				{/if}
				{#if hasMine}<span class="text-ui-accent-ink flex items-center gap-1 font-semibold"><UserRound class="size-3 shrink-0" aria-hidden="true" />{t('pipelineOverview.mine')}</span>{/if}
			</span>
		</button>
		{#if id === 'work'}
			{@render station('waiting')}
		{/if}
		{#if id === 'work' && entries.length > 0}
			<div class={['work-list', entries.length > 3 && 'work-grid', entries.length > 6 && 'work-large']} data-pipeline-node="work-group">
				{#each entries.filter((item) => entries.length <= 6 || item.mine || item.status === 'stuck') as item (item.id)}
					{@render workItem(item, false, entries.length <= 6)}
				{/each}
				{#if entries.length > 6}
					<div class="work-small">
						{#each entries.filter((item) => !item.mine && item.status !== 'stuck') as item (item.id)}
							{@render workItem(item, true)}
						{/each}
					</div>
				{/if}
			</div>
		{:else if id !== 'work' && id !== 'waiting' && entries.length > 0}
			<ul class="station-preview">
				{#each entries.slice(0, id === 'ready' ? 3 : 2) as item (item.id)}
					<li>
						<button type="button" class="preview-entry" onclick={(event) => openItem(item, event.currentTarget)}>
							{#if item.project}<span class="text-muted-foreground block text-xs">{item.project}</span>{/if}
							<span class="block font-medium">{title(item)}{#if recentIDs.has(item.id)} <span class="new-dot" role="img" aria-label={t('pipelineOverview.legendNew')}></span>{/if}</span>
							{#if item.queue?.wish === 'startNow'}<span class="text-ui-accent-ink block text-xs">{t('pipelineOverview.pendingStart')}</span>{/if}
						</button>
					</li>
				{/each}
				{#if entries.length > (id === 'ready' ? 3 : 2)}
					<li><button type="button" class="preview-entry text-ui-accent-ink" onclick={(event) => openStage(id, event.currentTarget)}>{t('pipelineOverview.showMore', { count: entries.length - (id === 'ready' ? 3 : 2) })}</button></li>
				{/if}
			</ul>
		{/if}
	</div>
{/snippet}

<div class="@container/pipeline" data-testid="pipeline-view" data-pause={!animationActive || undefined}>
	<div class="pipeline-page-head">
	<PageHeader title={t('pipelineOverview.title')} testid="view-heading">
		{#snippet actions()}
			{#if snapshot || seats.data?.shared?.length}
				<Button href="/seats" variant="outline" class="min-h-11 dark:bg-muted dark:text-foreground" onclick={(event) => {
					if (event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
					event.preventDefault();
					navigate({ view: 'seats' });
				}}>{t('nav.seats')}<ArrowUpRight aria-hidden="true" /></Button>
			{/if}
		{/snippet}
		{#snippet below()}
			{#if snapshot && !stale && !seats.failed}
				<p class="bg-success-soft mt-1 inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-xs font-medium" role="status">
				<span class="bg-success size-1.5 rounded-full" aria-hidden="true"></span>{t('pipelineOverview.stand', { time: reportTime })}
				</p>
			{/if}
		{/snippet}
	</PageHeader>
	</div>

	{#if seats.failed}
		<div class="border-warning/40 bg-warning-soft text-warning-ink mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-sm" role="alert">
			<div>
				<p>{t(snapshot ? 'pipelineOverview.refreshError' : 'pipelineOverview.error')}</p>
				{#if snapshot}<p class="font-semibold">{t('pipelineOverview.stale', { time: reportTime })}.</p>{/if}
			</div>
			<Button variant="outline" class="min-h-11" onclick={() => seats.load()}>{t('seats.retry')}</Button>
		</div>
	{:else if stale}
		<p class="text-warning-ink bg-warning-soft mb-4 flex items-center gap-2 rounded-xl p-3 text-sm" role="status" data-testid="pipeline-stale">
			<TriangleAlert class="size-4 shrink-0" aria-hidden="true" />
			<span><strong>{t('pipelineOverview.stale', { time: reportTime })}.</strong> {t('pipelineOverview.staleHint')}</span>
		</p>
	{/if}

	{#if seats.loading && !seats.data}
		<div role="status" data-testid="pipeline-loading">
			<p class="text-muted-foreground mb-2 text-sm">{t('pipelineOverview.loading')}</p>
			<div class="skeleton-summary" aria-hidden="true">{#each Array(5) as _}<div></div>{/each}</div>
			<div class="skeleton-track" aria-hidden="true">{#each Array(5) as _}<div></div>{/each}</div>
		</div>
	{:else if seats.data}
		{#if items.length === 0}
			<div class="bg-card mb-4 flex items-start gap-3 rounded-xl border p-4">
				<CircleHelp class="text-muted-foreground mt-0.5 size-5 shrink-0" aria-hidden="true" />
				<div><p class="font-semibold">{t('pipelineOverview.empty')}</p>
					<p class="text-muted-foreground text-sm">{t(seats.data.shared?.length ? 'pipelineOverview.sharedHint' : 'pipelineOverview.emptyHint')}</p></div>
			</div>
		{:else}
			<div class="pipeline-tools">
				{#if projects.length}
					<div class="project-filters" role="group" aria-label={t('pipelineOverview.projectFilter')}>
						<Button variant={activeProject ? 'outline' : 'default'} class="min-h-11 rounded-full" aria-pressed={!activeProject} onclick={() => (projectFilter = '')}>{t('pipelineOverview.allProjects')}</Button>
						{#each projects as [key, name] (key)}
							<Button variant={activeProject === key ? 'default' : 'outline'} class="min-h-11 rounded-full" aria-pressed={activeProject === key} onclick={() => (projectFilter = key)}>{name}</Button>
						{/each}
					</div>
				{/if}
				<div class="pipeline-actions">
					<label class="sr-only" for="pipeline-search">{t('pipelineOverview.search')}</label>
					<input type="search" id="pipeline-search" bind:value={search} placeholder={t('pipelineOverview.search')} aria-controls="pipeline-search-results" />
					{#if mine.length > 0 || onlyMine}
						<Button variant={onlyMine ? 'default' : 'outline'} class="min-h-11 dark:border-border" aria-pressed={onlyMine} onclick={() => (onlyMine = !onlyMine)}>
							<UserRound aria-hidden="true" />{t('pipelineOverview.mineFilter')} {mine.length > 0 ? `· ${mine.length}` : ''}
						</Button>
					{/if}
				</div>
			</div>
			<div id="pipeline-search-results">
				{#if searchTerm}
					<p class="search-count" role="status">{t(searchHits.length === 1 ? 'pipelineOverview.oneResult' : 'pipelineOverview.searchResults', { count: searchHits.length })}</p>
					{#if searchHits.length}
						<ul class="search-results">
							{#each searchHits.slice(0, 5) as item (item.id)}
								<li><button type="button" class="preview-entry" onclick={(event) => openItem(item, event.currentTarget)}>
									<span class="block font-semibold">{#if item.project}{item.project} · {/if}{title(item)}</span>
									<span class="text-muted-foreground text-xs">{stageName(item.stage)}</span>
								</button></li>
							{/each}
						</ul>
						{#if searchHits.length > 5}<p class="search-count">{t('pipelineOverview.narrowSearch')}</p>{/if}
					{/if}
				{/if}
			</div>
			<dl class="pipeline-summary">
				<div data-testid="pipeline-count-total" data-count={scopedItems.length}><dt>{t('pipelineOverview.total')}</dt><dd>{scopedItems.length}<span class="summary-hint">{breakdown}</span></dd></div>
				<div data-testid="pipeline-count-working" data-count={counts.working}><dt>{t('pipelineOverview.running')}</dt><dd>{counts.working}</dd></div>
				<div class:warn-summary={counts.stuck > 0} data-testid="pipeline-count-stuck" data-count={counts.stuck}>
					<dt>{t('pipelineOverview.stuck')}</dt><dd>{counts.stuck}
					{#if counts.stuck > 0}<button type="button" class="summary-link" onclick={jumpToWork}>
						<TriangleAlert class="size-3.5 shrink-0" aria-hidden="true" />{t('pipelineOverview.atStation', { stage: stageName('work'), count: counts.stuck })}
					</button>{/if}</dd>
				</div>
				<div class:mine-summary={mine.length > 0} data-testid="pipeline-count-mine" data-count={counts.mine}><dt>{t('pipelineOverview.mine')}</dt><dd>{counts.mine}
					{#if counts.mineStuck > 0}<span class="summary-hint">{t('pipelineOverview.mineWaiting', { count: counts.mineWaiting })} + {t('pipelineOverview.mineStuck', { count: counts.mineStuck })}</span>{/if}</dd>
				</div>
				<div><dt>{t('pipelineOverview.new')}</dt><dd>{recent.length}</dd></div>
			</dl>
			<div class="pipeline-key">
				<span><span class="new-dot" aria-hidden="true"></span>{t('pipelineOverview.legendNew')}</span>
				<span><TriangleAlert class="text-warning-ink size-3.5" aria-hidden="true" />{t('pipelineOverview.legendStuck')}</span>
				<span><UserRound class="text-ui-accent-ink size-3.5" aria-hidden="true" />{t('pipelineOverview.legendMine')}</span>
			</div>
		{/if}

		<div class="pipeline-layout">
			<section class="pipeline-track" aria-label={t('pipelineOverview.diagram')} bind:this={track}>
				<PipelineConnectors bind:this={connectors} diagram={track} {layoutKey} />
				<div class="track-ready" data-pipeline-node="ready">{@render station('ready')}</div>
				<div class="track-work">
					{@render station('work')}
				</div>
				<div class="track-test" data-pipeline-node="test">{@render station('test')}</div>
				<div class="track-review" data-pipeline-node="review">{@render station('review')}</div>
				<div class="track-later">
					{#each unavailableStages as id (id)}
						{@const Icon = stageIcon[id]}
						<div data-testid={`pipeline-stage-${id}`} data-pipeline-node={id} class="stage-head stage-unavailable">
							<span class="flex items-center gap-1.5 text-sm font-semibold"><Icon class="size-4 shrink-0" aria-hidden="true" />{stageName(id)}</span>
							<span class="text-xs">{t('pipelineOverview.noReport')}</span>
						</div>
					{/each}
				</div>
			</section>
			{#if items.length > 0}
				<aside class="pipeline-aside">
					<section class="pipeline-list">
						<h3><UserRound aria-hidden="true" />{t('pipelineOverview.mine')}</h3>
						{#if mine.length === 0}<p>{t('pipelineOverview.noMine')}</p>
						{:else}<ul>
							{#each mine as item (item.id)}
								<li><button type="button" class="preview-entry" onclick={(event) => openItem(item, event.currentTarget)}>
									<span class="block font-semibold">{#if item.project}{item.project} · {/if}{title(item)}</span>
									<span class="text-ui-accent-ink block text-xs font-medium">{stageName(item.stage)}</span>
									{#if item.seat?.waitingFor}<span class="text-muted-foreground block text-xs">{waitingForInfo(item.seat.waitingFor, ref, me).what}</span>
									{:else if item.activity}<span class="text-muted-foreground block text-xs">{item.activity}</span>{/if}
								</button></li>
							{/each}
						</ul>{/if}
					</section>
					<section class="pipeline-list" data-testid="pipeline-new">
						<h3><CircleDot aria-hidden="true" />{t('pipelineOverview.new')}</h3>
						{#if recent.length === 0}<p>{t('pipelineOverview.noNew')}</p>
						{:else}
							<ul>
								{#each showAllNew ? recent : recent.slice(0, 4) as item (item.id)}
									<li><button type="button" class="preview-entry" onclick={(event) => openItem(item, event.currentTarget)}>
										<span class="block font-semibold">{#if item.project}{item.project} · {/if}{title(item)}</span>
										<span class="text-ui-accent-ink block text-xs font-medium">{stageName(item.stage)}</span>
									</button></li>
								{/each}
							</ul>
							{#if recent.length > 4 && !showAllNew}
								<Button variant="ghost" class="min-h-11" onclick={() => (showAllNew = true)}>{t('pipelineOverview.showMore', { count: recent.length - 4 })}</Button>
							{/if}
							<Button variant="outline" class="min-h-11 whitespace-normal" onclick={markSeen}>{t('pipelineOverview.markSeen')}</Button>
						{/if}
					</section>
				</aside>
			{/if}
		</div>
		{#if snapshot?.orders?.length}
			<details class="orders-panel" data-testid="pipeline-order" id="pipeline-orders">
				<summary>{t('seats.orders.title')} <span>({orders.active.length})</span>
					{#if orders.overdue > 0}
						<span class="orders-overdue" data-testid="pipeline-orders-overdue">
							{orders.overdue === 1 ? t('seats.orders.overdueOne') : t('seats.orders.overdue', { count: orders.overdue })}
						</span>
					{/if}
				</summary>
				<BrainOrders orders={snapshot.orders} {ref} />
			</details>
		{/if}
	{/if}
</div>

<Dialog bind:open={detailOpen} title={stageName(detail)} sheet class="pipeline-detail max-sm:min-h-dvh max-sm:rounded-none" testid="pipeline-detail">
	{#if detail === 'ready' && readySnapshot}
		<SeatsQueue snapshot={readySnapshot} {ref} assignment={seats.data?.instant} onupdate={updateQueue} />
	{:else if shownDetail.length === 0}
		<p class="text-muted-foreground text-sm">{t('pipelineOverview.emptyStage')}</p>
	{:else if detail === 'work'}
		<ul class="grid gap-3">
			{#each shownDetail as item (item.id)}
				{#if item.seat}<SeatTile seat={item.seat} {ref} {me} />{/if}
			{/each}
		</ul>
	{:else if detail === 'review'}
		<ul class="divide-y rounded-xl border" data-testid="queue-checking">
			{#each queueEntries(shownDetail) as entry (entry.id)}
				{@const review = reviewWait(entry, ref)}
				<li class={['p-3 text-sm [overflow-wrap:anywhere]', review.long && 'bg-warning-soft']} data-testid="queue-check" data-long={review.long || undefined}>
					{#if entry.taskID}
						<button type="button" class="text-ui-accent-ink min-h-11 text-left font-semibold underline underline-offset-2" onclick={() => cardDetail.open({ type: 'task', id: entry.taskID! })}>
							{#if entry.project}{entry.project} · {/if}{entry.card || t('pipelineOverview.unnamed')}
						</button>
					{:else}<p class="font-semibold">{#if entry.project}{entry.project} · {/if}{entry.card || t('pipelineOverview.unnamed')}</p>{/if}
					<p class={review.long ? 'text-warning-ink' : 'text-muted-foreground'} data-testid="queue-check-wait">{review.text}</p>
				</li>
			{/each}
		</ul>
	{:else}
		<ul class="grid gap-3" data-testid={detail === 'waiting' ? 'queue-stuck' : 'queue-test'}>
			{#each queueEntries(shownDetail) as entry (entry.id)}
				<QueueTile {entry} {ref} />
			{/each}
		</ul>
	{/if}
</Dialog>

{#each flights as flight (flight.key)}
	<span class="traveler" data-testid="pipeline-traveler" data-along-wire={flight.alongWire || undefined} aria-hidden="true"
		style={flight.offsets} style:left={flight.x + 'px'} style:top={flight.y + 'px'}
		style:--duration={flight.duration + 'ms'} style:--delay={flight.delay + 'ms'} onanimationend={() => arrived(flight)}>
		{#if flight.item.project}{flight.item.project} · {/if}{title(flight.item)}
	</span>
{/each}

<style>
	.pipeline-page-head :global(header) {
		flex-direction: row;
		align-items: flex-start;
		justify-content: space-between;
		margin-bottom: 0.85rem;
	}
	.pipeline-tools,
	.pipeline-actions,
	.project-filters {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.45rem;
	}
	.pipeline-tools {
		justify-content: space-between;
		margin-bottom: 0.75rem;
	}
	.pipeline-actions input {
		width: min(11rem, 100%);
		min-height: 2.75rem;
		padding-inline: 0.65rem;
		border: 1px solid var(--border);
		border-radius: 0.55rem;
		background: var(--card);
		font-size: 0.86rem;
	}
	.pipeline-actions input:focus-visible {
		outline: 2px solid var(--ui-accent-ink);
		outline-offset: 2px;
	}
	.search-count {
		margin-block: 0.35rem 0.7rem;
		color: var(--muted-foreground);
		font-size: 0.8rem;
	}
	.search-results {
		display: grid;
		gap: 0.35rem;
		margin-bottom: 0.75rem;
	}
	.pipeline-summary,
	.skeleton-summary {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: 0.4rem;
		margin-bottom: 0.75rem;
	}
	.pipeline-summary > div,
	.skeleton-summary > div {
		min-width: 0;
		min-height: 3.75rem;
		padding: 0.5rem 0.55rem;
		border: 1px solid var(--border);
		border-radius: 0.8rem;
		background: var(--card);
	}
	.pipeline-summary > div:first-child,
	.skeleton-summary > div:first-child {
		grid-column: 1 / -1;
	}
	dt {
		color: var(--muted-foreground);
		font-size: 0.75rem;
		font-weight: 650;
		overflow-wrap: anywhere;
	}
	dd {
		font-size: 1.5rem;
		font-weight: 700;
		font-variant-numeric: tabular-nums;
		line-height: 1.12;
	}
	.summary-hint {
		display: block;
		margin-top: 0.3rem;
		color: var(--muted-foreground);
		font-size: 0.75rem;
		font-weight: 400;
		line-height: 1.3;
	}
	.pipeline-summary .warn-summary {
		border-color: var(--warning);
		background: var(--warning-soft);
	}
	.warn-summary dt,
	.warn-summary dd,
	.summary-link {
		color: var(--warning-ink);
	}
	.pipeline-summary .mine-summary {
		border-color: var(--ui-accent);
		background: var(--ui-accent-soft);
	}
	.mine-summary dt,
	.mine-summary dd {
		color: var(--ui-accent-ink);
	}
	.summary-link {
		display: flex;
		min-height: 2.75rem;
		align-items: center;
		gap: 0.3rem;
		text-align: left;
		font-size: 0.7rem;
		font-weight: 650;
		text-decoration: underline;
		text-underline-offset: 0.18em;
	}
	.pipeline-key,
	.pipeline-key > span {
		display: flex;
		align-items: center;
		gap: 0.4rem;
	}
	.pipeline-key {
		flex-wrap: wrap;
		gap: 0.4rem 0.85rem;
		margin-bottom: 1rem;
		color: var(--muted-foreground);
		font-size: 0.75rem;
	}
	.orders-panel {
		margin-top: 1.15rem;
		padding-inline: 0.65rem;
		border: 1px solid var(--border);
		border-radius: 0.65rem;
		background: var(--card);
	}
	.orders-panel summary {
		display: list-item;
		min-height: 2.75rem;
		align-content: center;
		cursor: pointer;
		font-size: 0.8rem;
		font-weight: 650;
	}
	.orders-panel summary span { color: var(--muted-foreground); }
	.orders-panel summary .orders-overdue { margin-inline-start: 0.4rem; color: var(--warning-ink); }
	.orders-panel[open] { padding-bottom: 0.7rem; }
	.pipeline-layout,
	.pipeline-aside {
		display: grid;
		align-items: start;
		gap: 0.9rem;
		min-width: 0;
	}
	.pipeline-track,
	.track-later,
	.skeleton-track {
		display: grid;
		gap: 1.15rem;
		min-width: 0;
	}
	.pipeline-track,
	.pipeline-track > div {
		position: relative;
	}
	.track-work {
		min-width: 0;
		padding-inline: 1.2rem;
	}
	.station {
		display: grid;
		gap: 0.4rem;
		min-width: 0;
	}
	.stage-head,
	.work-item,
	.pipeline-list {
		display: grid;
		gap: 0.35rem;
		width: 100%;
		min-width: 0;
		padding: 0.65rem 0.75rem;
		border: 1px solid var(--border);
		border-radius: 0.75rem;
		background: var(--card);
		text-align: left;
		overflow-wrap: anywhere;
	}
	button.stage-head,
	.work-item,
	.preview-entry {
		min-height: 2.75rem;
		cursor: pointer;
	}
	button.stage-head:hover,
	.work-item:hover,
	.preview-entry:hover {
		border-color: var(--ui-accent);
	}
	button:focus-visible {
		outline: 2px solid var(--ui-accent-ink);
		outline-offset: 2px;
	}
	.stage-count {
		padding: 0.08rem 0.35rem;
		border-radius: 99px;
		background: var(--muted);
		font-size: 0.7rem;
		line-height: 1.1;
		font-variant-numeric: tabular-nums;
	}
	.stage-jam,
	.work-stuck {
		border-color: var(--warning);
		background: var(--warning-soft);
	}
	.stage-mine {
		border-color: var(--ui-accent);
		background: var(--ui-accent-soft);
	}
	.station-waiting .stage-head {
		border-style: dashed;
	}
	.stage-unavailable {
		border-style: dashed;
		background: var(--muted);
		color: var(--muted-foreground);
	}
	.station-preview,
	.pipeline-list ul {
		display: grid;
		gap: 0.35rem;
	}
	.preview-entry {
		width: 100%;
		padding: 0.45rem 0.55rem;
		border: 1px solid var(--border);
		border-radius: 0.55rem;
		background: var(--card);
		text-align: left;
		font-size: 0.8rem;
		hyphens: auto;
		overflow-wrap: anywhere;
	}
	.new-dot {
		display: inline-block;
		width: 0.42rem;
		height: 0.42rem;
		flex: none;
		border-radius: 50%;
		background: var(--ui-accent-ink);
		vertical-align: middle;
	}
	.work-list,
	.work-small {
		display: grid;
		gap: 0.4rem;
	}
	.work-grid .work-small,
	.work-grid {
		grid-template-columns: repeat(2, minmax(0, 1fr));
	}
	.work-grid {
		padding: 0.4rem;
		border: 1px solid var(--border);
		border-radius: 0.7rem;
		background: var(--background);
	}
	.work-small {
		grid-column: 1 / -1;
	}
	.work-item {
		display: flex;
		align-items: flex-start;
		gap: 0.45rem;
		padding: 0.55rem;
	}
	.work-ring {
		position: relative;
		width: 1.5rem;
		height: 1.5rem;
		flex-shrink: 0;
		margin-top: 0.15rem;
		color: var(--muted-foreground);
	}
	.work-rotor {
		display: block;
		height: 100%;
	}
	.work-number {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
		font-size: 0.62rem;
		font-weight: 700;
	}
	.work-rotor[data-pipeline-motion='working'] {
		color: var(--ui-accent-ink);
		animation: work-spin 7s linear infinite;
	}
	.work-stuck .work-ring {
		color: var(--warning-ink);
	}
	[data-pause] .work-rotor {
		animation-play-state: paused;
	}
	.work-compact {
		padding: 0.45rem;
	}
	@keyframes work-spin {
		to { transform: rotate(360deg); }
	}
	.stage-arrived {
		outline: 2px solid var(--ui-accent-ink);
		outline-offset: 2px;
	}
	.pipeline-list h3 {
		display: flex;
		align-items: center;
		gap: 0.4rem;
		font-size: 0.88rem;
		font-weight: 700;
	}
	.pipeline-list h3 :global(svg) {
		width: 1rem;
		height: 1rem;
		color: var(--ui-accent-ink);
	}
	.pipeline-list p {
		color: var(--muted-foreground);
		font-size: 0.8rem;
	}
	.skeleton-track > div {
		min-height: 3.75rem;
		border-radius: 0.75rem;
		background: var(--muted);
	}
	.traveler {
		position: fixed;
		z-index: 20;
		pointer-events: none;
		max-width: min(15rem, 55vw);
		padding: 0.4rem 0.65rem;
		border: 1px solid var(--ui-accent);
		border-radius: 0.65rem;
		background: var(--ui-accent-soft);
		color: var(--ui-accent-ink);
		font-size: 0.78rem;
		font-weight: 700;
		overflow-wrap: anywhere;
		animation: card-travel var(--duration) cubic-bezier(0.35, 0, 0.25, 1) var(--delay) both;
	}
	@keyframes card-travel {
		0% { opacity: 0; transform: translate(-50%, -50%); }
		15%, 82% { opacity: 1; }
		25% { transform: translate(calc(-50% + var(--x1)), calc(-50% + var(--y1))); }
		50% { transform: translate(calc(-50% + var(--x2)), calc(-50% + var(--y2))); }
		75% { transform: translate(calc(-50% + var(--x3)), calc(-50% + var(--y3))); }
		100% { opacity: 0; transform: translate(calc(-50% + var(--x4)), calc(-50% + var(--y4))); }
	}
	@media (max-width: 39.99rem) {
		/* Long work lists must start at the top of the scrollable sheet. */
		:global([data-testid='dialog-backdrop']:has(> .pipeline-detail)) {
			align-items: safe flex-end;
		}
	}
	@container pipeline (max-width: 39.99rem) {
		.pipeline-actions {
			display: grid;
			grid-template-columns: minmax(0, 1fr) auto;
			width: 100%;
		}
		.pipeline-actions input { width: 100%; min-width: 0; }
		.summary-link :global(svg),
		.pipeline-key > span { display: none; }
	}
	@media (prefers-reduced-motion: reduce) {
		.work-rotor[data-pipeline-motion='working'] { animation: none; }
		.traveler { display: none; }
	}
	@container pipeline (min-width: 40rem) {
		.pipeline-summary,
		.skeleton-summary {
			grid-template-columns: repeat(5, minmax(0, 1fr));
		}
		.pipeline-summary > div:first-child,
		.skeleton-summary > div:first-child {
			grid-column: auto;
		}
		.stage-head { padding-inline: 0.55rem; }
		.stage-title { font-size: 0.8rem; }
		.pipeline-track,
		.skeleton-track {
			grid-template-columns: minmax(0, 1.1fr) minmax(0, 1.85fr) minmax(0, 0.85fr) minmax(0, 1fr) minmax(0, 1fr);
			align-items: center;
		}
		.pipeline-track { column-gap: 1.45rem; }
		.track-work { padding-inline: 0; }
		.work-grid {
			grid-template-columns: minmax(0, 1fr);
		}
		.work-grid:not(.work-large) {
			padding: 0;
			border: 0;
			background: transparent;
		}
		.pipeline-aside {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
	@container pipeline (min-width: 56rem) {
		.pipeline-layout {
			grid-template-columns: minmax(0, 1fr) minmax(11.5rem, 0.27fr);
		}
		.pipeline-aside {
			grid-template-columns: minmax(0, 1fr);
		}
	}
</style>

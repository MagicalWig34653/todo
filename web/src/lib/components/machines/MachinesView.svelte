<script lang="ts">
	import LoadFailed from '../app/LoadFailed.svelte';
	import { DotText } from '#lib/components/ui/dot-text/index.js';
	import { onMount, untrack } from 'svelte';
	import { api, type Machine, type PipelineDeployment, type PipelineRelease, type QueueEntry, type SeatsSnapshot } from '#lib/api.js';
	import { auth } from '#lib/auth.svelte.js';
	import { cardDetail } from '#lib/cardDetail.svelte.js';
	import { t } from '#lib/i18n/index.js';
	import { liveRefresh, startLiveRefresh } from '#lib/liveRefresh.js';
	import { navigate } from '#lib/navigate.js';
	import { allowRefetch, durationText } from '#lib/now.js';
	import {
		itemIdentity, itemVersion, pipelineCounts, pipelineItems, pipelineStages, readPipelineVisit, savePipelineVisit,
		type PipelineItem, type PipelineStage, type PipelineVisit
	} from '#lib/pipelineOverview.js';
	import { longestJobs, machineBoard, projectKey, UNKNOWN_MACHINE, type MachineJob } from '#lib/machines.js';
	import { settingsPath } from '#lib/settingsNav.js';
	import { isReported, stationJam, versionCards } from '#lib/pipelineRight.js';
	import { clockTime } from '#lib/clockTime.js';
	import { countedSeats, isStale, seatCounts, sinceText } from '#lib/seats.js';
	import { ordersView, reviewWait, waitingForInfo, waitsForMe } from '#lib/seatsSituation.js';
	import { useSeatsData } from '#lib/seatsData.svelte.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Ticks } from '#lib/components/ui/ticks/index.js';
	import { FlowMap, type FlowSide } from '#lib/components/ui/flow-map/index.js';
	import Dialog from '../app/Dialog.svelte';
	import BrainOrders from '../seats/BrainOrders.svelte';
	import SeatsQueue from '../seats/SeatsQueue.svelte';
	import SeatTile from '../seats/SeatTile.svelte';
	import QueueTile from '../seats/QueueTile.svelte';
	import PipelineDeployments from '../pipeline/PipelineDeployments.svelte';
	import PipelineEntryFacts from '../pipeline/PipelineEntryFacts.svelte';
	import PipelineVersions from '../pipeline/PipelineVersions.svelte';
	import MachineCard from './MachineCard.svelte';
	import RunningView from './RunningView.svelte';
	import { noteMachines, ownsMachines } from '#lib/ownMachines.svelte.js';
	import ArrowUpRight from '@lucide/svelte/icons/arrow-up-right';
	import CircleHelp from '@lucide/svelte/icons/circle-help';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
	import UserRound from '@lucide/svelte/icons/user-round';

	const seats = useSeatsData();
	// Shared seat responses belong to the member view on "Jetzt". Never feed them to the owner's view.
	const snapshot = $derived(seats.data?.snapshot ?? null);
	const ref = $derived(seats.ref);
	const me = $derived(auth.user?.id ?? null);
	const stale = $derived(snapshot ? isStale(snapshot, ref) : false);
	const items = $derived(pipelineItems(snapshot, me));
	const orders = $derived(ordersView(snapshot?.orders, ref));

	let machines = $state<Machine[] | null>(null);
	const owns = $derived(ownsMachines());
	let doneToday = $state(0);
	let machinesFailed = $state(false);
	let machinesAt: number | null = null;
	async function loadMachines() {
		const account = me;
		const day = new Date();
		day.setHours(0, 0, 0, 0);
		try {
			const answer = await api.machines(day.toISOString());
			if (account !== me) return;
			machines = answer.machines;
			noteMachines(answer.machines.length);
			doneToday = answer.doneToday;
			machinesFailed = false;
			machinesAt = Date.now();
		} catch {
			machinesFailed = true;
		}
	}
	onMount(() => {
		void loadMachines();
		const unsubscribe = startLiveRefresh(() => {
			if (allowRefetch(machinesAt, Date.now(), liveRefresh.mode === 'poll' ? 'poll' : 'live')) return loadMachines();
		});
		// Devices report without a change on the board, so ask once a minute as well.
		const timer = setInterval(() => void loadMachines(), 60_000);
		return () => {
			unsubscribe();
			clearInterval(timer);
		};
	});
	const reload = () => Promise.all([seats.load(), loadMachines()]);

	// A chosen project keeps its name, so it stays in the picture when the report no longer names it.
	let selected = $state<{ side: FlowSide; key: string; name: string } | null>(null);
	let allProjects = $state(false);
	let detail = $state<PipelineStage>('ready');
	let selectedSeat = $state<string | null>(null);
	let detailOpen = $state(false);
	let onlyMine = $state(false);
	let search = $state('');
	const versionKey = (entry: PipelineRelease | PipelineDeployment) => entry.projectID ?? entry.project;
	// Choosing a project in the picture also narrows everything below it.
	const activeProject = $derived(selected?.side === 'left' ? selected.key : '');
	const scopedItems = $derived(activeProject ? items.filter((item) => projectKey(item) === activeProject) : items);
	const releases = $derived((snapshot?.releases ?? []).filter((entry) => !activeProject || versionKey(entry) === activeProject));
	const deployments = $derived((snapshot?.deployments ?? []).filter((entry) => !activeProject || versionKey(entry) === activeProject));
	const reportedSeats = $derived(countedSeats(snapshot?.seats ?? []));
	const occupancy = $derived(seatCounts(reportedSeats, snapshot?.header));
	const totalSeats = $derived(occupancy.running + occupancy.free + occupancy.blocked);
	const occupiedSeats = $derived(activeProject || onlyMine ? reportedSeats.filter((seat) =>
		seat.state === 'running' && (!activeProject || (seat.projectID ?? seat.project) === activeProject) &&
		(!onlyMine || waitsForMe(seat, me))
	).length : occupancy.running);
	type CardFacts = { fulfilled: number; total: number; reviewAt: string | null; myReview: boolean };
	const cardID = (item: PipelineItem) => (item.seat?.taskID ?? item.queue?.taskID)?.toLowerCase();
	let cardFacts = $state<{ account: string; cards: Record<string, CardFacts> }>();
	const factKey = $derived(scopedItems.flatMap((item) => {
		const id = cardID(item);
		return id && (item.stage === 'work' || item.stage === 'review') ? [`${item.stage}:${id}`] : [];
	}).sort().join(','));
	const factMinute = $derived(Math.floor(ref.getTime() / 60_000));
	$effect(() => {
		const account = me;
		const key = factKey;
		const minute = factMinute;
		if (!account || !key || !Number.isFinite(minute)) return;
		let current = true;
		// Only enrich tasks already named in this account's report. Card context enforces the board's access rules.
		void Promise.allSettled(key.split(',').map(async (entry) => {
			const id = entry.slice(entry.indexOf(':') + 1);
			const { progress, review } = await api.taskContext(id);
			return [id, {
				fulfilled: progress.criteriaDone,
				total: progress.criteriaTotal,
				reviewAt: review?.createdAt ?? null,
				myReview: review?.state === 'pending' && review.reviewerID?.toLowerCase() === account.toLowerCase()
			}] as const;
		})).then((reports) => {
			if (current && me === account) cardFacts = { account, cards: Object.fromEntries(reports.flatMap((report) => report.status === 'fulfilled' ? [report.value] : [])) };
		});
		return () => { current = false; };
	});
	function factsFor(id: string | null | undefined) {
		if (!id || !cardFacts || cardFacts.account !== me) return undefined;
		return cardFacts.cards[id.toLowerCase()];
	}
	const isMine = (item: PipelineItem) => item.mine || (item.stage === 'review' && Boolean(factsFor(cardID(item))?.myReview));
	const counts = $derived(pipelineCounts(scopedItems.map((item) => isMine(item) && !item.mine ? { ...item, mine: true } : item)));
	const mine = $derived(scopedItems.filter(isMine));
	const searchTerm = $derived(search.trim().toLocaleLowerCase('de-DE'));
	const searchHits = $derived(searchTerm ? scopedItems.filter((item) => (!onlyMine || isMine(item)) &&
		`${item.project} ${item.title}`.toLocaleLowerCase('de-DE').includes(searchTerm)) : []);
	// Cards in a version are still "somewhere": the page is not empty while one is reported, and the search finds them.
	const hasContent = $derived(items.length > 0 || versionCards(snapshot?.releases, []).length > 0);
	const versionHits = $derived(searchTerm && !onlyMine ? versionCards(releases, items.flatMap((item) => cardID(item) ?? []))
		.filter((card) => `${card.project} ${card.title}`.toLocaleLowerCase('de-DE').includes(searchTerm)) : []);
	const hitCount = $derived(searchHits.length + versionHits.length);
	let showAllNew = $state(false);
	let visit = $state<PipelineVisit | null>(null);
	let loadedVisitFor: string | null = null;
	const recent = $derived(visit === null ? [] : scopedItems.filter((item) => visit?.items[itemIdentity(item)] !== itemVersion(item)));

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

	const stageName = (id: PipelineStage) => t(`pipelineOverview.${id}`);
	const title = (item: PipelineItem) => item.title.trim() || t(item.release ? 'pipelineOverview.noVersion' : 'pipelineOverview.unnamed');
	const projectTitle = (item: PipelineItem) => item.project ? `${item.project} · ${title(item)}` : title(item);
	const stageItems = (stage: PipelineStage) => scopedItems.filter((item) => item.stage === stage && (!onlyMine || isMine(item)));
	// "Stau" per station: entries that hang there, or the orchestrator's verdict for the station.
	const jams = $derived(pipelineStages.flatMap((stage) => {
		const jam = stationJam(snapshot, scopedItems, stage, activeProject);
		return jam ? [{ stage, ...jam }] : [];
	}));
	const jamAge = (since: number | null) => since === null ? '' : t('pipelineOverview.jamSince', { duration: durationText((ref.getTime() - since) / 1000) });
	const jamLabel = $derived(jams.length > 1
		? t('pipelineOverview.jamStations', { count: jams.length, names: jams.map((jam) => stageName(jam.stage)).join(', ') })
		: jams[0] ? (jams[0].count > 0 ? t('pipelineOverview.atStation', { stage: stageName(jams[0].stage), count: jams[0].count }) : stageName(jams[0].stage)) : '');
	const reworkItems = $derived(scopedItems.filter((item) => item.rework && (item.stage === 'ready' || item.stage === 'work' || item.stage === 'waiting') && (!onlyMine || isMine(item))));
	const shownDetail = $derived(stageItems(detail).filter((item) => !selectedSeat || item.seat?.id === selectedSeat));
	const readySnapshot = $derived(snapshot ? {
		...snapshot,
		queue: shownDetail.flatMap((item) => item.queue ? [item.queue] : [])
	} : null);
	const reportTime = $derived(clockTime(snapshot?.updatedAt, ref));
	const visitTime = $derived(clockTime(visit?.seenAt, ref));
	const waitingSince = (item: PipelineItem) => item.seat?.waitingFor?.since ?? item.at ?? factsFor(cardID(item))?.reviewAt;
	function openStage(stage: PipelineStage, trigger: HTMLElement, seatID: string | null = null) {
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
	function openItem(item: PipelineItem, trigger: HTMLElement) {
		const id = cardID(item);
		if (id && item.stage === 'review' && factsFor(id)?.myReview) cardDetail.open({ type: 'review', id });
		else if (item.ref) cardDetail.open(item.ref);
		else openStage(item.stage, trigger, item.seat?.id);
	}
	const queueEntries = (list: PipelineItem[]): QueueEntry[] => list.flatMap((item) => item.queue ? [item.queue] : []);


	const board = $derived(machineBoard(onlyMine ? items.filter(isMine) : items, machines ?? []));
	const shownMachines = $derived(machines ?? []);
	const projectName = (name: string) => name || t('machines.noProject');
	const nodeName = (key: string) => key === UNKNOWN_MACHINE ? t('machines.unknownMachine') : (board.nodes.find((node) => node.key === key)?.name ?? key);
	const many = (count: number, one: 'machines.runningOne' | 'machines.waitingOne' | 'machines.tasksOne', more: 'machines.runningMany' | 'machines.waitingMany' | 'machines.tasksMany') =>
		count === 1 ? t(one) : t(more, { count });
	const figures = $derived([
		{ key: 'working', value: board.running, label: t(board.running === 1 ? 'machines.runningFigureOne' : 'machines.running') },
		{ key: 'waiting', value: board.waiting, label: t(board.waiting === 1 ? 'machines.waitingFigureOne' : 'machines.waiting'), warn: board.waiting > 0 },
		{ key: 'done', value: doneToday, label: t('machines.doneToday') },
		...(counts.stuck > 0 ? [{ key: 'stuck', value: counts.stuck, label: t(counts.stuck === 1 ? 'machines.stuckFigureOne' : 'machines.stuck'), warn: true }] : []),
		...(counts.mine > 0 ? [{ key: 'mine', value: counts.mine, label: t('machines.mine'), warn: true }] : [])
	]);
	// Every project of the report stays selectable, also one whose work is on no machine right now (the old project chips).
	const chosen = $derived(selected?.side === 'left' ? selected.key : null);
	const projectList = $derived.by(() => {
		const list = new Map(board.projects.map((project) => [project.key, project]));
		const others = [
			...(onlyMine ? items.filter(isMine) : items).map((item) => [projectKey(item), item.project] as const),
			...(onlyMine ? [] : [...(snapshot?.releases ?? []), ...(snapshot?.deployments ?? [])].map((entry) => [versionKey(entry), entry.project] as const))
		];
		for (const [key, name] of others) if (name && !list.has(key)) list.set(key, { key, name, running: 0, waiting: 0 });
		if (chosen !== null && !list.has(chosen)) list.set(chosen, { key: chosen, name: selected!.name, running: 0, waiting: 0 });
		return [...list.values()].sort((a, b) => a.name.localeCompare(b.name, 'de'));
	});
	// The picture names only projects with running or waiting work; the others come in on demand (card E75AC633).
	// Under "waits for me" the list holds only projects that wait for this person: none of them is ever hidden.
	const activeProjects = $derived(onlyMine ? projectList : projectList.filter((project) => project.running || project.waiting || project.key === chosen));
	const sources = $derived((allProjects ? projectList : activeProjects).map((project) => ({
		key: project.key,
		label: projectName(project.name),
		sub: project.running ? many(project.running, 'machines.runningOne', 'machines.runningMany') : project.waiting ? '' : t('machines.notOnMachine'),
		subWarn: project.waiting ? many(project.waiting, 'machines.waitingOne', 'machines.waitingMany') : ''
	})));
	const targets = $derived(board.nodes.map((node) => ({
		key: node.key,
		label: nodeName(node.key),
		// One line per piece of work ends here, so the words count the waiting ones too.
		sub: [
			many(node.running, 'machines.tasksOne', 'machines.tasksMany'),
			node.waiting ? many(node.waiting, 'machines.waitingOne', 'machines.waitingMany') : ''
		].filter(Boolean).join(' · '),
		icon: node.kind
	})));
	const links = $derived(board.jobs.map((job) => ({ from: job.project, to: job.machine, waiting: job.waiting })));
	const shownJobs = $derived(selected
		? board.jobs.filter((job) => selected!.side === 'left' ? job.project === selected!.key : job.machine === selected!.key)
		: longestJobs(board.jobs));
	const jobsTitle = $derived(!selected ? t('machines.longest')
		: selected.side === 'right' ? nodeName(selected.key)
		: projectName(projectList.find((project) => project.key === selected!.key)?.name ?? ''));
	// A choice whose machine is gone would dim the whole picture.
	$effect(() => {
		if (selected?.side === 'right' && !targets.some((node) => node.key === selected!.key)) selected = null;
	});
	const select = (side: FlowSide, key: string) => (selected = selected?.side === side && selected.key === key
		? null : { side, key, name: projectList.find((project) => project.key === key)?.name ?? '' });
	function age(since: string | null) {
		const time = since ? Date.parse(since) : NaN;
		return Number.isNaN(time) ? '' : durationText((ref.getTime() - time) / 1000);
	}
	// "Unknown" says nothing beyond that the work is on a place, which the list already does.
	const workStatus = { working: null, waiting: 'pipelineOverview.workWaiting', stuck: 'pipelineOverview.workStuck', unknown: null } as const;
	const recentIDs = $derived(new Set(recent.map((item) => item.id)));
	const where = (job: MachineJob) => job.waiting
		? (job.machine && machines ? `${t('machines.waitsForPlace')} · ${nodeName(job.machine)}` : t('machines.waitsForPlace'))
		: machines ? nodeName(job.machine!) : '';
	function openJob(job: MachineJob, trigger: HTMLElement) {
		if (job.item.stage === 'work') openStage('work', trigger, job.item.seat?.id);
		else openItem(job.item, trigger);
	}
	const stageCount = (id: PipelineStage) => id === 'release' ? releases.length : id === 'use' ? deployments.length : stageItems(id).length;
</script>

<!-- Without a machine of one's own there is nothing to show here: the work in the readable projects instead (card 9584F344). -->
{#if machines ? machines.length === 0 : owns === false}
	<RunningView />
{:else if !machines && owns === null && !hasContent}
	<!-- Not known yet whether this account has a machine: the same name as the tab and the menu entry, never "Rechner". -->
	<div data-testid="machines-unknown">
		<header class="mb-4">
			<h2 class="type-dot text-[2rem] leading-[1.1] sm:text-[2.625rem]" data-testid="view-heading"><DotText text={t('running.title')} /></h2>
		</header>
		{#if machinesFailed}
			<LoadFailed text={t('running.error')} onretry={reload} />
		{:else}
			<div role="status">
				<p class="sr-only">{t('running.loading')}</p>
				<div class="surface-well h-72 rounded-[26px]" aria-hidden="true"></div>
			</div>
		{/if}
	</div>
{:else}
<div class="@container/machines" data-testid="machines-view">
	<header class="mb-4 flex flex-wrap items-center gap-x-3 gap-y-2">
		<div class="flex flex-wrap items-baseline gap-x-3">
			<h2 class="type-dot text-[2rem] leading-[1.1] sm:text-[2.625rem]" data-testid="view-heading"><DotText text={t('machines.title')} /></h2>
			{#if snapshot && !stale && !seats.failed}
				<p class="label-mono inline-flex items-center gap-1.5" role="status">
					<span class="bg-success-fill size-1.5 rounded-full" aria-hidden="true"></span>{t('pipelineOverview.stand', { time: reportTime })}
				</p>
			{/if}
		</div>
		<div class="flex w-full flex-wrap items-center gap-2 sm:ml-auto sm:w-auto">
			{#if hasContent}
				<label class="sr-only" for="pipeline-search">{t('pipelineOverview.search')}</label>
				<Input type="search" id="pipeline-search" class="min-h-11 min-w-[min(11rem,100%)] flex-1 sm:w-44 sm:flex-none" bind:value={search} placeholder={t('pipelineOverview.search')} aria-controls="pipeline-search-results" />
				{#if mine.length > 0 || onlyMine}
					<Button variant="outline" class="min-h-11" aria-label={t('pipelineOverview.mineFilter')} aria-pressed={onlyMine} onclick={() => (onlyMine = !onlyMine)}>
						<UserRound aria-hidden="true" />{t('pipelineOverview.mineFilter')}{#if mine.length > 0}<span>· {mine.length}</span>{/if}
					</Button>
				{/if}
			{/if}
			{#if snapshot || seats.data?.shared?.length}
				<Button href="/now" variant="ghost" class="pipeline-places min-h-11" onclick={(event) => {
					if (event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
					event.preventDefault();
					navigate({ view: 'now' });
				}}>{t('area.now')}<ArrowUpRight aria-hidden="true" /></Button>
			{/if}
		</div>
	</header>

	{#if seats.failed}
		<LoadFailed text={t(snapshot ? 'machines.refreshError' : 'machines.error')} detail={snapshot ? `${t('pipelineOverview.stale', { time: reportTime })}.` : undefined} onretry={reload} class="mb-4" />
	{:else if machinesFailed}
		<LoadFailed text={t(machines ? 'machines.refreshError' : 'machines.error')} onretry={reload} class="mb-4" />
	{:else if stale}
		<p class="text-warning-ink bg-warning-soft mb-4 flex items-center gap-2 rounded-xl p-3 text-sm" role="status" data-testid="pipeline-stale">
			<TriangleAlert class="size-4 shrink-0" aria-hidden="true" />
			<span><strong>{t('pipelineOverview.stale', { time: reportTime })}.</strong> {t('pipelineOverview.staleHint')}</span>
		</p>
	{/if}

	{#if (seats.loading && !seats.data) || (machines === null && !machinesFailed) || (!hasContent && !seats.fresh && !seats.failed)}
		<div role="status" data-testid="pipeline-loading">
			<p class="sr-only">{t('machines.loading')}</p>
			<div class="surface-well h-72 rounded-[26px]" aria-hidden="true"></div>
			<div class="mt-4 grid gap-3 sm:grid-cols-2" aria-hidden="true">{#each Array(4) as _}<div class="surface-well h-32 rounded-[18px]"></div>{/each}</div>
		</div>
	{:else if (seats.data && (hasContent || !seats.failed)) || shownMachines.length > 0}
		<div id="pipeline-search-results">
			{#if searchTerm}
				<p class="text-muted-foreground mb-2 text-sm" role="status">{t(hitCount === 1 ? 'pipelineOverview.oneResult' : 'pipelineOverview.searchResults', { count: hitCount })}</p>
				{#if hitCount}
					<ul class="surface-module mb-3 divide-y rounded-2xl p-1.5">
						{#each searchHits.slice(0, 5) as item (item.id)}
							<li><Button variant="ghost" class="entry" onclick={(event) => openItem(item, event.currentTarget)}>
								<span class="block font-semibold">{projectTitle(item)}</span>
								<span class="text-muted-foreground block text-xs">{stageName(item.stage)}</span>
							</Button></li>
						{/each}
						{#each versionHits.slice(0, Math.max(0, 5 - searchHits.length)) as card (card.id)}
							<li><Button variant="ghost" class="entry" onclick={(event) => card.taskID ? cardDetail.open({ type: 'task', id: card.taskID }) : openStage('release', event.currentTarget)}>
								<span class="block font-semibold">{card.project} · {card.title}</span>
								<span class="text-muted-foreground block text-xs">{stageName('release')} · {t(`pipelineOverview.${card.state}`)} {card.version || t('pipelineOverview.noVersion')}</span>
							</Button></li>
						{/each}
					</ul>
					{#if hitCount > 5}<p class="text-muted-foreground mb-3 text-sm">{t('pipelineOverview.narrowSearch')}</p>{/if}
				{/if}
			{/if}
		</div>

		{#if !hasContent}
			<div class="surface-module mb-4 flex items-start gap-3 rounded-2xl p-4" data-testid="machines-empty">
				<CircleHelp class="text-muted-foreground mt-0.5 size-5 shrink-0" aria-hidden="true" />
				<div class="min-w-0"><p class="font-semibold">{t(shownMachines.length ? 'pipelineOverview.empty' : 'machines.empty')}</p>
					<p class="text-muted-foreground text-sm">{t(seats.data?.shared?.length ? 'pipelineOverview.sharedHint' : 'machines.emptyHint')}</p>
					{#if !seats.data?.shared?.length}<Button href={settingsPath('mcp')} variant="outline" class="mt-3 h-auto min-h-11 max-w-full py-2 whitespace-normal">{t('machines.connect')}</Button>{/if}</div>
			</div>
		{/if}

		<!-- Without the list of machines the picture could only show their internal keys: better no picture. -->
		{#if machines && (shownMachines.length > 0 || board.jobs.length > 0)}
			<FlowMap {figures} {sources} {targets} {links} {selected} onselect={select} sourceLabel={t('machines.projects')} targetLabel={t('machines.machines')} sourceEmpty={t(onlyMine ? 'machines.noProjectForMe' : 'machines.noActiveProject')}
				legend={{ running: t('machines.legendRunning'), waiting: t('machines.legendWaiting') }} />
			{#if activeProjects.length < projectList.length}
				<Button variant="ghost" class="text-muted-foreground mt-1 h-auto min-h-11 whitespace-normal" onclick={() => (allProjects = !allProjects)}>
					{allProjects ? t('machines.showActiveProjects') : t('machines.showAllProjects', { count: projectList.length })}
				</Button>
			{/if}
		{/if}

		<div class="mt-5 grid gap-x-6 gap-y-4 @min-[62rem]/machines:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)]">
			<section aria-labelledby="machine-jobs-title" data-testid="machine-jobs">
				<div class="mb-2 flex min-h-11 items-center justify-between gap-2 px-1">
					<h3 id="machine-jobs-title" class="text-[1.0625rem] font-semibold [overflow-wrap:anywhere]">{jobsTitle}</h3>
					{#if selected}<Button variant="outline" class="min-h-11" onclick={() => (selected = null)}>{t('machines.showAll')}</Button>{/if}
				</div>
				{#if shownJobs.length}
				<!-- The same facts the old diagram carried per piece of work: state, what it does, criteria, rework, your turn. -->
					<ul class="surface-module divide-y rounded-[18px] px-1.5 py-1">
						{#each shownJobs as job (job.item.id)}
							<li><Button variant="ghost" class="entry job" data-testid="machine-job" onclick={(event) => openJob(job, event.currentTarget)}>
								<span class="min-w-[min(11rem,100%)] flex-1">
									<span class="block break-words hyphens-auto">{title(job.item)}</span>
									<span class="text-muted-foreground block text-[0.8125rem]">{[projectName(job.item.project), where(job)].filter(Boolean).join(' · ')}</span>
									{@render jobFacts(job.item)}
								</span>
								<span class="text-muted-foreground font-mono text-[0.8125rem] whitespace-nowrap">{age(job.since)}</span>
							</Button></li>
						{/each}
					</ul>
				{:else}
					<p class="text-muted-foreground px-1 text-sm">{t(selected ? 'machines.nothingHere' : 'machines.nothingRunning')}</p>
				{/if}
			</section>
			{#if shownMachines.length}
				<section aria-labelledby="machine-list-title">
					<h3 id="machine-list-title" class="mb-2 flex min-h-11 items-center px-1 text-[1.0625rem] font-semibold">{t('machines.machines')}</h3>
					<ul class="grid grid-cols-[repeat(auto-fill,minmax(min(17rem,100%),1fr))] gap-3">
						{#each shownMachines as machine (machine.key)}<MachineCard {machine} {ref} />{/each}
					</ul>
				</section>
			{/if}
		</div>

		{#if seats.data}
			<section aria-labelledby="machine-stations-title" class="mt-6">
				<h3 id="machine-stations-title" class="mb-2 px-1 text-[1.0625rem] font-semibold">{t('machines.stations')}</h3>
				<ul class="grid grid-cols-[repeat(auto-fill,minmax(min(9.5rem,100%),1fr))] gap-2">
					{#each pipelineStages as id (id)}
						{@const jam = jams.find((found) => found.stage === id)}
						{@const hasMine = stageItems(id).some(isMine)}
						<li data-testid={`pipeline-stage-${id}`} class="min-w-0">
							<Button variant="outline" class="entry station" aria-label={stageName(id)} aria-describedby={`pipeline-stage-status-${id}`}
								onclick={(event) => openStage(id, event.currentTarget)}>
								<span class="flex flex-wrap items-baseline justify-between gap-x-2">
									<span class="flex-1 text-sm font-semibold">{stageName(id)}</span>
									<!-- Without a report there is no number: "0" would claim something nobody said. -->
									{#if isReported(snapshot, id) || stageCount(id) > 0 || !(id === 'merge' || id === 'release' || id === 'use')}
										<span class="text-2xl font-extralight tabular-nums" aria-hidden="true">{stageCount(id)}</span>
									{/if}
								</span>
								<span id={`pipeline-stage-status-${id}`} class="text-muted-foreground grid gap-0.5 text-xs">
									{#if id === 'work' && totalSeats > 0}
										<span>{t(totalSeats === 1 ? 'pipelineOverview.workOccupancyOne' : 'pipelineOverview.workOccupancy', { occupied: occupiedSeats, total: totalSeats })}</span>
									{:else if !isReported(snapshot, id) && stageCount(id) === 0 && !jam && (id === 'merge' || id === 'release' || id === 'use')}
										<span>{t('pipelineOverview.noReport')}</span>
									{:else if stageCount(id) === 0}<span>{t('pipelineOverview.emptyStage')}</span>
									{:else}<span class="sr-only">{stageCount(id)}</span>{/if}
									{#if id === 'review'}
										{@const reviewed = stageItems(id).filter((item) => !isMine(item) && item.queue?.reviewer?.trim() && (!item.queue.station || item.queue.station.state === 'running')).length}
										{#if reviewed > 0}<span>{t('pipelineOverview.withReviewer', { count: reviewed })}</span>{/if}
									{/if}
									{#if jam}
										<span class="text-warning-ink font-semibold">{[t('pipelineOverview.jam'), jam.count || '', jamAge(jam.since)].filter(Boolean).join(' · ')}</span>
										{#if jam.reason}<span class="text-warning-ink">{jam.reason}</span>{/if}
									{/if}
									{#if hasMine}<span class="text-warning-ink flex items-center gap-1 font-semibold"><UserRound class="size-3 shrink-0" aria-hidden="true" />{t('pipelineOverview.mine')}</span>{/if}
								</span>
							</Button>
						</li>
					{/each}
				</ul>
			</section>

			{#if snapshot?.orders?.length}
				<details class="surface-module mt-4 rounded-2xl px-3" data-testid="pipeline-order" id="pipeline-orders">
					<summary class="min-h-11 cursor-pointer content-center text-sm font-semibold">{t('seats.orders.title')} <span class="text-muted-foreground">({orders.active.length})</span>
						{#if orders.overdue > 0}
							<span class="text-destructive" data-testid="pipeline-orders-overdue">
								{orders.overdue === 1 ? t('seats.orders.overdueOne') : t('seats.orders.overdue', { count: orders.overdue })}
							</span>
						{/if}
					</summary>
					<BrainOrders orders={snapshot.orders} {ref} />
				</details>
			{/if}

			{#if hasContent}
				<div class="mt-4 grid gap-4 @min-[48rem]/machines:grid-cols-2">
					{#if reworkItems.length > 0}
						<section class="surface-module rounded-2xl p-3 @min-[48rem]/machines:col-span-2" data-testid="pipeline-rework">
							<h3 class="text-sm font-semibold">{t('pipelineOverview.returnPath')} · {t(reworkItems.length === 1 ? 'pipelineOverview.returnOne' : 'pipelineOverview.returnMany', { count: reworkItems.length })}</h3>
							<ul>
								{#each reworkItems.slice(0, 3) as item (item.id)}
									<li><Button variant="ghost" class="entry" onclick={(event) => openItem(item, event.currentTarget)}>
										<span class="block font-semibold">{projectTitle(item)}</span>
										<span class="text-muted-foreground block text-xs">{t('pipelineOverview.rework', { round: item.rework!.round })}{#if item.rework?.reason}: {item.rework.reason}{/if}</span>
									</Button></li>
								{/each}
							</ul>
						</section>
					{/if}
					<section class="surface-module rounded-2xl p-3" data-testid="pipeline-mine">
						<h3 class="text-sm font-semibold">{t('pipelineOverview.mine')}</h3>
						{#if mine.length === 0}<p class="text-muted-foreground text-sm">{t('pipelineOverview.noMine')}</p>
						{:else}<ul>
							{#each mine as item (item.id)}
								{@const waitingAt = waitingSince(item)}
								{@const waited = sinceText({ since: waitingAt }, ref)}
								<li><Button variant="ghost" class="entry" onclick={(event) => openItem(item, event.currentTarget)}>
									<span class="block font-semibold">{projectTitle(item)}</span>
									<span class="text-warning-ink block text-xs font-medium">{stageName(item.stage)}{#if waited}{' · '}<time datetime={waitingAt}>{waited}</time>{/if}</span>
									{#if item.seat?.waitingFor}<span class="text-muted-foreground block text-xs">{waitingForInfo(item.seat.waitingFor, ref, me).what}</span>
									{:else if item.activity}<span class="text-muted-foreground block text-xs">{item.activity}</span>{/if}
								</Button></li>
							{/each}
						</ul>{/if}
					</section>
					<section class="surface-module rounded-2xl p-3" data-testid="pipeline-new">
						<h3 class="text-sm font-semibold">{t('pipelineOverview.new')}{#if visitTime}{' ('}<time datetime={visit?.seenAt}>{visitTime}</time>{')'}{/if}</h3>
						{#if recent.length === 0}<p class="text-muted-foreground text-sm">{t('pipelineOverview.noNew')}</p>
						{:else}
							<ul>
								{#each showAllNew ? recent : recent.slice(0, 4) as item (item.id)}
									<li><Button variant="ghost" class="entry" onclick={(event) => openItem(item, event.currentTarget)}>
										<span class="block font-semibold">{#if reportTime}<time datetime={snapshot?.updatedAt} aria-label={t('pipelineOverview.stand', { time: reportTime })}>{`${reportTime} · `}</time>{/if}{projectTitle(item)}</span>
										<span class="text-muted-foreground block text-xs">{stageName(item.stage)}</span>
										{#if item.activity}<span class="text-muted-foreground block text-xs">{item.activity}</span>
										{:else if item.queue?.wish === 'startNow'}<span class="text-muted-foreground block text-xs">{t('pipelineOverview.pendingStart')}</span>{/if}
									</Button></li>
								{/each}
							</ul>
							{#if recent.length > 4 && !showAllNew}
								<Button variant="ghost" class="min-h-11" onclick={() => (showAllNew = true)}>{t('pipelineOverview.showMore', { count: recent.length - 4 })}</Button>
							{/if}
							<Button variant="outline" class="min-h-11" onclick={markSeen}>{t('pipelineOverview.markSeen')}</Button>
						{/if}
					</section>
				</div>
			{/if}
		{/if}
	{/if}
</div>

{#snippet criteria(item: PipelineItem)}
	{@const progress = factsFor(cardID(item))}
	{#if progress && progress.total > 0}
		<span class="flex items-center gap-2 text-xs">
			<Ticks percent={(progress.fulfilled / progress.total) * 100} count={Math.min(12, progress.total)} class="h-3 overflow-hidden"
				aria-label={t('pipelineOverview.criteria')} aria-valuenow={progress.fulfilled} aria-valuemax={progress.total} />
			<span aria-hidden="true">{t('pipelineOverview.criteriaDone', { done: progress.fulfilled, total: progress.total })}</span>
		</span>
	{/if}
{/snippet}

{#snippet jobFacts(item: PipelineItem)}
	{@const state = item.stage === 'work' ? workStatus[item.status] : null}
	{#if state}<span class={['block text-xs font-medium', item.status === 'stuck' ? 'text-warning-ink' : 'text-muted-foreground']}>{t(state)}</span>{/if}
	{#if item.activity}<span class="text-muted-foreground block text-xs">{item.activity}</span>{/if}
	{@render criteria(item)}
	{#if item.rework}<span class="text-warning-ink block text-xs">{t('pipelineOverview.rework', { round: item.rework.round })}</span>{/if}
	{#if item.queue?.wish === 'startNow'}<span class="text-ui-accent-ink block text-xs">{t('pipelineOverview.pendingStart')}</span>{/if}
	{#if isMine(item)}<span class="text-warning-ink flex items-center gap-1 text-xs font-semibold"><UserRound class="size-3 shrink-0" aria-hidden="true" />{t('pipelineOverview.mine')}</span>{/if}
	{#if recentIDs.has(item.id)}<span class="text-muted-foreground block text-xs">{t('pipelineOverview.newShort')}</span>{/if}
{/snippet}

{#snippet jamReason(stage: PipelineStage)}
	{@const jam = jams.find((found) => found.stage === stage)}
	{#if jam}
		<p class="text-warning-ink bg-warning-soft mb-3 rounded-xl p-3 text-sm font-semibold [overflow-wrap:anywhere]">
			{[t('pipelineOverview.jam'), jamAge(jam.since), jam.reason].filter(Boolean).join(' · ')}
		</p>
	{/if}
{/snippet}

{#snippet reworkFacts(list: PipelineItem[])}
	{#each list.filter((item) => item.rework) as item (item.id)}
		<div class="surface-well mt-3 rounded-2xl p-3 text-sm [overflow-wrap:anywhere]">
			<p class="font-semibold">{projectTitle(item)}</p>
			<PipelineEntryFacts {ref} rework={item.rework} trail={item.queue?.trail} />
		</div>
	{/each}
{/snippet}

<Dialog bind:open={detailOpen} title={stageName(detail)} sheet class="pipeline-detail max-sm:min-h-dvh max-sm:rounded-none" testid="pipeline-detail">
	{#if detail === 'ready' && readySnapshot}
		<SeatsQueue snapshot={readySnapshot} {ref} assignment={seats.data?.instant} onupdate={updateQueue} />
		{@render reworkFacts(shownDetail)}
	{:else if detail === 'release' && releases.length > 0}
		{@render jamReason('release')}
		<PipelineVersions {releases} {ref} cards />
	{:else if detail === 'use' && deployments.length > 0}
		{@render jamReason('use')}
		<PipelineDeployments {deployments} {ref} {me} />
	{:else if shownDetail.length === 0}
		{@render jamReason(detail)}
		<p class="text-muted-foreground text-sm">{t('pipelineOverview.emptyStage')}</p>
	{:else if detail === 'work'}
		<ul class="grid gap-3">
			{#each shownDetail as item (item.id)}
				{#if item.seat}
					<SeatTile seat={item.seat} {ref} {me} />
					{#if factsFor(cardID(item))?.total}<li class="surface-well rounded-2xl p-3">{@render criteria(item)}</li>{/if}
					{#if item.seat.rework || item.seat.trail?.length}
						<li class="surface-well rounded-2xl p-3 text-sm [overflow-wrap:anywhere]"><PipelineEntryFacts {ref} rework={item.seat.rework} trail={item.seat.trail} /></li>
					{/if}
				{/if}
			{/each}
		</ul>
	{:else if detail === 'review' || detail === 'merge' || (detail === 'test' && shownDetail.some((item) => item.queue?.type === 'pruefung'))}
		{@render jamReason(detail)}
		<ul class="surface-module divide-y rounded-2xl" data-testid="queue-checking">
			{#each queueEntries(shownDetail) as entry (entry.id)}
				{@const review = reviewWait(entry, ref)}
				<li class={['p-3 text-sm [overflow-wrap:anywhere]', (review.long || entry.stuck) && 'bg-warning-soft']} data-testid="queue-check" data-long={review.long || undefined}>
					{#if entry.taskID}
						<Button variant="link" class="text-foreground h-auto min-h-11 justify-start px-0 text-left font-semibold underline underline-offset-2 whitespace-normal" onclick={() => cardDetail.open({ type: 'task', id: entry.taskID! })}>
							{entry.project ? `${entry.project} · ` : ''}{entry.card || t('pipelineOverview.unnamed')}
						</Button>
					{:else}<p class="font-semibold">{entry.project ? `${entry.project} · ` : ''}{entry.card || t('pipelineOverview.unnamed')}</p>{/if}
					{#if !entry.station}<p class={review.long ? 'text-warning-ink' : 'text-muted-foreground'} data-testid="queue-check-wait">{review.text}</p>
					{:else if entry.reviewer && entry.station.state === 'running'}<p class="text-muted-foreground" data-testid="queue-check-wait">{review.text}</p>{/if}
					<PipelineEntryFacts {ref} station={entry.station} stuck={entry.stuck} rework={entry.rework} trail={entry.trail} />
				</li>
			{/each}
		</ul>
	{:else}
		<ul class="grid gap-3" data-testid={detail === 'waiting' ? 'queue-stuck' : 'queue-test'}>
			{#each queueEntries(shownDetail) as entry (entry.id)}
				<QueueTile {entry} {ref} />
			{/each}
		</ul>
		{@render reworkFacts(shownDetail)}
	{/if}
</Dialog>
{/if}

<style>
	/* Rows that open something keep the catalog key's behaviour but several left-aligned lines. */
	:global(.entry) { display: block; width: 100%; height: auto; min-height: 2.75rem; padding-block: 0.5rem; white-space: normal; text-align: left; font-weight: 400; line-height: 1.4; overflow-wrap: anywhere; }
	:global(.entry.job) { display: flex; flex-wrap: wrap; justify-content: flex-start; align-items: flex-start; gap: 0 0.75rem; }
	/* Long work lists must start at the top of the scrollable sheet on a phone. */
	@media (max-width: 39.99rem) {
		:global([data-testid='dialog-backdrop']:has(> .pipeline-detail)) { align-items: safe flex-end; }
	}
	:global(.entry.station) { display: grid; grid-template-columns: minmax(0, 1fr); place-content: start stretch; justify-items: stretch; gap: 0.25rem; height: 100%; }
</style>

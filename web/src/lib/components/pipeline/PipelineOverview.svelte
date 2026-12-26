<script lang="ts">
	import { DotText } from '#lib/components/ui/dot-text/index.js';
	import { onMount, tick, untrack } from 'svelte';
	import { api, type PipelineDeployment, type PipelineRelease, type QueueEntry, type SeatsSnapshot } from '#lib/api.js';
	import { auth } from '#lib/auth.svelte.js';
	import { cardDetail } from '#lib/cardDetail.svelte.js';
	import { t } from '#lib/i18n/index.js';
	import { navigate } from '#lib/navigate.js';
	import { durationText } from '#lib/now.js';
	import {
		itemIdentity, itemVersion, pipelineCounts, pipelineItems, pipelineStages, readPipelineVisit, savePipelineVisit,
		type PipelineItem, type PipelineStage, type PipelineVisit
	} from '#lib/pipelineOverview.js';
	import { isReported, stackLevel, stationJam, versionCards } from '#lib/pipelineRight.js';
	import { clockTime } from '#lib/clockTime.js';
	import { isStale, seatCounts, seatName, sinceText } from '#lib/seats.js';
	import { ordersView, reviewWait, waitingForInfo, waitsForMe } from '#lib/seatsSituation.js';
	import { useSeatsData } from '#lib/seatsData.svelte.js';
	import { ui } from '#lib/ui.svelte.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import Dialog from '../app/Dialog.svelte';
	import BrainOrders from '../seats/BrainOrders.svelte';
	import SeatsQueue from '../seats/SeatsQueue.svelte';
	import SeatTile from '../seats/SeatTile.svelte';
	import QueueTile from '../seats/QueueTile.svelte';
	import PipelineConnectors from './PipelineConnectors.svelte';
	import PipelineDeployments from './PipelineDeployments.svelte';
	import PipelineEntryFacts from './PipelineEntryFacts.svelte';
	import PipelineVersions from './PipelineVersions.svelte';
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
	import Undo2 from '@lucide/svelte/icons/undo-2';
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

	let detail = $state<PipelineStage>('ready');
	let selectedSeat = $state<string | null>(null);
	let detailOpen = $state(false);
	let onlyMine = $state(false);
	let projectFilter = $state('');
	let search = $state('');
	let track = $state<HTMLElement>();
	const projectKey = (item: PipelineItem) => item.seat?.projectID ?? item.queue?.projectID ?? item.release?.projectID ?? item.deployment?.projectID ?? item.project;
	const versionKey = (entry: PipelineRelease | PipelineDeployment) => entry.projectID ?? entry.project;
	const projects = $derived([...new Map([
		...items.filter((item) => item.project).map((item) => [projectKey(item), item.project] as const),
		...[...(snapshot?.releases ?? []), ...(snapshot?.deployments ?? [])].map((entry) => [versionKey(entry), entry.project] as const)
	])]);
	const activeProject = $derived(projects.some(([key]) => key === projectFilter) ? projectFilter : '');
	const scopedItems = $derived(activeProject ? items.filter((item) => projectKey(item) === activeProject) : items);
	const releases = $derived((snapshot?.releases ?? []).filter((entry) => !activeProject || versionKey(entry) === activeProject));
	const deployments = $derived((snapshot?.deployments ?? []).filter((entry) => !activeProject || versionKey(entry) === activeProject));
	const reportedSeats = $derived(snapshot?.seats ?? []);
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
	const layoutKey = $derived(JSON.stringify([onlyMine, scopedItems.map((item) => [item.id, item.stage, isMine(item)])]));
	let showAllNew = $state(false);
	let visit = $state<PipelineVisit | null>(null);
	let loadedVisitFor: string | null = null;
	const recent = $derived(visit === null ? [] : scopedItems.filter((item) => visit?.items[itemIdentity(item)] !== itemVersion(item)));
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
	function stationCounts(entries: PipelineItem[]) {
		return pipelineStages.flatMap((stage) => {
			const count = entries.filter((item) => item.stage === stage).length;
			return count > 0 ? [t('pipelineOverview.atStation', { stage: stageName(stage), count }).replaceAll(' ', '\u00a0')] : [];
		}).join(' / ');
	}
	const workingBreakdown = $derived(stationCounts(scopedItems.filter((item) => item.status === 'working')));
	const mineBreakdown = $derived(stationCounts(mine));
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
	// The gate and the return path only exist once the orchestrator reports the right half.
	const rightReported = $derived(isReported(snapshot, 'merge'));
	const reworkItems = $derived(scopedItems.filter((item) => item.rework && (item.stage === 'ready' || item.stage === 'work' || item.stage === 'waiting') && (!onlyMine || isMine(item))));
	let gateOpening = $state(false);
	let landed = $state<string[]>([]);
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
	const reportTime = $derived(clockTime(snapshot?.updatedAt, ref));
	const visitTime = $derived(clockTime(visit?.seenAt, ref));
	const waitingSince = (item: PipelineItem) => item.seat?.waitingFor?.since ?? item.at ?? factsFor(cardID(item))?.reviewAt;

	async function jumpToJam() {
		const stage = jams[0]?.stage;
		if (!stage) return;
		onlyMine = false;
		await tick();
		anchors[stage]?.focus({ preventScroll: true });
		anchors[stage]?.scrollIntoView({ block: 'center', behavior: reduced ? 'auto' : 'smooth' });
	}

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

	type Flight = { key: string; stage: PipelineStage; label: string; x: number; y: number; offsets: string; alongWire: boolean; duration: number; delay: number; back?: boolean; bundle?: number };
	let connectors = $state<ReturnType<typeof PipelineConnectors>>();
	const motionNode = (item: PipelineItem) => item.stage === 'work' ? `work:${item.seat?.id ?? item.id}` : item.stage;
	let anchors = $state<Partial<Record<PipelineStage, HTMLElement>>>({});
	let flights = $state<Flight[]>([]);
	let highlighted = $state<PipelineStage[]>([]);
	let hidden = $state(false);
	let reduced = $state(false);
	let previous: PipelineItem[] | null = null;
	let previousReport: string | null = null;
	let animationMounted = false;
	let highlightTimer: ReturnType<typeof setTimeout>;
	let gateTimer: ReturnType<typeof setTimeout>;
	let landedTimer: ReturnType<typeof setTimeout>;
	let previousRight: Pick<SeatsSnapshot, 'releases' | 'deployments'> | null = null;
	const animationActive = $derived(!hidden && !stale && !seats.failed);
	$effect(() => {
		if (!animationActive) flights = [];
	});
	const visiblePoint = (rect: DOMRect | undefined) => rect && rect.top >= 0 && rect.bottom <= innerHeight && rect.left >= 0 && rect.right <= innerWidth;

	function highlight(stages: PipelineStage[]) {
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
			clearTimeout(gateTimer);
			clearTimeout(landedTimer);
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
			const oldRight = previousRight;
			previousRight = active && snapshot ? { releases: snapshot.releases, deployments: snapshot.deployments } : null;
			if (!active || !report || report === oldReport || !prior) return;
			const runs = new Map(oldRight?.deployments?.map((entry) => [`${versionKey(entry)}:${entry.target}`, entry.version]));
			const arrivedAtYou = (snapshot?.deployments ?? []).flatMap((entry) => {
				const key = `${versionKey(entry)}:${entry.target}`;
				return entry.version && runs.has(key) && runs.get(key) !== entry.version ? [key] : [];
			});
			if (arrivedAtYou.length) {
				landed = arrivedAtYou;
				clearTimeout(landedTimer);
				landedTimer = setTimeout(() => (landed = []), 1700);
			}
			const known = new Map(oldRight?.releases?.map((entry) => [versionKey(entry), entry.published?.version]));
			// A newly published version travels as one package to "Im Einsatz".
			const packages = (snapshot?.releases ?? []).filter((entry) => (!activeProject || versionKey(entry) === activeProject) &&
				entry.published?.version && known.has(versionKey(entry)) && known.get(versionKey(entry)) !== entry.published.version);
			const old = new Map(prior.map((item) => [item.id, item]));
			const changes = current.filter((item) => {
				const before = old.get(item.id);
				return !before || itemVersion(before) !== itemVersion(item);
			});
			const moves = changes.filter((item) => item.stage !== 'release' && item.stage !== 'use' && old.has(item.id) && old.get(item.id)?.stage !== item.stage &&
				(!activeProject || projectKey(item) === activeProject) && (!onlyMine || isMine(item)));
			if (moves.some((item) => old.get(item.id)?.stage === 'review' && (item.stage === 'merge'))) {
				gateOpening = true;
				clearTimeout(gateTimer);
				gateTimer = setTimeout(() => (gateOpening = false), 900);
			}
			if (!moves.length && !packages.length) return;
			if (reduced || changes.length > 5 || detailOpen) {
				highlight([...moves.map((item) => item.stage), ...(packages.length ? ['release' as const] : [])]);
				return;
			}
			const starts = moves.map((item) => {
				const before = old.get(item.id)!;
				// Rejected work goes back along the dashed return path, which is only drawn once the new report is rendered.
				const back = Boolean(item.rework) && (before.stage === 'test' || before.stage === 'review');
				return { rect: anchors[before.stage]?.getBoundingClientRect(), route: back ? undefined : connectors?.sampleRoute(motionNode(before), motionNode(item)), before, back };
			});
			void tick().then(() => {
				if (!animationMounted || previousReport !== report || !animationActive || reduced) return;
				const direct: PipelineStage[] = [];
				const next: Flight[] = [];
				moves.forEach((item, index) => {
					const { rect: from, route: oldRoute, before, back } = starts[index];
					const to = anchors[item.stage]?.getBoundingClientRect();
					if (flights.length + next.length >= 3 || !from || !to || !visiblePoint(from) || !visiblePoint(to)) {
						direct.push(item.stage);
						return;
					}
					const route = back ? connectors?.sampleRoute('review', 'ready') : oldRoute ?? connectors?.sampleRoute(motionNode(before), motionNode(item));
					const [x, y] = route?.points[0] ?? [from.left + from.width / 2, from.top + from.height / 2];
					const dx = to.left + to.width / 2 - x;
					const dy = to.top + to.height / 2 - y;
					const offsets = [0.25, 0.5, 0.75, 1].map((progress, index) => {
						const [pointX, pointY] = route?.points[index + 1] ?? [x + progress * dx, y + progress * dy];
						return `--x${index + 1}:${pointX - x}px;--y${index + 1}:${pointY - y}px;`;
					}).join('');
					// Rework takes a quarter longer and says so while it travels.
					const duration = Math.min(1500, Math.max(600, (route?.length ?? Math.hypot(dx, dy)) * 2)) * (back ? 1.25 : 1);
					next.push({ key: `${report}:${item.id}`, stage: item.stage, label: back ? `${projectTitle(item)} · ${t('pipelineOverview.reworkMark')}` : projectTitle(item), x, y, offsets, alongWire: Boolean(route), duration, delay: next.length * 180, back });
				});
				for (const entry of packages) {
					const from = anchors.release?.getBoundingClientRect();
					const to = anchors.use?.getBoundingClientRect();
					if (flights.length + next.length >= 3 || !from || !to || !visiblePoint(from) || !visiblePoint(to)) {
						direct.push('release');
						continue;
					}
					const route = connectors?.sampleRoute('release', 'use');
					const [x, y] = route?.points[0] ?? [from.left + from.width / 2, from.top + from.height / 2];
					const offsets = [0.25, 0.5, 0.75, 1].map((progress, index) => {
						const [pointX, pointY] = route?.points[index + 1] ?? [x + progress * (to.left + to.width / 2 - x), y + progress * (to.top + to.height / 2 - y)];
						return `--x${index + 1}:${pointX - x}px;--y${index + 1}:${pointY - y}px;`;
					}).join('');
					const cards = (entry.published?.cards?.length ?? 0) + (entry.published?.moreCards ?? 0);
					next.push({ key: `${report}:package:${versionKey(entry)}`, stage: 'use', offsets, x, y, alongWire: Boolean(route),
						// First the cards bundle (0.5 s), then the package travels 1.3 times as long as a card.
						duration: Math.round(Math.min(1500, Math.max(600, (route?.length ?? Math.hypot(to.left - from.left, to.top - from.top)) * 2)) * 1.3),
						delay: next.length * 180 + 500, bundle: Math.min(3, cards),
						label: `${t('pipelineOverview.package', { project: entry.project, version: entry.published?.version ?? '' })}${cards ? ` · ${t(cards === 1 ? 'pipelineOverview.cardsOne' : 'pipelineOverview.cardsMany', { count: cards })}` : ''}` });
				}
				flights = [...flights, ...next];
				highlight(direct);
			});
		});
	});

	function arrived(flight: Flight) {
		flights = flights.filter((current) => current.key !== flight.key);
		highlight([flight.stage]);
	}
</script>

{#snippet workItem(item: PipelineItem, compact = false, branched = true)}
	{@const number = item.seat?.id.match(/(?:^|[- #])(\d+)$/)?.[1]}
	{@const progress = factsFor(cardID(item))}
	<Button variant="ghost"
		data-pipeline-node={branched && !compact ? `work:${item.seat?.id ?? item.id}` : undefined}
		class={['work-item', item.status === 'stuck' && 'work-stuck', compact && 'work-compact']}
		aria-label={compact ? `${item.seat ? seatName(item.seat) : ''} · ${title(item)} · ${item.project} · ${t(workStatus[item.status])}` : undefined}
		onclick={(event) => openStage('work', event.currentTarget, item.seat?.id)}
		data-testid="pipeline-work-item"
	>
		<span class="work-ring">
			<span class="work-rotor" data-pipeline-motion={item.status} aria-hidden="true"><RefreshCw class="size-full" strokeWidth={1.6} /></span>
			{#if item.seat && number}
				<span class="sr-only">{seatName(item.seat)}</span>
				<span class="work-number" aria-hidden="true">{number}</span>
			{/if}
		</span>
		<span class="min-w-0">
			{#if item.seat && !number}<span class="text-muted-foreground block text-xs font-medium">{seatName(item.seat)}</span>{/if}
			{#if compact}
				<span class="block text-xs font-medium">{item.project || title(item)}</span>
			{:else}
				<span class="block work-title">{#if item.project}<strong class="work-project">{item.project}</strong><span class="work-separator">{' · '}</span><wbr />{/if}{title(item)}</span>
				{#if item.status !== 'working' || !item.activity}<span class="text-muted-foreground block text-xs font-medium work-status">{t(workStatus[item.status])}</span>{/if}
				{#if item.activity}<span class="text-muted-foreground block text-xs">{item.activity}</span>{/if}
				{#if progress && progress.total > 0}
					{@const segments = Math.min(progress.total, 7)}
					<span class="work-progress" role="progressbar" aria-label={t('pipelineOverview.criteria')} aria-valuenow={progress.fulfilled} aria-valuemax={progress.total}>
						<span class="work-steps" aria-hidden="true">
							{#each Array(segments) as _, index}<span class:completed={(index + 1) * progress.total <= progress.fulfilled * segments}></span>{/each}
						</span>
						<span aria-hidden="true">{t('pipelineOverview.criteriaDone', { done: progress.fulfilled, total: progress.total })}</span>
					</span>
				{/if}
				{#if item.rework}<span class="rework-mark">{t('pipelineOverview.rework', { round: item.rework.round })}</span>{/if}
				{#if item.mine}<span class="text-warning-ink mt-1 flex items-center gap-1 text-xs font-semibold"><UserRound class="size-3" aria-hidden="true" />{t('pipelineOverview.mine')}</span>{/if}
			{/if}
		</span>
		{#if recentIDs.has(item.id)}<span class="new-dot" role="img" aria-label={t('pipelineOverview.legendNew')}></span>{/if}
	</Button>
{/snippet}

{#snippet station(id: PipelineStage)}
	{@const Icon = stageIcon[id]}
	{@const entries = stageItems(id)}
	{@const hasNew = entries.some((item) => recentIDs.has(item.id))}
	{@const hasMine = entries.some(isMine)}
	{@const beingReviewed = id === 'review' ? entries.filter((item) => !isMine(item) && item.queue?.reviewer?.trim() && (!item.queue.station || item.queue.station.state === 'running')).length : 0}
	{@const workingHere = id === 'work' ? entries.filter((item) => item.status === 'working').length : 0}
	{@const jam = jams.find((found) => found.stage === id)}
	{@const versions = id === 'release' ? releases.length : id === 'use' ? deployments.length : 0}
	{@const gate = id === 'review' && rightReported && (entries.length > 0 || gateOpening)
		? (gateOpening || entries.some((item) => item.queue?.station?.state === 'passed') ? 'open' : 'closed') : null}
	{@const movingHere = flights.filter((flight) => flight.stage === id && !flight.key.includes(':package:')).length}
	<div data-testid={`pipeline-stage-${id}`} class={['station', `station-${id}`]}>
		<Button variant="ghost"
			
			data-stack={jam ? stackLevel(jam.count) || undefined : undefined}
			data-pipeline-node={id === 'work' ? 'work' : undefined}
			class={['stage-head', jam && 'stage-jam', hasMine && !jam && 'stage-mine', highlighted.includes(id) && 'stage-arrived']}
			aria-label={stageName(id)}
			aria-describedby={`pipeline-stage-status-${id}`}
			{@attach (node: HTMLElement) => { anchors[id] = node; }}
			onclick={(event) => openStage(id, event.currentTarget)}
		>
			<span class="stage-title flex flex-wrap items-center gap-1.5 text-sm font-semibold">
				{#if id === 'review'}<span class="review-diamond" aria-hidden="true">{#if hasMine}<UserRound class="size-3" />{:else}<Icon class="size-3" />{/if}</span>
				{:else if id !== 'work' && id !== 'waiting'}<Icon class="size-4 shrink-0" aria-hidden="true" />{/if}
				{stageName(id)}
				{#if id !== 'work' && id !== 'release' && id !== 'use' && entries.length > 0}<span class="stage-count">{Math.max(0, entries.length - movingHere)}</span>{/if}
				{#if hasNew}<span class="new-dot" role="img" aria-label={t('pipelineOverview.legendNew')}></span>{/if}
			</span>
			<span id={`pipeline-stage-status-${id}`} class="grid gap-1 text-xs">
				{#if id === 'work' && totalSeats > 0}
					<span class="text-muted-foreground">
						{t(totalSeats === 1 ? 'pipelineOverview.workOccupancyOne' : 'pipelineOverview.workOccupancy', { occupied: occupiedSeats, total: totalSeats })}
						{' · '}{t(workingHere === 1 ? 'pipelineOverview.workActiveOne' : 'pipelineOverview.workActive', { count: workingHere })}
					</span>
				{:else if entries.length === 0 && versions === 0}<span class="text-muted-foreground">{t('pipelineOverview.emptyStage')}</span>
				{:else}<span class="sr-only">{entries.length}</span>{/if}
				{#if gate}
					<span class="text-muted-foreground flex items-center gap-1.5" data-testid="pipeline-gate" data-gate={gate}>
						<span class="gate" aria-hidden="true"><i></i><i></i></span>{t(gate === 'open' ? 'pipelineOverview.gateOpen' : 'pipelineOverview.gateClosed')}
					</span>
				{/if}
				{#if id === 'test' && entries.length > 0}<span class="text-muted-foreground">{t(entries.length === 1 ? 'pipelineOverview.oneTest' : 'pipelineOverview.testCount', { count: entries.length })}</span>{/if}
				{#if beingReviewed > 0}<span class="text-muted-foreground">{t('pipelineOverview.withReviewer', { count: beingReviewed })}</span>{/if}
				{#if jam}
					<span class="text-warning-ink flex items-center gap-1 font-semibold">
						<TriangleAlert class="size-3.5 shrink-0" aria-hidden="true" />{[t('pipelineOverview.jam'), jam.count || '', jamAge(jam.since)].filter(Boolean).join(' · ')}
					</span>
					{#if jam.reason && id !== 'work' && id !== 'release' && id !== 'use'}<span class="text-warning-ink">{jam.reason}</span>
					{:else if jam.reason && (id === 'release' || id === 'use') && jam.count === 0}<span class="text-warning-ink">{jam.reason}</span>{/if}
				{/if}
				{#if hasMine}<span class="text-warning-ink flex items-center gap-1 font-semibold"><UserRound class="size-3 shrink-0" aria-hidden="true" />{t('pipelineOverview.mine')}</span>{/if}
			</span>
		</Button>
		{#if id === 'work'}
			{@render station('waiting')}
		{/if}
		{#if id === 'work' && entries.length > 0}
			<div class={['work-list', entries.length > 3 && 'work-grid', entries.length > 6 && 'work-large']} data-pipeline-node="work-group" style:--places={Math.min(3, entries.length)}>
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
		{:else if id === 'release' && versions > 0}
			<div class="station-preview"><PipelineVersions {releases} {ref} /></div>
		{:else if id === 'use' && versions > 0}
			<div class="station-preview">
				<h3 class="label-mono mb-1">{t('pipelineOverview.runsAtYou')}</h3>
				<PipelineDeployments {deployments} {ref} {me} {landed} />
			</div>
		{:else if id === 'merge' && entries.length > 0}
			<ul class="station-preview">
				{#each entries.slice(0, 3) as item (item.id)}
					<li><Button variant="ghost" class="preview-entry" onclick={(event) => openItem(item, event.currentTarget)}>
						{#if item.project}<span class="text-muted-foreground block text-xs">{item.project}</span>{/if}
						<span class="block font-medium">{title(item)}{#if recentIDs.has(item.id)} <span class="new-dot" role="img" aria-label={t('pipelineOverview.legendNew')}></span>{/if}</span>
					</Button></li>
				{/each}
				{#if entries.length > 3}
					<li><Button variant="ghost" class="preview-entry underline underline-offset-2" onclick={(event) => openStage(id, event.currentTarget)}>{t('pipelineOverview.showMore', { count: entries.length - 3 })}</Button></li>
				{/if}
			</ul>
		{:else if id === 'ready' && entries.length > 0}
			<ul class="station-preview">
				{#each entries.slice(0, 3) as item (item.id)}
					<li>
						<Button variant="ghost" class="preview-entry" onclick={(event) => openItem(item, event.currentTarget)}>
							{#if item.project}<span class="text-muted-foreground block text-xs">{item.project}</span>{/if}
							<span class="block font-medium">
								{title(item)}{#if !ui.wide && recentIDs.has(item.id)} <span class="new-dot" role="img" aria-label={t('pipelineOverview.legendNew')}></span>{/if}
							</span>
							{#if ui.wide && recentIDs.has(item.id)}
								<span class="preview-new"><span class="new-dot" aria-hidden="true"></span>{t('pipelineOverview.newShort')}</span>
							{/if}
							{#if item.rework}<span class="rework-mark">{t('pipelineOverview.rework', { round: item.rework.round })}</span>{/if}
							{#if item.queue?.wish === 'startNow'}<span class="text-ui-accent-ink block text-xs">{t('pipelineOverview.pendingStart')}</span>{/if}
						</Button>
					</li>
				{/each}
				{#if entries.length > 3}
					<li><Button variant="ghost" class="preview-entry underline underline-offset-2" onclick={(event) => openStage(id, event.currentTarget)}>{t('pipelineOverview.showMore', { count: entries.length - 3 })}</Button></li>
				{/if}
			</ul>
		{/if}
	</div>
{/snippet}

{#snippet brainOrders()}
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
{/snippet}

<div class="@container/pipeline" data-testid="pipeline-view" data-pause={!animationActive || undefined}>
	<header class="pipeline-head">
		<div class="pipeline-title">
			<h2 class="type-dot text-[2rem] leading-[1.1] sm:text-[2.625rem]" data-testid="view-heading"><DotText text={t('pipelineOverview.title')} /></h2>
			{#if snapshot && !stale && !seats.failed}
				<p class="label-mono inline-flex items-center gap-1.5" role="status">
					<span class="bg-success-fill size-1.5 rounded-full" aria-hidden="true"></span>{t('pipelineOverview.stand', { time: reportTime })}
				</p>
			{/if}
		</div>
		{#if projects.length}
			<div class="project-filters" role="group" aria-label={t('pipelineOverview.projectFilter')}>
				<Button variant="outline" class="pipeline-chip" aria-pressed={!activeProject} onclick={() => (projectFilter = '')}>{t('pipelineOverview.allProjects')}</Button>
				{#each projects as [key, name] (key)}
					<Button variant="outline" class="pipeline-chip" aria-pressed={activeProject === key} onclick={() => (projectFilter = key)}>{name}</Button>
				{/each}
			</div>
		{/if}
		<!-- Search and "Plätze" wrap together, so neither is left alone on a second line. -->
		<div class="pipeline-end">
			{#if hasContent}
				<div class="pipeline-actions">
					<label class="sr-only" for="pipeline-search">{t('pipelineOverview.search')}</label>
					<Input type="search" id="pipeline-search" bind:value={search} placeholder={t('pipelineOverview.search')} aria-controls="pipeline-search-results" />
					{#if mine.length > 0 || onlyMine}
						<Button variant="outline" class="pipeline-mine" aria-label={t('pipelineOverview.mineFilter')} aria-describedby={mine.length > 0 ? 'pipeline-mine-count' : undefined} aria-pressed={onlyMine} onclick={() => (onlyMine = !onlyMine)}>
							<UserRound aria-hidden="true" />{t('pipelineOverview.mineFilter')}{#if mine.length > 0}<span id="pipeline-mine-count">· {mine.length}</span>{/if}
						</Button>
					{/if}
				</div>
			{/if}
			{#if snapshot || seats.data?.shared?.length}
				<Button href="/now" variant="ghost" class="pipeline-places" onclick={(event) => {
					if (event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
					event.preventDefault();
					navigate({ view: 'now' });
				}}>{t('area.now')}<ArrowUpRight aria-hidden="true" /></Button>
			{/if}
		</div>
	</header>

	{#if seats.failed}
		<div class="surface-module border-warning text-warning-ink mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border-l-4 p-3 text-sm" role="alert">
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

	{#if (seats.loading && !seats.data) || (!hasContent && !seats.fresh && !seats.failed)}
		<div role="status" data-testid="pipeline-loading">
			<p class="sr-only">{t('pipelineOverview.loading')}</p>
			<div class="skeleton-summary" aria-hidden="true">{#each Array(5) as _}<div></div>{/each}</div>
			<div class="skeleton-track" aria-hidden="true">{#each Array(5) as _}<div></div>{/each}</div>
		</div>
	{:else if seats.data && (hasContent || !seats.failed)}
		<!-- A failed read says nothing about an empty pipeline: no "nothing here" text from the kept answer. -->
		{#if !hasContent}
			<div class="surface-module mb-4 flex items-start gap-3 rounded-2xl p-4">
				<CircleHelp class="text-muted-foreground mt-0.5 size-5 shrink-0" aria-hidden="true" />
				<div><p class="font-semibold">{t('pipelineOverview.empty')}</p>
					<p class="text-muted-foreground text-sm">{t(seats.data.shared?.length ? 'pipelineOverview.sharedHint' : 'pipelineOverview.emptyHint')}</p></div>
			</div>
		{:else}
			<div id="pipeline-search-results">
				{#if searchTerm}
					<p class="search-count" role="status">{t(hitCount === 1 ? 'pipelineOverview.oneResult' : 'pipelineOverview.searchResults', { count: hitCount })}</p>
					{#if hitCount}
						<ul class="search-results">
							{#each searchHits.slice(0, 5) as item (item.id)}
								<li><Button variant="ghost" class="preview-entry" onclick={(event) => openItem(item, event.currentTarget)}>
									<span class="block font-semibold">{projectTitle(item)}</span>
									<span class="text-muted-foreground text-xs">{stageName(item.stage)}</span>
								</Button></li>
							{/each}
							{#each versionHits.slice(0, Math.max(0, 5 - searchHits.length)) as card (card.id)}
								<li><Button variant="ghost" class="preview-entry" onclick={(event) => card.taskID ? cardDetail.open({ type: 'task', id: card.taskID }) : openStage('release', event.currentTarget)}>
									<span class="block font-semibold">{card.project} · {card.title}</span>
									<span class="text-muted-foreground text-xs">{stageName('release')} · {t(`pipelineOverview.${card.state}`)} {card.version || t('pipelineOverview.noVersion')}</span>
								</Button></li>
							{/each}
						</ul>
						{#if hitCount > 5}<p class="search-count">{t('pipelineOverview.narrowSearch')}</p>{/if}
					{/if}
				{/if}
			</div>
			<ul class="pipeline-summary" data-testid="pipeline-summary">
				<li data-testid="pipeline-count-total" data-count={scopedItems.length}>
					<strong>{scopedItems.length}</strong><span class="summary-label">{t('pipelineOverview.total')}</span><span class="summary-hint">{breakdown}</span>
				</li>
				<li data-testid="pipeline-count-working" data-count={counts.working}>
					<strong>{counts.working}</strong><span class="summary-label">{t('pipelineOverview.running')}</span>
					{#if workingBreakdown}<span class="summary-hint">{workingBreakdown}</span>{/if}
				</li>
				<li class:warn-summary={jams.length > 0} data-testid="pipeline-count-stuck" data-count={counts.stuck}>
					<strong>{counts.stuck}</strong><span class="summary-label">{t('pipelineOverview.stuck')}</span>
					{#if jams.length > 0}<Button variant="ghost" class="summary-link" onclick={jumpToJam}>{jamLabel}</Button>{/if}
				</li>
				<li class:mine-summary={mine.length > 0} data-testid="pipeline-count-mine" data-count={counts.mine}>
					<strong>{counts.mine}</strong><span class="summary-label">{t('pipelineOverview.mine')}</span>
					{#if mineBreakdown}<span class="summary-hint">{mineBreakdown}</span>{/if}
					{#if counts.mineStuck > 0}<span class="summary-hint">{t('pipelineOverview.mineWaiting', { count: counts.mineWaiting })} + {t('pipelineOverview.mineStuck', { count: counts.mineStuck })}</span>{/if}
				</li>
				<li>
					<strong>{recent.length}</strong><span class="summary-label summary-new">{t('pipelineOverview.new')}</span><span class="summary-label summary-new-short" aria-hidden="true">{t('pipelineOverview.newShort')}</span>
					{#if visitTime}<time class="summary-hint" datetime={visit?.seenAt}>{visitTime}</time>{/if}
				</li>
			</ul>
			{#if jams.length > 0}
				<div class="mobile-jam">
					<span><TriangleAlert class="size-3.5 shrink-0" aria-hidden="true" />{t('pipelineOverview.jamAt')}</span>
					<Button variant="outline" class="min-h-11" onclick={jumpToJam}>{jamLabel}</Button>
				</div>
			{/if}
		{/if}

		<div class="pipeline-layout">
			<div class="pipeline-diagram">
				{#if hasContent}
					<div class="pipeline-key">
						<span><span class="new-dot" aria-hidden="true"></span>{t('pipelineOverview.legendNew')}</span>
						<span><TriangleAlert class="text-warning-ink size-3.5" aria-hidden="true" />{t('pipelineOverview.legendStuck')}</span>
						<span><UserRound class="text-warning-ink size-3.5" aria-hidden="true" />{t('pipelineOverview.legendMine')}</span>
					</div>
				{/if}
				{#if !ui.wide}{@render brainOrders()}{/if}
				<section class="pipeline-track" aria-label={t('pipelineOverview.diagram')} bind:this={track}>
					<PipelineConnectors bind:this={connectors} diagram={track} {layoutKey} returning={flights.some((flight) => flight.back)} />
					<div class="track-ready" data-pipeline-node="ready">{@render station('ready')}</div>
					<div class="track-work">
						{@render station('work')}
					</div>
					<div class="track-test" data-pipeline-node="test">{@render station('test')}</div>
					<div class="track-review" data-pipeline-node="review">{@render station('review')}</div>
					{#if reworkItems.length > 0}
						<div class="track-rework" data-pipeline-node="rework" data-testid="pipeline-rework">
							<p><Undo2 class="size-3.5 shrink-0" aria-hidden="true" /><strong>{t('pipelineOverview.returnPath')}</strong>
								{t(reworkItems.length === 1 ? 'pipelineOverview.returnOne' : 'pipelineOverview.returnMany', { count: reworkItems.length })}</p>
							<ul>
								{#each reworkItems.slice(0, 3) as item (item.id)}
									<li><Button variant="ghost" class="preview-entry" onclick={(event) => openItem(item, event.currentTarget)}>
										<span class="block font-semibold">{projectTitle(item)}</span>
										<span class="text-muted-foreground block text-xs">{t('pipelineOverview.rework', { round: item.rework!.round })}{#if item.rework?.reason}: {item.rework.reason}{/if}</span>
									</Button></li>
								{/each}
							</ul>
						</div>
					{/if}
					<div class="track-later">
						{#each ['merge', 'release', 'use'] as const as id (id)}
							{@const Icon = stageIcon[id]}
							{#if isReported(snapshot, id) || stageItems(id).length > 0 || jams.some((jam) => jam.stage === id)}
								<div class="track-station" data-pipeline-node={id}>{@render station(id)}</div>
							{:else}
								<div data-testid={`pipeline-stage-${id}`} data-pipeline-node={id} class="stage-head stage-unavailable">
									<span class="flex items-center gap-1.5 text-sm font-semibold"><Icon class="size-4 shrink-0" aria-hidden="true" />{stageName(id)}</span>
									<span class="text-xs">{t('pipelineOverview.noReport')}</span>
								</div>
							{/if}
						{/each}
					</div>
				</section>
				{#if ui.wide}{@render brainOrders()}{/if}
			</div>
			{#if hasContent}
				<aside class="pipeline-aside" aria-labelledby="pipeline-overview-title">
					<h2 id="pipeline-overview-title">{t('pipelineOverview.overview')}</h2>
					<section class="pipeline-list">
						<h3 class="mine-heading"><UserRound aria-hidden="true" />{t('pipelineOverview.mine')}</h3>
						{#if mine.length === 0}<p>{t('pipelineOverview.noMine')}</p>
						{:else}<ul>
							{#each mine as item (item.id)}
								{@const waitingAt = waitingSince(item)}
								{@const age = sinceText({ since: waitingAt }, ref)}
								<li><Button variant="ghost" class="preview-entry" onclick={(event) => openItem(item, event.currentTarget)}>
									<span class="block font-semibold">{projectTitle(item)}</span>
									<span class="text-warning-ink block text-xs font-medium">{stageName(item.stage)}{#if age}{' · '}<time datetime={waitingAt}>{age}</time>{/if}</span>
									{#if item.seat?.waitingFor}<span class="text-muted-foreground block text-xs">{waitingForInfo(item.seat.waitingFor, ref, me).what}</span>
									{:else if item.activity}<span class="text-muted-foreground block text-xs">{item.activity}</span>{/if}
								</Button></li>
							{/each}
						</ul>{/if}
					</section>
					<section class="pipeline-list" data-testid="pipeline-new">
						<h3>
							<CircleDot class="shrink-0" aria-hidden="true" />
							<span>{t('pipelineOverview.new')}{#if visitTime}{' ('}<time datetime={visit?.seenAt}>{visitTime}</time>{')'}{/if}</span>
						</h3>
						{#if recent.length === 0}<p>{t('pipelineOverview.noNew')}</p>
						{:else}
							<ul>
								{#each showAllNew ? recent : recent.slice(0, 4) as item (item.id)}
									<li><Button variant="ghost" class="preview-entry" onclick={(event) => openItem(item, event.currentTarget)}>
										<span class="block font-semibold">{#if reportTime}<time datetime={snapshot?.updatedAt} aria-label={t('pipelineOverview.stand', { time: reportTime })}>{`${reportTime} · `}</time>{/if}{projectTitle(item)}</span>
										<span class="text-ui-accent-ink block text-xs font-medium">{stageName(item.stage)}</span>
										{#if ui.wide && item.activity}<span class="text-muted-foreground block text-xs">{item.activity}</span>
										{:else if ui.wide && item.queue?.wish === 'startNow'}<span class="text-muted-foreground block text-xs">{t('pipelineOverview.pendingStart')}</span>{/if}
									</Button></li>
								{/each}
							</ul>
							{#if recent.length > 4 && !showAllNew}
								<Button variant="ghost" class="min-h-11" onclick={() => (showAllNew = true)}>{t('pipelineOverview.showMore', { count: recent.length - 4 })}</Button>
							{/if}
							<Button variant="outline" class="min-h-11 px-2 text-xs" onclick={markSeen}>{t('pipelineOverview.markSeen')}</Button>
						{/if}
					</section>
				</aside>
			{/if}
		</div>

	{/if}
</div>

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

{#each flights as flight (flight.key)}
	{#each { length: flight.bundle ?? 0 }, index}
		<span class="bundle-card" data-testid="pipeline-bundle" aria-hidden="true" style:left={flight.x + 'px'} style:top={flight.y + 'px'}
			style:--from={(index - ((flight.bundle ?? 1) - 1) / 2) * 3.5 + 'rem'} style:--delay={flight.delay - 500 + index * 110 + 'ms'}></span>
	{/each}
	<span class="traveler" data-testid="pipeline-traveler" data-along-wire={flight.alongWire || undefined} aria-hidden="true"
		style={flight.offsets} style:left={flight.x + 'px'} style:top={flight.y + 'px'}
		style:--duration={flight.duration + 'ms'} style:--delay={flight.delay + 'ms'} onanimationend={() => arrived(flight)}>
		{flight.label}
	</span>
{/each}

<style>
	/* The catalog key carries the behaviour; these boxes keep their own shape (several lines, left aligned). */
	:global(.stage-head),
	:global(.work-item),
	:global(.preview-entry),
	:global(.summary-link) {
		height: auto;
		flex-shrink: 1;
		justify-content: flex-start;
		align-items: stretch;
		white-space: normal;
		font-weight: 400;
		line-height: 1.5;
	}
	:global(.preview-entry) { display: block; }
	.pipeline-head,
	.pipeline-title,
	.pipeline-actions,
	.project-filters {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.45rem;
	}
	.pipeline-head {
		gap: 0.55rem 0.75rem;
		margin-bottom: 0.85rem;
	}
	.pipeline-head :global(.pipeline-places) { margin-inline-start: auto; }
	.pipeline-end { display: contents; }
	.pipeline-head :global(.pipeline-chip[aria-pressed='true']) {
		border-color: var(--foreground);
		background: var(--foreground);
		color: var(--background);
	}
	.pipeline-head :global(.pipeline-mine[aria-pressed='true']) {
		border-color: var(--ui-accent);
		background: var(--ui-accent-soft);
		color: var(--ui-accent-ink);
	}
	.pipeline-head :global(.pipeline-chip),
	.pipeline-head :global(.pipeline-mine),
	.pipeline-head :global(.pipeline-places) {
		min-height: 2.75rem;
		padding-inline: 0.65rem;
		font-size: 0.8rem;
	}
	.pipeline-actions :global(input) {
		padding-inline: 0.65rem;
		width: min(11rem, 100%);
		min-height: 2.75rem;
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
	.pipeline-summary > li,
	.skeleton-summary > div {
		display: flex;
		flex-direction: column;
		gap: 0.08rem;
		min-width: 0;
		min-height: 3.15rem;
		padding: 0.5rem 0.55rem;
		border: 1px solid transparent;
		border-radius: 1rem;
		background: linear-gradient(180deg, var(--module-top), var(--module-bottom)) var(--raised);
		box-shadow: var(--edge), var(--card-rest);
	}
	.pipeline-summary > li:first-child,
	.skeleton-summary > div:first-child {
		grid-column: 1 / -1;
	}
	.summary-label {
		font-size: 0.75rem;
		font-weight: 650;
		line-height: 1.2;
		overflow-wrap: anywhere;
	}
	.pipeline-summary strong {
		font-size: 1.4rem;
		font-weight: 300;
		font-variant-numeric: tabular-nums;
		line-height: 1.1;
	}
	.summary-hint {
		display: block;
		margin-top: 0.15rem;
		color: var(--muted-foreground);
		font-size: 0.75rem;
		font-weight: 400;
		line-height: 1.3;
	}
	.warn-summary .summary-label,
	.warn-summary strong,
	:global(.summary-link) {
		color: var(--warning-ink);
	}
	.mine-summary .summary-label { color: var(--warning-ink); }
	.mine-summary strong {
		width: fit-content;
		padding-inline: 0.35em;
		border-radius: 0.5rem;
		background: var(--signal);
		color: var(--signal-ink);
	}
	.summary-new-short,
	.mobile-jam { display: none; }
	:global(.summary-link) {
		display: flex;
		min-height: 1.75rem;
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
		margin-bottom: 0.9rem;
		padding-inline: 0.65rem;
		border: 1px solid transparent;
		border-radius: 1rem;
		background: linear-gradient(180deg, var(--module-top), var(--module-bottom)) var(--raised);
		box-shadow: var(--edge), var(--card-rest);
	}
	.orders-panel:not([open]) { width: fit-content; max-width: 100%; }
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
	.pipeline-diagram { min-width: 0; }
	.pipeline-aside {
		gap: 0.8rem;
		padding: 0.7rem;
		border: 1px solid transparent;
		border-radius: 1rem;
		background: linear-gradient(180deg, var(--module-top), var(--module-bottom)) var(--raised);
		box-shadow: var(--edge), var(--card-rest);
	}
	.pipeline-aside h2 { font-size: 1rem; font-weight: 700; }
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
	}
	.station {
		display: grid;
		gap: 0.4rem;
		min-width: 0;
	}
	:global(.stage-head),
	:global(.work-item) {
		display: grid;
		gap: 0.35rem;
		width: 100%;
		min-width: 0;
		padding: 0.65rem 0.75rem;
		border: 1px solid transparent;
		border-radius: 0.9rem;
		background: linear-gradient(180deg, var(--module-top), var(--module-bottom)) var(--raised);
		box-shadow: var(--edge), var(--card-rest);
		text-align: left;
		overflow-wrap: anywhere;
	}
	.station-ready,
	.station-test,
	.station-review {
		gap: 0.1rem;
		border: 1px solid transparent;
		border-radius: 1rem;
		background: linear-gradient(180deg, var(--module-top), var(--module-bottom)) var(--raised);
		box-shadow: var(--edge), var(--card-rest);
	}
	.station-ready > :global(.stage-head),
	.station-test > :global(.stage-head),
	.station-review > :global(.stage-head) { border-color: transparent; background: transparent; }
	/* A jam is yellow at every station, also where the head is otherwise plain. */
	.station-ready > :global(.stage-head.stage-jam),
	.station-test > :global(.stage-head.stage-jam),
	.station-review > :global(.stage-head.stage-jam) { border-color: var(--warning); background: var(--warning-soft); }
	.station-review:has(> :global(.stage-mine)) { border-color: var(--signal); }
	.station-preview { padding: 0 0.35rem 0.45rem; }
	.station-preview :global(.preview-entry) { padding-inline: 0.4rem; }
	.station-preview :global(.preview-entry),
	.pipeline-list :global(.preview-entry) { background: var(--well); }
	.station-waiting .stage-title { font-size: 0.82rem; }
	/* Plain heads sit inside a module: no second card around them, but the jam stack stays. */
	.station-ready > :global(.stage-head:not([data-stack])),
	.station-test > :global(.stage-head:not([data-stack])),
	.station-review > :global(.stage-head:not([data-stack])),
	.track-station > .station > :global(.stage-head:not([data-stack])) { box-shadow: none; }
	.station > :global(button.stage-head):hover { border-color: var(--ui-accent); }
	.review-diamond {
		display: grid;
		width: 1rem;
		height: 1rem;
		flex: none;
		place-items: center;
		border-radius: 0.2rem;
		background: var(--muted-foreground);
		color: var(--background);
		transform: rotate(45deg);
	}
	:global(.stage-mine) .review-diamond { background: var(--signal); }
	.review-diamond :global(svg) { transform: rotate(-45deg); }
	:global(button.stage-head),
	:global(.work-item),
	:global(.preview-entry) {
		min-height: 2.75rem;
		cursor: pointer;
	}
	:global(button.stage-head):hover,
	:global(.work-item):hover,
	:global(.preview-entry):hover {
		border-color: var(--ui-accent);
	}
	:global(.stage-head):focus-visible,
	:global(.work-item):focus-visible,
	:global(.preview-entry):focus-visible,
	:global(.summary-link):focus-visible {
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
	:global(.stage-jam),
	:global(.work-stuck) {
		border-color: var(--warning);
		background: var(--warning-soft);
	}
	:global(.stage-mine) {
		border-color: var(--signal);
		background: color-mix(in srgb, var(--signal) 22%, transparent);
	}
	.station-waiting :global(.stage-head) {
		border-style: dashed;
	}
	.track-station > .station {
		border: 1px solid transparent;
		border-radius: 1rem;
		background: linear-gradient(180deg, var(--module-top), var(--module-bottom)) var(--raised);
		box-shadow: var(--edge), var(--card-rest);
		gap: 0.1rem;
	}
	.track-station > .station > :global(.stage-head) { border-color: transparent; background: transparent; }
	.track-station > .station > :global(.stage-jam) { border-color: var(--warning); background: var(--warning-soft); }
	.track-station > .station > :global(.stage-mine):not(:global(.stage-jam)) { border-color: var(--signal); background: color-mix(in srgb, var(--signal) 22%, transparent); }
	.gate { display: inline-flex; width: 1.1rem; height: 0.75rem; justify-content: space-between; border-block-end: 2px solid currentColor; }
	.gate i { width: 0.45rem; border-inline: 2px solid currentColor; transform-origin: left; transition: transform 0.3s; }
	.gate i + i { transform-origin: right; }
	[data-gate='open'] { color: var(--success); }
	[data-gate='open'] .gate i { transform: scaleX(0.2); }
	.rework-mark { display: block; color: var(--warning-ink); font-size: 0.7rem; font-weight: 650; }
	.track-rework {
		display: grid;
		gap: 0.35rem;
		min-width: 0;
		padding: 0.55rem 0.65rem;
		border: 1px dashed var(--muted-foreground);
		border-radius: 1rem;
		background: var(--well);
		font-size: 0.8rem;
		overflow-wrap: anywhere;
	}
	.track-rework p { display: flex; flex-wrap: wrap; align-items: center; gap: 0.35rem; }
	.track-rework ul { display: grid; gap: 0.35rem; }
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
	:global(.preview-entry) {
		width: 100%;
		padding: 0.45rem 0.55rem;
		border: 1px solid transparent;
		border-radius: 0.6rem;
		background: var(--well);
		text-align: left;
		font-size: 0.8rem;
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
	.preview-new {
		display: flex;
		align-items: center;
		gap: 5px;
		color: var(--ui-accent-ink);
		font-size: 0.7rem;
		font-weight: 650;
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
	:global(.work-item) {
		position: relative;
		display: flex;
		align-items: center;
		gap: 0.55rem;
		padding: 0.55rem;
	}
	:global(.work-item) > .new-dot {
		position: absolute;
		inset-block-start: 0.3rem;
		inset-inline-end: 0.3rem;
	}
	.work-title { font-size: 0.82rem; line-height: 1.28; }
	.work-project { font-weight: 700; }
	.work-progress,
	.work-steps {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.2rem;
	}
	.work-progress { margin-top: 0.3rem; color: var(--muted-foreground); font-size: 0.7rem; }
	.work-steps > span { width: 0.6rem; height: 0.25rem; border-radius: 0.2rem; background: var(--border); }
	.work-steps > .completed { background: var(--ui-accent-ink); }
	.work-ring {
		position: relative;
		width: 2rem;
		height: 2rem;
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
		color: var(--foreground);
		font-size: 0.75rem;
		font-weight: 750;
		font-variant-numeric: tabular-nums;
	}
	.work-rotor[data-pipeline-motion='working'] {
		color: var(--ui-accent-ink);
		animation: work-spin 7s linear infinite;
	}
	:global(.work-stuck) .work-ring {
		color: var(--warning-ink);
	}
	.work-rotor:not([data-pipeline-motion='working']) :global(svg) { stroke-dasharray: 3 2; }
	[data-pause] .work-rotor {
		animation-play-state: paused;
	}
	:global(.work-compact) {
		padding: 0.45rem;
	}
	@keyframes work-spin {
		to { transform: rotate(360deg); }
	}
	:global(.stage-arrived) {
		outline: 2px solid var(--ui-accent-ink);
		outline-offset: 2px;
	}
	.pipeline-list h3 {
		display: flex;
		align-items: center;
		gap: 0.4rem;
		margin-bottom: 0.4rem;
		color: var(--muted-foreground);
		font-family: var(--font-mono);
		font-size: 0.75rem;
		font-weight: 500;
		letter-spacing: 0.08em;
		text-transform: uppercase;
	}
	.pipeline-list h3 :global(svg) {
		width: 1rem;
		height: 1rem;
		color: var(--ui-accent-ink);
	}
	.pipeline-list h3.mine-heading :global(svg) { color: var(--warning-ink); }
	.pipeline-list p {
		color: var(--muted-foreground);
		font-size: 0.8rem;
	}
	.skeleton-track > div {
		min-height: 3.75rem;
		border-radius: 0.75rem;
		background: var(--muted);
	}
	.bundle-card {
		position: fixed;
		z-index: 30;
		width: 1.75rem;
		height: 1.1rem;
		border: 1px solid var(--ui-accent);
		border-radius: 0.3rem;
		background: var(--card);
		pointer-events: none;
		animation: card-bundle 0.28s ease-in var(--delay) both;
	}
	@keyframes card-bundle {
		0% { opacity: 0; transform: translate(calc(-50% + var(--from)), -250%); }
		25% { opacity: 1; }
		100% { opacity: 0; transform: translate(-50%, -50%); }
	}
	:global([data-stack='1']) { box-shadow: 0 4px 0 -1px var(--warning); }
	:global([data-stack='2']) { box-shadow: 0 4px 0 -1px var(--warning), 0 8px 0 -3px var(--warning); }
	:global([data-stack='3']) { box-shadow: 0 4px 0 -1px var(--warning), 0 8px 0 -3px var(--warning), 0 12px 0 -5px var(--warning); }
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
		.pipeline-title,
		.project-filters { width: 100%; }
		.pipeline-head :global(.pipeline-places) { margin-inline-start: 0; }
		.pipeline-actions {
			display: grid;
			grid-template-columns: minmax(0, 1fr) auto;
			width: 100%;
		}
		.pipeline-actions :global(input) { width: 100%; min-width: 0; }
		.pipeline-summary > li:first-child {
			flex-flow: row wrap;
			align-items: baseline;
			column-gap: 0.4rem;
		}
		.pipeline-summary > li:first-child .summary-hint { flex-basis: 100%; }
		.pipeline-summary > li:not(:first-child) .summary-hint,
		:global(.summary-link) { display: none; }
		.summary-new {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
		}
		.summary-new-short { display: inline; }
		.mobile-jam,
		.mobile-jam span {
			display: flex;
			flex-wrap: wrap;
			align-items: center;
			gap: 0.4rem;
			color: var(--warning-ink);
			font-size: 0.78rem;
			font-weight: 650;
		}
		.mobile-jam { margin-block: 0.5rem; }
		.mobile-jam :global(button) {
			/* Several jammed stations wrap instead of widening the page. */
			min-width: 0;
			max-width: 100%;
			height: auto;
			white-space: normal;
			text-align: left;
			border-color: var(--warning);
			background: var(--warning-soft);
			color: var(--warning-ink);
		}
		.pipeline-track { row-gap: 1.6rem; }
		.station-work {
			grid-template-columns: repeat(2, minmax(0, 1fr));
			column-gap: 1.15rem;
			align-items: start;
		}
		.station-work > :global(.stage-head),
		.station-waiting { height: 100%; }
		.station-work > .work-list {
			grid-column: 1 / -1;
			grid-template-columns: repeat(var(--places), minmax(0, 1fr));
			margin-top: 0.9rem;
		}
		.station-work > .work-list:not(.work-grid) {
			grid-template-columns: repeat(var(--places), minmax(0, 7rem));
			justify-content: center;
		}
		:global(.work-item) {
			flex-direction: column;
			gap: 0.2rem;
			min-height: 7rem;
			padding: 0.4rem 0.25rem;
			text-align: center;
		}
		.work-title { font-size: 0.75rem; }
		.work-progress { justify-content: center; }
		.work-project { display: block; }
		.work-separator { display: none; }
		:global(.work-item) .work-status { font-size: 0.68rem; }
		:global(.work-item) .work-ring { margin-top: 0; }
		.track-test { width: 78%; justify-self: center; }
		/* On the phone the list of rework follows the last station, so it never sits on the way forward; the dashed line
		   gets a margin of its own. */
		.track-rework { order: 1; }
		.pipeline-track:has(.track-rework) { padding-inline-start: 1.25rem; }
	}
	@media (prefers-reduced-motion: reduce) {
		.work-rotor[data-pipeline-motion='working'] { animation: none; }
		.gate i { transition: none; }
		.traveler, .bundle-card { display: none; }
	}
	@container pipeline (min-width: 40rem) {
		.pipeline-head { gap: 10px 14px; margin-bottom: 12px; }
		.pipeline-title { gap: clamp(7px, calc(100cqw - 990px), 14px); }
		.pipeline-end { display: flex; align-items: center; gap: 14px; margin-inline-start: auto; }
		.pipeline-actions { gap: clamp(8px, calc(100cqw - 940px), 14px); margin-inline-start: auto; }
		.pipeline-head:has(.pipeline-actions) :global(.pipeline-places) { margin-inline-start: 0; }
		.project-filters { gap: 6px; }
		.pipeline-head :global(.pipeline-chip),
		.pipeline-head :global(.pipeline-mine),
		.pipeline-head :global(.pipeline-places),
		.pipeline-actions :global(input) { min-height: 2.25rem; }
		.pipeline-head :global(.pipeline-chip) { min-height: 32px; padding-inline: clamp(6px, calc(100cqw - 960px), 11px); }
		.pipeline-actions :global(input) { flex: none; width: clamp(134px, calc(100cqw - 850px), 170px); }
		.pipeline-summary,
		.skeleton-summary {
			grid-template-columns: repeat(5, minmax(0, 1fr));
			gap: 10px;
			margin-bottom: 14px;
		}
		.pipeline-summary > li,
		.skeleton-summary > div {
			gap: 1px;
			min-height: 54px;
			padding: 9px 12px;
		}
		.pipeline-summary > li:first-child,
		.skeleton-summary > div:first-child {
			grid-column: auto;
		}
		.pipeline-summary strong { font-size: 1.9rem; font-weight: 200; }
		.pipeline-key { min-height: 34px; margin-bottom: 0; padding-block: 4px; }
		.pipeline-layout { gap: 20px; }
		.orders-panel { margin: 12px 0 0; }
		.orders-panel summary { min-height: 32px; }
		:global(.stage-head) { min-height: 56px; padding: 9px 11px; }
		.stage-title { font-size: 0.8rem; }
		.stage-unavailable > span:first-child { gap: 0.25rem; white-space: nowrap; font-size: 0.8rem; }
		.station-waiting :global(.stage-head) { min-height: 36px; padding: 5px 9px; }
		.station-preview { gap: 6px; padding: 0 9px 10px; }
		.station-preview :global(.preview-entry),
		.pipeline-list :global(.preview-entry) { padding: 6px 9px; }
		.pipeline-aside { grid-template-columns: minmax(0, 1fr); gap: 0; padding: 14px; }
		.pipeline-list h3 { margin: 16px 0 6px; }
		.pipeline-list ul { gap: 7px; }
		.pipeline-track,
		.skeleton-track {
			grid-template-columns: minmax(0, 1.05fr) minmax(0, 1.7fr) minmax(0, 0.8fr) minmax(0, 1fr) minmax(0, 1.12fr);
			align-items: center;
		}
		.pipeline-track { column-gap: 26px; padding-top: 6px; }
		.track-later { grid-column: 5; grid-row: 1; align-self: start; row-gap: 30px; }
		.track-rework { order: 0; grid-column: 1 / 5; grid-row: 2; margin-top: 1.6rem; }
		.pipeline-track:has(.track-rework) { padding-inline-start: 0; }
		.track-rework ul { grid-template-columns: repeat(3, minmax(0, 1fr)); }
		.station-work { display: flex; flex-wrap: wrap; gap: 8px; align-items: flex-start; }
		.station-work > :global(.stage-head),
		.station-waiting { flex: 1 1 128px; width: auto; }
		.station-work > :global(.stage-head) { min-height: 36px; padding: 4px 2px; border-color: transparent; background: transparent; box-shadow: none; }
		.station-work > :global(.stage-head):hover { border-color: var(--ui-accent); }
		.work-list { flex: 0 0 100%; gap: 9px; margin-top: 4px; min-width: 0; }
		:global(.work-item) { gap: 9px; min-height: 58px; padding: 6px 10px; }
		.work-ring { width: 36px; height: 36px; }
		.work-grid {
			grid-template-columns: minmax(0, 1fr);
		}
		.work-grid:not(.work-large) {
			padding: 0;
			border: 0;
			background: transparent;
		}
	}
	@container pipeline (min-width: 66rem) {
		.pipeline-layout {
			grid-template-columns: minmax(0, 1fr) clamp(212px, calc(100cqw - 864px), 340px);
		}
	}
</style>

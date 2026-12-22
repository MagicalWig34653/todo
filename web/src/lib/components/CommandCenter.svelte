<script lang="ts">
	import WaitingDeploys from './deploy/WaitingDeploys.svelte';
	import { descendantsOf } from '#lib/waitingDeploys.js';
	import { MAX_LIST_LIMIT } from '#lib/assignment.js';
	import Timestamp from './Timestamp.svelte';
	import { onMount, untrack } from 'svelte';
	import { rememberView, seenView, viewStamp } from '#lib/viewCache.js';
	import { api, ApiError, type CommandCard, type CommandCenter, type UpdateItem, type CommandCenterParams, type LaneKey, type Question, type Review } from '#lib/api.js';
	import { auth } from '#lib/auth.svelte.js';
	import { directory } from '#lib/assignees.svelte.js';
	import { OverviewData } from '#lib/overviewData.svelte.js';
	import { overviewFilters } from '#lib/overviewFilters.svelte.js';
	import { EMPTY_FILTER, isActive, matches, needsMilestones, type OverviewFilter } from '#lib/overviewFilter.js';
	import {
		attentionCount,
		cardsOf,
		loadView,
		orderedLanes,
		saveView,
		sortUpdates,
		updateKind,
		type OverviewSection,
		type OverviewView
	} from '#lib/commandCenter.js';
	import { t, type MessageKey } from '#lib/i18n/index.js';
	import { attempt } from '#lib/notice.svelte.js';
	import { sameList, startLiveRefresh } from '#lib/liveRefresh.js';
	import { formatWhen } from '#lib/planning.js';
	import { workspace } from '#lib/workspace.svelte.js';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Select } from '#lib/components/ui/select/index.js';
	import { cardDetail } from '#lib/cardDetail.svelte.js';
	import EmptyState from './app/EmptyState.svelte';
	import PageHeader from './app/PageHeader.svelte';
	import AgentBriefPanel from './overview/AgentBriefPanel.svelte';
	import OverviewCard from './overview/OverviewCard.svelte';
	import OverviewFilterBar from './overview/OverviewFilterBar.svelte';
	import QuestionAnswer from './overview/QuestionAnswer.svelte';
	import SettleSlot from './SettleSlot.svelte';
	import { settle, settleKey } from '#lib/settle.svelte.js';
	import SyncChip from './overview/SyncChip.svelte';
	import SystemStatusBar from './overview/SystemStatusBar.svelte';
	import RepositoryLine from './overview/RepositoryLine.svelte';
	import SyncList from './overview/SyncList.svelte';
	import ReviewList from './overview/ReviewList.svelte';
	import Columns3 from '@lucide/svelte/icons/columns-3';
	import List from '@lucide/svelte/icons/list';
	import RefreshCw from '@lucide/svelte/icons/refresh-cw';
	import Gauge from '@lucide/svelte/icons/gauge';
	import SearchX from '@lucide/svelte/icons/search-x';

	/** Command center (ADR 0014): account-wide when `projectID` is absent, else one project with its sub-projects. */
	interface Props {
		projectID?: string;
	}
	let { projectID: projectIDProp }: Props = $props();
	// The prop is a getter (`project.id` of an object found in the workspace list) that re-evaluates whenever the project list
	// is replaced, even though the ID is unchanged. Everything below, the fetch effects included, reads this derived instead:
	// it compares by value, so a refreshed project object no longer re-runs the effects and fetches the board a second time.
	const projectID = $derived(projectIDProp);

	const PAGE = 50;
	/** A project's overview can be filtered in the browser, so it asks for as many cards as the server hands out (200). */
	const MAX_CARDS = 200;
	const first = () => (projectID ? MAX_CARDS : PAGE);

	let view = $state<OverviewView>(loadView());
	let section = $state<OverviewSection>('board');
	const cacheKey = (v: string, lane: string, kind: string, qf: boolean, srt: string, lim: number) => [projectID ?? 'account', v, lane, kind, qf, srt, lim].join('|');
	// Last answers, kept across visits (`viewCache`): leaving /overview and coming back paints them at once.
	const boardKey = () => `overview:${cacheKey(loadView(), '', '', false, 'attention', first())}`;
	const listKey = (part: 'questions' | 'reviews' | 'updates') => `overview:${projectID ?? 'account'}:${part}`;
	const seed = {
		cc: seenView<CommandCenter>(boardKey()),
		questions: seenView<Question[]>(listKey('questions')),
		reviews: seenView<Review[]>(listKey('reviews')),
		moreUpdates: seenView<UpdateItem[]>(listKey('updates'))
	};
	let cc = $state<CommandCenter | null>(seed.cc ?? null);
	let questions = $state<Question[]>(seed.questions ?? []);
	let reviews = $state<Review[]>(seed.reviews ?? []);
	let loaded = $state(!!seed.cc);
	/** The lists of the question and review tabs are only trusted once they were fetched (no "nothing here" flash while loading). */
	let questionsLoaded = $state(!!seed.questions);
	let reviewsLoaded = $state(!!seed.reviews);
	/** The updates tab shows a longer feed than the board's 10 entries; it is fetched on its own (no lanes, small answer). */
	let moreUpdates = $state<UpdateItem[] | null>(seed.moreUpdates ?? null);
	let refreshing = $state(false);
	let showBrief = $state(false);
	let showSync = $state(false);
	// List view filters.
	let laneFilter = $state<'' | LaneKey>('');
	let kindFilter = $state<'' | 'task' | 'feature'>('');
	let questionFilter = $state(false);
	let sort = $state<NonNullable<CommandCenterParams['sort']>>('attention');
	let limit = $state(untrack(first));
	let seq = 0;

	const scope = $derived(projectID ? 'project' : 'account');
	const project = $derived(projectID ? workspace.projects.find((p) => p.id === projectID) : undefined);
	/** Waiting deploys of this project and below; the account view shows all (card 6F74579B). */
	const deployProjects = $derived(projectID ? descendantsOf(workspace.projects, projectID) : undefined);
	/** Account scope lists only projects in the management view; classic projects are plain todo lists (per account). */
	const shown = (projectID: string | null | undefined) => scope === 'project' || workspace.modeOf(projectID) === 'management';
	const lanes = $derived(
		orderedLanes(cc?.lanes, (k) => t(`cc.lane.${k}` as MessageKey)).map((l) => {
			const cards = l.cards.filter((c) => shown(c.project.id));
			return { ...l, cards, count: Math.max(cards.length, l.count - (l.cards.length - cards.length)) };
		})
	);
	const items = $derived((cc?.items ?? []).filter((c) => shown(c.project.id)));
	const updates = $derived(sortUpdates((moreUpdates ?? cc?.updates ?? []).filter((u) => shown(u.projectID))));
	/**
	 * An answered question or decided review leaves the list at once (settle) but the server counts only change with the next
	 * reload: the counters subtract those entries meanwhile, so list and numbers agree (card 82DC34E0).
	 */
	const doneQuestions = $derived(questions.filter((q) => settle.gone([settleKey.question(q.id)])).length);
	const doneReviews = $derived(reviews.filter((r) => settle.gone([settleKey.review(r.taskID)])).length);
	const boardEmpty = $derived(lanes.every((l) => l.cards.length === 0) && updates.length === 0);
	const summary = $derived(
		cc?.summary && {
			...cc.summary,
			openQuestions: Math.max(0, cc.summary.openQuestions - doneQuestions),
			pendingReviews: Math.max(0, cc.summary.pendingReviews - doneReviews)
		}
	);
	const syncEntries = $derived((cc?.projects ?? []).filter((e) => shown(e.projectID)));
	/** Project scope: the entry of the project itself (the response may also list its sub-projects). */
	const ownSync = $derived(projectID ? syncEntries.find((e) => e.projectID === projectID) : undefined);

	// Filter of the project tab (docs/UEBERBLICK-FILTER.md): narrows the cards that are loaded, never loads anything itself.
	const data = new OverviewData();
	const filter = $derived<OverviewFilter>(projectID ? overviewFilters.of(projectID) : EMPTY_FILTER);
	const filterOn = $derived(scope === 'project' && isActive(filter));
	const filterCards = $derived(scope === 'project' ? cardsOf(cc) : []);
	/** What the active filter still waits for: then no card can be matched, so neither cards nor "no hit" are shown. */
	const waiting = $derived<'details' | 'milestones' | null>(
		!filterOn ? null : needsMilestones(filter) && data.milestonesState !== 'ready' ? 'milestones' : data.detailsFor(filter) !== 'ready' ? 'details' : null
	);
	const isHit = $derived.by(() => {
		if (!filterOn || waiting) return null;
		const facts = data.factsOf();
		const ctx = { me: auth.user?.id, milestoneTasks: data.milestoneTasks(filter.milestoneID), now: new Date() };
		return (c: CommandCard) => matches(filter, facts(c), ctx);
	});
	/** Kanban with a filter keeps only the lanes with hits; the counters count hits. */
	const shownLanes = $derived(
		!filterOn ? lanes : !isHit ? [] : lanes.map((l) => { const cards = l.cards.filter(isHit); return { ...l, cards, count: cards.length }; }).filter((l) => l.cards.length > 0)
	);
	const shownItems = $derived(!filterOn ? items : !isHit ? [] : items.filter(isHit));
	const hitCount = $derived(!filterOn || !isHit ? null : view === 'kanban' ? shownLanes.reduce((n, l) => n + l.count, 0) : shownItems.length);
	const incomplete = $derived(
		!filterOn ? null : view === 'kanban' ? (lanes.some((l) => l.truncated) ? t('of.incompleteLanes', { max: MAX_CARDS }) : null) : (cc?.total ?? 0) > items.length ? t('of.incompleteList', { total: cc?.total ?? 0, shown: items.length }) : null
	);
	function setFilter(f: OverviewFilter) {
		if (projectID) overviewFilters.set(projectID, f);
	}
	function retryData(what: 'details' | 'milestones' | 'meta' | 'people') {
		if (!projectID) return;
		if (what === 'people') return void directory.load(projectID, true);
		if (what === 'milestones') void data.loadMilestones(projectID);
		else if (what === 'meta') void data.loadMeta();
		else void Promise.all([data.loadMeta(), data.loadTasks(cardProjects())]);
	}
	const cardProjects = () => [...new Set([...(projectID ? [projectID] : []), ...filterCards.map((c) => c.project.id)])];

	function params(): CommandCenterParams {
		const base: CommandCenterParams = {
			scope: scope as 'account' | 'project',
			projectID,
			view,
			updatesLimit: 10,
			laneLimit: projectID ? MAX_CARDS : undefined
		};
		if (view === 'list') {
			return {
				...base,
				lane: laneFilter || undefined,
				kind: kindFilter || undefined,
				hasQuestion: questionFilter ? true : undefined,
				sort,
				limit
			};
		}
		return base;
	}

	let seqQuestions = 0;
	let seqReviews = 0;

	/** Board data and counters. The prefs refresh (derived modes) runs beside it, not before it. */
	async function fetchCC() {
		const my = ++seq;
		const askedAt = Date.now();
		const stamp = viewStamp();
		const key = `overview:${cacheKey(view, laneFilter, kindFilter, questionFilter, sort, limit)}`;
		const [center] = await Promise.all([api.commandCenter(params()), scope === 'account' ? workspace.refreshPrefs(5000) : undefined]);
		if (my !== seq) return;
		if (!sameList([cc], [center])) cc = center;
		loaded = true;
		rememberView(key, center, stamp);
		if (scope === 'account') workspace.setAttention(center.summary, askedAt);
	}
	let seqUpdates = 0;
	async function fetchUpdates() {
		const my = ++seqUpdates;
		const askedAt = Date.now();
		const stamp = viewStamp();
		const center = await api.commandCenter({ scope: scope as 'account' | 'project', projectID, view: 'list', limit: 1, updatesLimit: 50 });
		if (my !== seqUpdates) return;
		if (!sameList(moreUpdates ?? [], center.updates)) moreUpdates = center.updates;
		rememberView(listKey('updates'), center.updates, stamp);
		if (scope === 'account') workspace.setAttention(center.summary, askedAt);
	}
	async function fetchQuestions() {
		const my = ++seqQuestions;
		const stamp = viewStamp();
		const qs = await api.listQuestions({ projectID, includeSubprojects: true, state: 'open', limit: MAX_LIST_LIMIT });
		if (my !== seqQuestions) return;
		if (!sameList(questions, qs)) questions = qs;
		questionsLoaded = true;
		rememberView(listKey('questions'), qs, stamp);
	}
	async function fetchReviews() {
		const my = ++seqReviews;
		const stamp = viewStamp();
		const rs = await api.listReviews({ projectID, state: 'pending', limit: MAX_LIST_LIMIT });
		if (my !== seqReviews) return;
		if (!sameList(reviews, rs)) reviews = rs;
		reviewsLoaded = true;
		rememberView(listKey('reviews'), rs, stamp);
	}
	/** Everything the open tab shows, in parallel. */
	function fetchAll() {
		return Promise.all([fetchCC(), section === 'questions' ? fetchQuestions() : undefined, section === 'reviews' ? fetchReviews() : undefined, section === 'updates' ? fetchUpdates() : undefined]);
	}
	/** Hover/focus on a tab: the list is fetched before the click (errors surface only when the tab is really opened). */
	function prefetch(id: OverviewSection) {
		if (id === 'questions' && !questionsLoaded) void fetchQuestions().catch(() => undefined);
		if (id === 'reviews' && !reviewsLoaded) void fetchReviews().catch(() => undefined);
	}

	/** Visible reload (manual refresh): errors become a notice. */
	function reload() {
		if (projectID) {
			void data.loadMilestones(projectID);
			void data.loadTasks(cardProjects());
		}
		return attempt(() => fetchAll());
	}
	/** Background and post-action reload: never replaces a notice, only a lost session matters. */
	/**
	 * A reload asked for while one is running is not dropped (card 82DC34E0): it runs once more afterwards, and the caller
	 * waits for that run, so an action's own reload never ends with the state from before the action.
	 */
	let running: Promise<void> | null = null;
	let again = false;
	function refresh(): Promise<void> {
		if (running) {
			again = true;
			return running;
		}
		refreshing = true;
		running = (async () => {
			try {
				do {
					again = false;
					try {
						await Promise.all([projectID ? data.loadTasks(cardProjects()) : undefined, fetchAll()]);
					} catch (e) {
						if (e instanceof ApiError && e.isUnauthorized) auth.user = null;
					}
				} while (again);
			} finally {
				refreshing = false;
				running = null;
			}
		})();
		return running;
	}

	// Board data: only filters, view, project and the updates length matter; switching tabs does not refetch it.
	$effect(() => {
		void projectID;
		void view;
		void laneFilter;
		void kindFilter;
		void questionFilter;
		void sort;
		void limit;
		void attempt(fetchCC);
	});
	$effect(() => {
		void projectID;
		if (section === 'questions') void attempt(fetchQuestions);
	});
	$effect(() => {
		void projectID;
		if (section === 'reviews') void attempt(fetchReviews);
	});
	$effect(() => {
		void projectID;
		if (section === 'updates') void attempt(fetchUpdates);
	});

	// Data the filter needs (project scope): loaded when the overview opens and on reload, never when a filter changes.
	$effect(() => {
		const id = projectID;
		if (!id) return;
		untrack(() => {
			data.reset();
			void data.loadMeta();
			void data.loadMilestones(id);
			void data.loadTasks([id]);
			void directory.load(id);
		});
	});
	// Cards of sub-projects are described by their own project's cards.
	$effect(() => {
		const ids = filterCards.map((c) => c.project.id);
		if (projectID && ids.length) untrack(() => void data.loadTasks([...new Set(ids)]));
	});

	onMount(() => startLiveRefresh(refresh));

	function setView(v: OverviewView) {
		// The other layout has its own answer; show the one fetched last time right away.
		const known = seenView<CommandCenter>(`overview:${cacheKey(v, laneFilter, kindFilter, questionFilter, sort, first())}`) ?? null;
		cc = known;
		loaded = !!known;
		view = v;
		saveView(v);
		limit = first();
	}
	/** Every card opens the shared large detail window. */
	function openCard(card: CommandCard) {
		cardDetail.open({ type: 'task', id: card.task.id });
	}
	function openTask(id: string, _title: string) {
		cardDetail.open({ type: 'task', id });
	}

	const sections: { id: OverviewSection; key: MessageKey }[] = [
		{ id: 'board', key: 'cc.section.board' },
		{ id: 'questions', key: 'cc.section.questions' },
		{ id: 'reviews', key: 'cc.section.reviews' },
		{ id: 'updates', key: 'cc.section.updates' }
	];
	/**
	 * Tab badges use the same numbers as the summary line: the server counts every open question and pending review of the
	 * scope, so the lists below are not narrowed by the view mode either (card 8250F06C).
	 */
	const countOf = (id: OverviewSection) => (id === 'questions' ? summary?.openQuestions : id === 'reviews' ? summary?.pendingReviews : undefined);
	/** Arrow keys, Home and End move between the tabs (roving tabindex); the focused tab is activated at once. */
	function tabKey(e: KeyboardEvent) {
		const i = sections.findIndex((s) => s.id === section);
		const next = e.key === 'ArrowRight' ? (i + 1) % sections.length : e.key === 'ArrowLeft' ? (i - 1 + sections.length) % sections.length : e.key === 'Home' ? 0 : e.key === 'End' ? sections.length - 1 : -1;
		if (next < 0) return;
		e.preventDefault();
		section = sections[next].id;
		document.getElementById(`cc-tab-${sections[next].id}`)?.focus();
	}
	const who = (name: string | null | undefined) => name || t('cc.update.anonymous');
</script>

{#snippet skeleton(wide: boolean)}
	<div class={['flex gap-3', wide ? 'items-start' : 'max-w-3xl flex-col']} role="status" aria-live="polite" data-testid="cc-loading">
		<span class="sr-only">{t('cc.loading')}</span>
		{#each [0, 1, 2] as i (i)}
			<div class={['bg-muted/60 motion-safe:animate-pulse rounded-xl border', wide ? 'h-48 w-72 shrink-0' : 'h-24 w-full']} aria-hidden="true"></div>
		{/each}
	</div>
{/snippet}

{#snippet noHit()}
	<div data-testid="of-empty">
		<EmptyState title={t('of.empty')} icon={SearchX}>
			<p>{t('of.emptyHint')}</p>
			<Button variant="outline" size="sm" onclick={() => setFilter(EMPTY_FILTER)}>{t('of.reset')}</Button>
		</EmptyState>
	</div>
{/snippet}

{#snippet controls()}
	<div class="flex flex-wrap items-center gap-2">
		{#if section === 'board'}
			<div class="inline-flex max-w-full flex-wrap rounded-lg border p-0.5" role="group" aria-label={t('cc.view')}>
				<Button size="sm" variant={view === 'kanban' ? 'default' : 'ghost'} aria-pressed={view === 'kanban'} data-testid="cc-view-kanban" onclick={() => setView('kanban')}>
					<Columns3 aria-hidden="true" />{t('cc.view.kanban')}
				</Button>
				<Button size="sm" variant={view === 'list' ? 'default' : 'ghost'} aria-pressed={view === 'list'} data-testid="cc-view-list" onclick={() => setView('list')}>
					<List aria-hidden="true" />{t('cc.view.list')}
				</Button>
			</div>
		{/if}
		<Button variant="outline" size="sm" aria-label={t('cc.refresh')} data-testid="cc-refresh" onclick={() => reload()}>
			<RefreshCw aria-hidden="true" /><span class="hidden sm:inline">{t('cc.refresh')}</span>
		</Button>
	</div>
{/snippet}

{#snippet card(c: CommandCard, showLane: boolean)}
	<OverviewCard card={c} {showLane} onopen={openCard} onchanged={refresh} />
{/snippet}

<section class="flex flex-col gap-4" data-testid="command-center" data-scope={scope}>
	{#if scope === 'account'}
		<PageHeader title={t('cc.title')} description={t('cc.hint')} testid="view-heading">
			{#snippet actions()}{@render controls()}{/snippet}
		</PageHeader>
	{:else}
		<div class="flex flex-wrap items-center justify-between gap-2">
			<p class="text-muted-foreground text-sm">{t('cc.hint')}</p>
			{@render controls()}
		</div>
	{/if}

	<WaitingDeploys projects={deployProjects} />

	{#if scope === 'account'}<SystemStatusBar />{/if}

	<div class="flex flex-wrap items-center gap-x-4 gap-y-2">
	<div class="flex flex-wrap items-center gap-x-4 gap-y-2" role="tablist" tabindex="-1" aria-label={t('cc.sections')} onkeydown={tabKey}>
		{#each sections as s (s.id)}
			{@const count = countOf(s.id)}
			<button
				type="button"
				role="tab"
				id="cc-tab-{s.id}"
				aria-selected={section === s.id}
				aria-controls="cc-panel"
				tabindex={section === s.id ? 0 : -1}
				data-testid="cc-section-{s.id}"
				class={[
					'-mb-px inline-flex min-h-9 items-center gap-1.5 border-b-2 px-1 text-sm font-medium transition-colors',
					section === s.id ? 'border-ui-accent text-foreground' : 'text-muted-foreground hover:text-foreground border-transparent'
				]}
				onclick={() => (section = s.id)}
				onpointerenter={() => prefetch(s.id)}
				onfocus={() => prefetch(s.id)}
			>
				{t(s.key)}
				{#if count}<Badge variant={s.id === 'board' ? 'default' : 'accent'} data-testid="cc-count-{s.id}">{count}</Badge>{/if}
			</button>
		{/each}
	</div>
		{#if scope === 'project'}
			<button
				type="button"
				class={['-mb-px ml-auto inline-flex min-h-9 items-center gap-1.5 border-b-2 px-1 text-sm font-medium', showBrief ? 'border-ui-accent' : 'text-muted-foreground border-transparent']}
				aria-pressed={showBrief}
				data-testid="cc-brief-toggle"
				onclick={() => (showBrief = !showBrief)}
			>
				<Gauge class="size-4" aria-hidden="true" />{t('cc.section.brief')}
			</button>
		{/if}
	</div>

	{#if scope === 'account' && (section === 'board' || section === 'updates')}
		<p class="text-muted-foreground text-xs" data-testid="cc-mode-filter">{t('mode.overviewFilter')}</p>
	{/if}

	{#if summary}
		<p class="text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 text-xs" data-testid="cc-summary" data-attention={attentionCount(summary)}>
			<span>{t('cc.summary.agents', { count: summary.activeAgents })}</span>
			<span>{t('cc.summary.questions', { count: summary.openQuestions })}</span>
			<span>{t('cc.summary.reviews', { count: summary.pendingReviews })}</span>
			{#if summary.pendingConfirmations}<span class="text-warning" data-testid="cc-confirmations">{t('cc.summary.confirmations', { count: summary.pendingConfirmations })}</span>{/if}
			{#if summary.plansWaiting}<span class="text-warning" data-testid="cc-plans-waiting">{t('cc.summary.plansWaiting', { count: summary.plansWaiting })}</span>{/if}
			<span>{t('cc.summary.features', { count: summary.features })}</span>
			<span>{t('cc.summary.backlog', { count: summary.backlog })}</span>
			{#if scope === 'account' && summary.staleProjects}<span class="text-warning" data-testid="cc-stale-count">{t('sync.summary.stale', { count: summary.staleProjects })}</span>{/if}
			{#if cc}<span>{t('cc.updatedAt', { when: formatWhen(cc.generatedAt) })}</span>{/if}
		</p>
	{/if}

	{#if scope === 'project' && projectID && ownSync}
		<div class="flex flex-col gap-2" data-testid="cc-sync-head">
			<div class="flex flex-wrap items-center gap-2">
				<SyncChip sync={ownSync.sync} />
				<button
					type="button"
					class="text-ui-accent-ink min-h-9 text-xs underline underline-offset-2"
					aria-expanded={showSync}
					data-testid="cc-sync-toggle"
					onclick={() => (showSync = !showSync)}
				>
					{showSync ? t('sync.hideDetails') : t('sync.details')}
				</button>
			</div>
			<RepositoryLine {projectID} showDetails={showSync} onchanged={refresh} />
		</div>
	{:else if scope === 'account' && section === 'board' && syncEntries.length > 0}
		<SyncList entries={syncEntries} onchanged={refresh} />
	{/if}

	{#if scope === 'project' && showBrief && projectID}
		<AgentBriefPanel {projectID} onchanged={refresh} />
	{/if}

	<div id="cc-panel" role="tabpanel" aria-labelledby="cc-tab-{section}" class="flex flex-col gap-4">
	{#if !loaded && section !== 'questions' && section !== 'reviews'}
		{@render skeleton(true)}
	{:else if section === 'board'}
		{#if scope === 'project' && projectID}
			<OverviewFilterBar {projectID} {filter} {data} cards={filterCards} count={hitCount} {waiting} {incomplete} onchange={setFilter} onretry={retryData} />
		{/if}
		{#if view === 'kanban'}
			{#if filterOn}
				{#if !waiting && hitCount === 0}{@render noHit()}{/if}
			{:else if boardEmpty}
				<EmptyState title={t('cc.empty')} icon={Gauge}><p>{t('cc.emptyHint')}</p></EmptyState>
			{/if}
			<div class="-mx-4 flex snap-x snap-mandatory items-start gap-3 overflow-x-auto px-4 pb-3 menu:mx-0 menu:px-0" data-testid="cc-board">
				{#each shownLanes as lane (lane.key)}
					<section class="bg-muted/40 flex w-[85vw] max-w-80 shrink-0 snap-start flex-col gap-2 rounded-xl border p-2 sm:w-72" aria-label={lane.title} data-testid="cc-lane" data-lane={lane.key}>
						<h3 class="flex items-center justify-between px-1 pt-0.5 text-sm font-semibold">
							{t(`cc.lane.${lane.key}` as MessageKey)}
							<Badge data-testid="cc-lane-count">{lane.count}</Badge>
						</h3>
						{#each lane.cards as c (c.task.id)}
							{@render card(c, false)}
						{:else}
							<p class="text-muted-foreground px-1 pb-2 text-xs">{t('cc.lane.empty')}</p>
						{/each}
						{#if lane.truncated}<p class="text-muted-foreground px-1 text-xs">{t('cc.lane.truncated', { shown: lane.cards.length, count: lane.count })}</p>{/if}
					</section>
				{/each}
			</div>
		{:else}
			<div class="flex flex-wrap items-end gap-3" data-testid="cc-filters">
				<label class="flex flex-col gap-1 text-xs font-medium">
					{t('cc.filter.lane')}
					<Select bind:value={laneFilter} data-testid="cc-filter-lane">
						<option value="">{t('cc.filter.laneAll')}</option>
						{#each ['running', 'question', 'review', 'ready', 'blocked', 'done'] as k (k)}<option value={k}>{t(`cc.lane.${k}` as MessageKey)}</option>{/each}
					</Select>
				</label>
				<label class="flex flex-col gap-1 text-xs font-medium">
					{t('cc.filter.kind')}
					<Select bind:value={kindFilter}>
						<option value="">{t('cc.filter.kindAll')}</option>
						<option value="task">{t('cc.filter.kindTask')}</option>
						<option value="feature">{t('cc.filter.kindFeature')}</option>
					</Select>
				</label>
				<label class="flex flex-col gap-1 text-xs font-medium">
					{t('cc.sort')}
					<Select bind:value={sort}>
						{#each ['attention', 'updated', 'due', 'progress', 'title'] as k (k)}<option value={k}>{t(`cc.sort.${k}` as MessageKey)}</option>{/each}
					</Select>
				</label>
				<label class="flex min-h-9 items-center gap-2 text-sm"><input type="checkbox" bind:checked={questionFilter} />{t('cc.filter.question')}</label>
			</div>
			{#if filterOn}
				{#if !waiting && hitCount === 0}{@render noHit()}{/if}
			{:else if items.length === 0}
				<EmptyState title={t('cc.empty')} icon={Gauge}><p>{t('cc.emptyHint')}</p></EmptyState>
			{/if}
			{#if shownItems.length > 0}
				{#if !filterOn}<p class="text-muted-foreground text-xs" data-testid="cc-total">{t('cc.list.total', { count: cc?.total ?? items.length })}</p>{/if}
				<div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" data-testid="cc-list">
					{#each shownItems as c (c.task.id)}
						{@render card(c, true)}
					{/each}
				</div>
				{#if (cc?.total ?? 0) > items.length && limit < MAX_CARDS}
					<div><Button variant="outline" onclick={() => (limit += PAGE)}>{t('common.more')}</Button></div>
				{/if}
			{/if}
		{/if}
	{:else if section === 'questions' && !questionsLoaded}
		{@render skeleton(false)}
	{:else if section === 'reviews' && !reviewsLoaded}
		{@render skeleton(false)}
	{:else if section === 'questions'}
		{#if questions.length === 0}
			<EmptyState title={t('cc.question.empty')} icon={Gauge}><p>{t('cc.question.emptyHint')}</p></EmptyState>
		{/if}
		<ul class="flex max-w-3xl flex-col gap-3" data-testid="cc-questions">
			{#each questions as q (q.id)}
				<SettleSlot as="li" keys={[settleKey.question(q.id)]}>
					<QuestionAnswer
						createdAt={q.createdAt}
						answeredAt={q.answeredAt}
						id={q.id}
						prompt={q.prompt}
						options={q.options}
						blocking={q.blocking}
						askedBy={q.askedByLabel ?? q.askedByName}
						context={t('cc.question.in', { task: q.taskTitle ?? '', project: q.projectName ?? '' })}
						onopen={() => openTask(q.taskID, q.taskTitle ?? '')}
						projectID={q.projectID}
						assigneeID={q.assigneeID}
						assigneeName={q.assigneeName}
						runner={!!q.agentQuestionID}
						onanswered={refresh}
					/>
				</SettleSlot>
			{/each}
		</ul>
	{:else if section === 'reviews'}
		<ReviewList reviews={reviews} onopen={openTask} onrefresh={refresh} />
	{:else if section === 'updates'}
		{#if updates.length === 0}
			<EmptyState title={t('cc.updates.empty')} icon={Gauge}><p>{t('cc.updates.emptyHint')}</p></EmptyState>
		{/if}
		<ul class="flex max-w-3xl flex-col divide-y rounded-xl border" data-testid="cc-updates">
			{#each updates as u (u.id)}
				<li class="flex flex-col gap-0.5 p-3 text-sm" data-testid="cc-update" data-kind={u.kind}>
					<p class="text-muted-foreground text-xs">
						{t(`cc.update.${updateKind(u.kind)}` as MessageKey, { who: who(u.actorName) })} · <Timestamp value={u.createdAt} />
					</p>
					<button type="button" class="text-left font-medium hover:underline" onclick={() => openTask(u.taskID, u.taskTitle)}>{u.taskTitle}</button>
					<p class="text-muted-foreground text-xs">{u.projectName}</p>
					{#if u.text}<p class="break-words whitespace-pre-wrap">{u.text}</p>{/if}
				</li>
			{/each}
		</ul>
	{/if}
	</div>
</section>

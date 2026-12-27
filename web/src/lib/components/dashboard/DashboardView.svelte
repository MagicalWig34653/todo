<script lang="ts">
	import LoadFailed from '../app/LoadFailed.svelte';
	import { readDashboardCenter, readDashboardFeed, readDashboardNeeds } from '#lib/pageReads.js';
	import { onMount } from 'svelte';
	import { api, type CommandCenter, type DashboardProject, type FeedItem, type Preferences } from '#lib/api.js';
	import { auth } from '#lib/auth.svelte.js';
	import { cardDetail } from '#lib/cardDetail.svelte.js';
	import { DEFAULT_LAYOUT, RANGES, doneChart, doneTasksKey, mergeLayout, moveWidget, resizeWidget, toggleWidget, type Range, type WidgetID, type WidgetPlacement } from '#lib/dashboard.js';
	import { de, type MessageKey } from '#lib/i18n/de.js';
	import { t } from '#lib/i18n/index.js';
	import type { ForYouNeed } from '#lib/forYou.js';
	import { startLiveRefresh } from '#lib/liveRefresh.js';
	import { navigate } from '#lib/navigate.js';
	import { filledDots } from '#lib/dotMeter.js';
	import { pipelineCounts, pipelineItems, pipelineStages } from '#lib/pipelineOverview.js';
	import { countedSeats, seatCounts } from '#lib/seats.js';
	import { useSeatsData } from '#lib/seatsData.svelte.js';
	import { rememberView, seenView, viewStamp } from '#lib/viewCache.js';
	import { withoutHandled } from '#lib/handled.js';
	import { workspace } from '#lib/workspace.svelte.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import SlidersHorizontal from '@lucide/svelte/icons/sliders-horizontal';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import { Dial } from '#lib/components/ui/dial/index.js';
	import { DotDisplay } from '#lib/components/ui/dot-display/index.js';
	import { Legend } from '#lib/components/ui/legend/index.js';
	import { EmptyState } from '#lib/components/ui/empty-state/index.js';
	import { PageHeader } from '#lib/components/ui/page-header/index.js';
	import { StatList } from '#lib/components/ui/stat-list/index.js';
	import { Status } from '#lib/components/ui/status/index.js';
	import { Segmented } from '#lib/components/ui/segmented/index.js';
	import { Ticks } from '#lib/components/ui/ticks/index.js';
	import SystemStatusBar from '../overview/SystemStatusBar.svelte';
	import DashboardWidget from './DashboardWidget.svelte';
	import ForYouWidget from './ForYouWidget.svelte';

	/**
	 * Start page (card 6D4BB1C9): greeting plus widgets. Which widgets show, in which order and size is stored per account
	 * (`/v1/me/preferences`); the numbers are the same ones agents read with `get_command_center {dashboard: true}`.
	 */
	let { onproject }: { onproject: (id: string) => void } = $props();

	const seats = useSeatsData();
	let center = $state<CommandCenter | null>(seenView<CommandCenter>('dashboard') ?? null);
	let centerFailed = $state(false);
	let feed = $state<FeedItem[] | null>(seenView<FeedItem[]>('dashboard:feed') ?? null);
	let feedFailed = $state(false);
	let needs = $state<ForYouNeed[] | null>(seenView<ForYouNeed[]>('dashboard:needs') ?? null);
	let needsFailed = $state(false);
	let layout = $state<WidgetPlacement[]>(seenView<WidgetPlacement[]>('dashboard:layout') ?? DEFAULT_LAYOUT);
	let editing = $state(false);
	let range = $state<Range>('month');
	let saveFailed = $state(false);
	let saving = Promise.resolve();
	let pendingSaves = 0;

	let statusBar = $state<SystemStatusBar>();
	async function loadCenter() {
		const stamp = viewStamp();
		const take = workspace.attentionReader();
		try {
			const next = await readDashboardCenter(api);
			rememberView('dashboard', next, stamp);
			center = next;
			centerFailed = false;
			// The same counters as in the sidebar: one read serves both.
			take(next.summary);
		} catch {
			centerFailed = true;
			take(null);
		}
	}
	async function loadFeed() {
		const stamp = viewStamp();
		try {
			const next = await readDashboardFeed(api);
			rememberView('dashboard:feed', next, stamp);
			feed = next;
			feedFailed = false;
		} catch {
			feedFailed = true;
		}
	}
	async function loadNeeds() {
		const stamp = viewStamp();
		try {
			const next = await readDashboardNeeds(api);
			rememberView('dashboard:needs', next, stamp);
			needs = next;
			needsFailed = false;
		} catch {
			needsFailed = true;
		}
	}
	async function loadLayout() {
		try {
			const prefs = await api.getPreferences();
			// A change made while the request ran wins.
			if (pendingSaves) return;
			layout = mergeLayout(prefs.dashboard?.widgets);
			rememberView('dashboard:layout', layout, viewStamp());
		} catch {
			/* offline: the last known layout stays */
		}
	}
	const loadAll = () => Promise.all([loadCenter(), loadFeed(), loadNeeds(), loadLayout()]).then(() => undefined);

	onMount(() => {
		const stopFeed = workspace.feedAttention(loadCenter);
		void loadAll();
		const stopLive = startLiveRefresh(() => loadAll());
		return () => {
			stopFeed();
			stopLive();
		};
	});

	/** Saves in order; the appearance part of the document is read fresh so that it is never overwritten. */
	function change(next: WidgetPlacement[]) {
		layout = next;
		pendingSaves++;
		saving = saving.then(async () => {
			try {
				const current = await api.getPreferences();
				const body: Preferences = { version: 2, appearance: current.appearance, dashboard: { widgets: next.map(({ id, visible, size }) => ({ id, visible, size })) } };
				await api.putPreferences(body);
				rememberView('dashboard:layout', next, viewStamp());
				saveFailed = false;
			} catch {
				saveFailed = true;
			} finally {
				pendingSaves--;
			}
		});
	}

	const openNeeds = $derived(withoutHandled(needs ?? []));
	const numbers = $derived(center?.summary.dashboard ?? null);
	const shown = $derived(editing ? layout : layout.filter((w) => w.visible));

	const now = new Date();
	const firstName = (auth.user?.displayName ?? '').split(' ')[0];
	const greeting = t(now.getHours() < 11 ? 'dash.morning' : now.getHours() < 18 ? 'dash.day' : 'dash.evening', { name: firstName });
	const today = now.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });
	const openText = $derived(
		!numbers ? '' : numbers.open + numbers.done === 0 ? t('dash.noTasks') : numbers.open === 1 ? t('dash.openCountOne') : t('dash.openCount', { count: numbers.open })
	);

	const items = $derived(pipelineItems(seats.data?.snapshot ?? null, auth.user?.id ?? null));
	const stations = $derived(pipelineStages.map((stage) => ({ stage, count: items.filter((i) => i.stage === stage).length })));
	const mine = $derived(pipelineCounts(items).mine);
	const seatUse = $derived(seats.data?.snapshot ? seatCounts(countedSeats(seats.data.snapshot.seats), seats.data.snapshot.header) : null);

	const history = $derived(doneChart(numbers?.donePerDay ?? [], numbers?.latePerDay ?? [], numbers?.plannedPerDay ?? [], range, now));
	const chartShown = $derived(!!numbers && numbers.open + numbers.done > 0 && layout.some((w) => w.id === 'openTasks' && w.visible));
	const legend = [
		{ mark: 'done' as const, label: t('dash.legend.done') },
		{ mark: 'planned' as const, label: t('dash.legend.planned') },
		{ mark: 'late' as const, label: t('dash.legend.late') }
	];
	const waitingProjects = $derived(new Set((workspace.attention?.concerningByProject ?? center?.summary.concerningByProject ?? []).filter((e) => e.questions + e.reviews > 0).map((e) => e.projectID)));
	/** The next tick after the finished ones carries the state, as in the approved design. */
	const projectMarks = (p: DashboardProject): Record<number, 'signal' | 'alert'> => {
		const mark = waitingProjects.has(p.projectID) ? 'signal' : !p.onSchedule ? 'alert' : null;
		return mark ? { [Math.min(19, filledDots(percent(p.done, p.total), 20))]: mark } : {};
	};
	const rangeOptions = RANGES.map((value) => ({ value, label: t(`dash.range.${value}`) }));

	const onSchedule = $derived(numbers?.projects.filter((p) => p.onSchedule).length ?? 0);

	const weekday = (iso: string) => new Date(iso).toLocaleDateString('de-DE', { weekday: 'short' });
	const dayOfMonth = (iso: string) => new Date(iso).getDate();
	const shortDate = (iso: string) => new Date(iso).toLocaleDateString('de-DE', { day: 'numeric', month: 'long' });
	const clock = (iso: string) => new Date(iso).toLocaleString('de-DE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
	const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
	const percent = (done: number, total: number) => (total ? Math.round((done / total) * 100) : 0);

	function feedText(a: FeedItem): string {
		const key = a.source === 'project' ? `activity.project.${a.kind}` : `activity.kind.${a.kind}`;
		return key in de ? t(key as MessageKey) : t('activity.unknownKind', { kind: a.kind });
	}
	function actor(a: FeedItem): string {
		if (a.actorType === 'Person') return a.actorID === auth.user?.id ? t('activity.you') : (a.actorName ?? t('activity.actor.Person'));
		return t(`activity.actor.${a.actorType}` as MessageKey);
	}
	const openTask = (id: string) => cardDetail.open({ type: 'task', id });
</script>

{#snippet skeleton()}
	<div class="flex flex-col gap-2" role="status" aria-label={t('dash.loading')} data-testid="widget-loading">
		<div class="bg-muted busy-pending h-9 w-20 rounded-lg"></div>
		<div class="bg-muted busy-pending h-3 w-full rounded" style:--i={1}></div>
		<div class="bg-muted busy-pending h-3 w-2/3 rounded" style:--i={2}></div>
	</div>
{/snippet}

{#snippet failed(retry: () => Promise<unknown>)}
	<LoadFailed text={t('dash.failed')} onretry={retry} retryTestid="widget-retry" />
{/snippet}

{#snippet empty(text: string, plain?: boolean)}<div data-testid="widget-empty"><EmptyState title={text} {plain} /></div>{/snippet}

{#snippet taskRow(taskID: string, title: string, detail: string)}
	<Button variant="ghost" class="-mx-2 h-auto min-h-11 w-[calc(100%+1rem)] flex-col items-start gap-0 px-2 py-1 text-left whitespace-normal" onclick={() => openTask(taskID)}>
		<span class="text-[length:min(0.875rem,5.5vw)] leading-snug font-medium [overflow-wrap:anywhere]">{title}</span>
		<span class="text-muted-foreground text-xs font-normal [overflow-wrap:anywhere]">{detail}</span>
	</Button>
{/snippet}

{#snippet pendingValue(i: number)}<span class="bg-muted busy-pending h-3 w-10 rounded" style:--i={i} data-placeholder></span>{/snippet}

{#snippet statRow(label: string, value: number, late?: boolean)}
	<div class="flex justify-between gap-3 border-b border-dotted py-2 last:border-0">
		<dt class="text-muted-foreground">{label}</dt>
		<dd class={['font-mono font-medium tabular-nums', late && value > 0 && 'text-destructive']}>{value}</dd>
	</div>
{/snippet}

{#snippet body(id: WidgetID)}
	{#if id === 'utilization'}
		{@const seatsFailed = seats.failed && !seats.data && !seats.loading}
		{#if (!numbers && centerFailed) || seatsFailed}{@render failed(() => Promise.all([loadCenter(), seats.load(), statusBar?.reload()]))}{/if}
		<!-- Both rows stand from the start, only their values arrive: nothing below them moves (card 673E095E). -->
		{@const agentsPending = !numbers && !centerFailed}
		{@const seatsPending = !seatUse && seats.loading}
		{@const pending = agentsPending || seatsPending}
		<div role={pending ? 'status' : undefined} aria-label={pending ? t('dash.loading') : undefined} data-testid={pending ? 'widget-loading' : undefined}>
			<dl class="text-sm">
				{#if numbers}{@render statRow(t('dash.util.agents'), center?.summary.activeAgents ?? 0)}
				{:else if agentsPending}<div class="flex justify-between gap-3 border-b border-dotted py-2"><dt class="text-muted-foreground">{t('dash.util.agents')}</dt><dd class="flex h-5 items-center">{@render pendingValue(0)}</dd></div>{/if}
				{#if !seatsFailed}<div class="flex justify-between gap-3 py-2">
					<dt class="text-muted-foreground">{t('dash.util.seats')}</dt>
					{#if seatUse}<dd class="font-mono font-medium">{t('dash.util.seatsValue', { running: seatUse.running, total: seatUse.running + seatUse.free + seatUse.blocked })}</dd>
					{:else if seatsPending}<dd class="flex h-5 items-center">{@render pendingValue(1)}</dd>
					{:else}<dd class="text-muted-foreground">{t('dash.util.seatsNone')}</dd>{/if}
				</div>{/if}
			</dl>
		</div>
		<SystemStatusBar bind:this={statusBar} />
	{:else if id === 'forYou'}
		{#if needs === null && !needsFailed}{@render skeleton()}
		{:else if needs === null}{@render failed(loadNeeds)}
		{:else}<ForYouWidget items={openNeeds} onchanged={loadAll} onall={() => navigate({ view: 'forYou' })} />{/if}
	{:else if id === 'flow'}
		{#if seats.loading && !seats.data}{@render skeleton()}
		{:else if seats.failed && !seats.data}{@render failed(seats.load)}
		{:else if items.length === 0}{@render empty(t('dash.flow.empty'), true)}
		{:else}
			<ol class="grid gap-2 sm:grid-cols-4 xl:grid-cols-8">
				{#each stations as s (s.stage)}
					<li class="surface-well flex min-w-0 items-center justify-between gap-2 rounded-xl px-3 py-2 sm:min-h-24 sm:flex-col sm:items-start" data-testid="flow-{s.stage}">
						<span class={['text-xs [overflow-wrap:anywhere]', s.count > 0 ? 'font-semibold' : 'text-muted-foreground']}>{t(`pipelineOverview.${s.stage}` as MessageKey)}</span>
						<span class="text-3xl font-extralight tabular-nums">{s.count}</span>
					</li>
				{/each}
			</ol>
			{#if mine > 0}<p><Badge variant="warning">{t('dash.flow.mine', { count: mine })}</Badge></p>{/if}
		{/if}
	{:else if id === 'activity'}
		{#if feed === null && !feedFailed}{@render skeleton()}
		{:else if feed === null}{@render failed(loadFeed)}
		{:else if feed.length === 0}{@render empty(t('dash.activity.empty'))}
		{:else}
			<ul class="divide-y divide-dotted">
				{#each feed as a (a.id)}
					{@const detail = `${actor(a)} · ${feedText(a)}${a.createdAt ? ` · ${clock(a.createdAt)}` : ''}`}
					<li class="py-1">
						{#if a.taskID}{@render taskRow(a.taskID, a.taskTitle ?? '', detail)}
						{:else}<p class="text-sm font-medium [overflow-wrap:anywhere]">{a.projectName}</p><p class="text-muted-foreground text-xs [overflow-wrap:anywhere]">{detail}</p>{/if}
					</li>
				{/each}
			</ul>
		{/if}
	{:else if !numbers && !centerFailed}{@render skeleton()}
	{:else if !numbers}{@render failed(loadCenter)}
	{:else if id === 'openTasks'}
		{#if numbers.open + numbers.done === 0}{@render empty(t('dash.done.empty'))}
		{:else}
			{@const label = t(`dash.done.${range}`)}
			<DotDisplay
				class="-mx-1"
				name="overview"
				period={range}
				series={history.series}
				planned={history.planned}
				late={history.late}
				labels={history.labels}
				highlight={0}
				value={history.total}
				{label}
				summary={t('dash.chart.summary', { total: history.total, label, late: sum(history.late), planned: sum(history.planned) })}
			>
				{#if history.change !== null && range !== 'year'}
					<p class="text-screen-ink-2 mt-2 flex flex-wrap items-center gap-2 text-xs"><Badge variant="warning">{history.change < 0 ? '↓' : '↑'} {Math.abs(history.change)} %</Badge>{t(`dash.change.${range}`)}</p>
				{/if}
				<div class="mt-2 min-w-[min(11rem,100%)]" data-testid="dash-split">
					<StatList items={[
						{ label: t('dash.row.open'), value: numbers.open },
						{ label: t('dash.row.inProgress'), value: numbers.inProgress },
						{ label: t('dash.row.overdue'), value: numbers.overdue, alert: numbers.overdue > 0 }
					]} />
				</div>
			</DotDisplay>
		{/if}
	{:else if id === 'projects'}
		{#if numbers.projects.length === 0}{@render empty(t('dash.projects.empty'))}
		{:else}
			<p class="flex flex-wrap items-baseline gap-2" title={t('dash.projects.hint')}><span class="text-4xl font-extralight tabular-nums" data-testid="dash-on-schedule">{onSchedule}</span><span class="text-muted-foreground text-sm">{t('dash.projects.summary', { total: numbers.projects.length })}</span></p>
			<ul class="@container divide-y divide-dotted">
				{#each numbers.projects as p (p.projectID)}
					<li class="py-1">
						<Button variant="ghost" class="-mx-2 h-auto min-h-12 w-[calc(100%+1rem)] flex-wrap justify-between gap-x-4 gap-y-1.5 px-2 py-1.5 text-left whitespace-normal" onclick={() => onproject(p.projectID)}>
							<span class="order-1 flex min-w-0 flex-1 basis-32 flex-col">
								<span class="text-sm font-semibold [overflow-wrap:anywhere]">{p.name}</span>
								<span class="text-muted-foreground text-xs font-normal">{p.total ? t('dash.projects.doneOf', { done: p.done, total: p.total }) : t('dash.projects.noTasks')}</span>
							</span>
							<Ticks class="order-3 basis-full @sm:order-2 @sm:basis-auto" count={20} percent={percent(p.done, p.total)} marks={projectMarks(p)} aria-hidden="true" />
							<span class="order-2 flex min-w-0 flex-wrap gap-1 @sm:order-3 @sm:min-w-28">
								{#if waitingProjects.has(p.projectID)}<Status state="waiting">{t('dash.projects.waiting')}</Status>{/if}
								{#if !p.onSchedule}<Status state="late">{!p.daysLate ? t('dash.projects.late') : p.daysLate === 1 ? t('dash.projects.dayLate') : t('dash.projects.daysLate', { count: p.daysLate })}</Status>{/if}
								{#if p.stale}<Status state="progress">{t('dash.projects.stale')}</Status>{/if}
								{#if p.onSchedule && !p.stale && !waitingProjects.has(p.projectID)}<Status state="done">{t('dash.projects.onTrack')}</Status>{/if}
							</span>
						</Button>
					</li>
				{/each}
			</ul>
			<p class="text-muted-foreground text-xs">{t('dash.projects.hint')}</p>
		{/if}
	{:else if id === 'dueThisWeek'}
		{#if numbers.dueThisWeek.total === 0}{@render empty(t('dash.due.empty'))}
		{:else}
			<ul class="divide-y divide-dotted">
				{#each numbers.dueThisWeek.tasks as task (task.taskID)}
					<li class="flex items-center gap-3 py-1">
						<span class={['surface-well flex size-11 shrink-0 flex-col items-center justify-center rounded-xl leading-none', task.overdue && 'text-destructive']} aria-hidden="true">
							<span class="text-sm font-semibold">{dayOfMonth(task.dueAt!)}</span><span class="text-xs">{weekday(task.dueAt!)}</span>
						</span>
						<div class="min-w-0 flex-1">{@render taskRow(task.taskID, task.title, task.overdue ? `${task.projectName} · ${t('dash.due.overdue')}` : task.projectName)}</div>
					</li>
				{/each}
			</ul>
			{#if numbers.dueThisWeek.total > numbers.dueThisWeek.tasks.length}<p class="text-muted-foreground text-xs">{t('dash.due.more', { count: numbers.dueThisWeek.total - numbers.dueThisWeek.tasks.length })}</p>{/if}
		{/if}
	{:else if id === 'nextDone'}
		{@const next = numbers.nextMilestone}
		{#if !next}{@render empty(t('dash.next.empty'))}
		{:else}
			<Dial class="mx-auto" ink percent={percent(next.done, next.total)} label={t('dash.next.ring')} />
			<div class="flex flex-col items-center gap-1 text-center">
				<Button variant="ghost" class="h-auto min-h-11 px-3 text-base whitespace-normal [overflow-wrap:anywhere]" onclick={() => onproject(next.projectID)}>{next.projectName}</Button>
				<p class="text-muted-foreground text-xs">
					{t(doneTasksKey(next.total), { done: next.done, total: next.total })}<br />
					{t('dash.next.milestone', { title: next.title, date: shortDate(next.dueAt) })} · {next.daysLeft === 0 ? t('dash.next.today') : next.daysLeft === 1 ? t('dash.next.dayOne') : t('dash.next.days', { count: next.daysLeft })}
				</p>
			</div>
		{/if}
	{/if}
{/snippet}

<div class="flex flex-col gap-4" data-testid="dashboard">
	<PageHeader title={greeting} overline={today} testid="view-heading">
		{#snippet below()}
			<p class="text-muted-foreground mt-1 text-sm" data-testid="dash-summary">
				{openText}{#if numbers?.overdue}{' · '}<span class="text-destructive font-semibold">{t('dash.overdueCount', { count: numbers.overdue })}</span>{/if}
			</p>
		{/snippet}
		{#snippet actions()}
			{#if chartShown}<Segmented label={t('dash.range.label')} options={rangeOptions} bind:value={range} />{/if}
			{#if editing}<Button variant="ghost" size="sm" onclick={() => change(DEFAULT_LAYOUT)} data-testid="dash-reset">{t('dash.reset')}</Button>{/if}
			<Button variant={editing ? 'default' : 'outline'} size="sm" aria-pressed={editing} onclick={() => (editing = !editing)} data-testid="dash-customize">
				<SlidersHorizontal aria-hidden="true" />{t(editing ? 'dash.done' : 'dash.customize')}
			</Button>
		{/snippet}
	</PageHeader>

	{#if editing}<p class="surface-well rounded-xl px-4 py-2 text-sm">{t('dash.customizeHint')}</p>{/if}
	{#if saveFailed}<p class="text-destructive text-sm" role="alert">{t('dash.saveFailed')}</p>{/if}

	{#if shown.length === 0}
		<div data-testid="dash-all-hidden"><EmptyState title={t('dash.allHidden')} /></div>
	{:else}
		<div class="flex flex-col gap-4 lg:flex-row lg:flex-wrap" data-testid="dash-grid">
			{#each shown as widget, index (widget.id)}
				<DashboardWidget
					{widget}
					{editing}
					first={index === 0}
					last={index === shown.length - 1}
					onmove={(step) => change(moveWidget(layout, widget.id, step))}
					onsize={(size) => change(resizeWidget(layout, widget.id, size))}
					ontoggle={() => change(toggleWidget(layout, widget.id))}
				>
					{#snippet aside()}
						{#if widget.id === 'openTasks' && chartShown}<Legend items={legend} />
						{:else if widget.id === 'forYou' && openNeeds.length}<Badge variant="warning">{openNeeds.length}</Badge>{/if}
					{/snippet}
					{@render body(widget.id)}
				</DashboardWidget>
			{/each}
		</div>
	{/if}
</div>

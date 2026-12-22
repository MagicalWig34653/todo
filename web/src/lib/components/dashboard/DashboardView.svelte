<script lang="ts">
	import { onMount } from 'svelte';
	import { api, type CommandCenter, type FeedItem, type Preferences } from '#lib/api.js';
	import { auth } from '#lib/auth.svelte.js';
	import { cardDetail } from '#lib/cardDetail.svelte.js';
	import { DEFAULT_LAYOUT, mergeLayout, moveWidget, resizeWidget, toggleWidget, type WidgetID, type WidgetPlacement } from '#lib/dashboard.js';
	import { de, type MessageKey } from '#lib/i18n/de.js';
	import { t } from '#lib/i18n/index.js';
	import { startLiveRefresh } from '#lib/liveRefresh.js';
	import { pipelineCounts, pipelineItems, pipelineStages } from '#lib/pipelineOverview.js';
	import { seatCounts } from '#lib/seats.js';
	import { useSeatsData } from '#lib/seatsData.svelte.js';
	import { rememberView, seenView, viewStamp } from '#lib/viewCache.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import SlidersHorizontal from '@lucide/svelte/icons/sliders-horizontal';
	import SystemStatusBar from '../overview/SystemStatusBar.svelte';
	import DashboardWidget from './DashboardWidget.svelte';

	/**
	 * Start page (card 6D4BB1C9): greeting plus widgets. Which widgets show, in which order and size is stored per account
	 * (`/v1/me/preferences`); the numbers are the same ones agents read with `get_command_center {dashboard: true}`.
	 */
	let { onproject }: { onproject: (id: string) => void } = $props();

	const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
	const seats = useSeatsData();
	let center = $state<CommandCenter | null>(seenView<CommandCenter>('dashboard') ?? null);
	let centerFailed = $state(false);
	let feed = $state<FeedItem[] | null>(seenView<FeedItem[]>('dashboard:feed') ?? null);
	let feedFailed = $state(false);
	let layout = $state<WidgetPlacement[]>(seenView<WidgetPlacement[]>('dashboard:layout') ?? DEFAULT_LAYOUT);
	let editing = $state(false);
	let saveFailed = $state(false);
	let saving = Promise.resolve();
	let pendingSaves = 0;

	async function loadCenter() {
		const stamp = viewStamp();
		try {
			const next = await api.commandCenter({ scope: 'account', dashboard: true, timeZone, updatesLimit: 0, laneLimit: 1 });
			rememberView('dashboard', next, stamp);
			center = next;
			centerFailed = false;
		} catch {
			centerFailed = true;
		}
	}
	async function loadFeed() {
		const stamp = viewStamp();
		try {
			const next = (await api.feed({ before: null, limit: 4 })).items;
			rememberView('dashboard:feed', next, stamp);
			feed = next;
			feedFailed = false;
		} catch {
			feedFailed = true;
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
	const loadAll = () => Promise.all([loadCenter(), loadFeed(), loadLayout()]).then(() => undefined);

	onMount(() => {
		void loadAll();
		return startLiveRefresh(() => loadAll());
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

	const numbers = $derived(center?.summary.dashboard ?? null);
	const shown = $derived(editing ? layout : layout.filter((w) => w.visible));

	const now = new Date();
	const greeting = t(now.getHours() < 11 ? 'dash.morning' : now.getHours() < 18 ? 'dash.day' : 'dash.evening', { name: auth.user?.displayName ?? '' });
	const today = now.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });
	const openText = $derived(
		!numbers ? '' : numbers.open + numbers.done === 0 ? t('dash.noTasks') : numbers.open === 1 ? t('dash.openCountOne') : t('dash.openCount', { count: numbers.open })
	);

	const items = $derived(pipelineItems(seats.data?.snapshot ?? null, auth.user?.id ?? null));
	const stations = $derived(pipelineStages.map((stage) => ({ stage, count: items.filter((i) => i.stage === stage).length })));
	const mine = $derived(pipelineCounts(items).mine);
	const seatUse = $derived(seats.data?.snapshot ? seatCounts(seats.data.snapshot.seats, seats.data.snapshot.header) : null);

	const onSchedule = $derived(numbers?.projects.filter((p) => p.onSchedule).length ?? 0);

	const weekday = (iso: string) => new Date(iso).toLocaleDateString('de-DE', { weekday: 'short' });
	const dayOfMonth = (iso: string) => new Date(iso).getDate();
	const shortDate = (iso: string) => new Date(iso).toLocaleDateString('de-DE', { day: 'numeric', month: 'long' });
	const clock = (iso: string) => new Date(iso).toLocaleString('de-DE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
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

{#snippet bar(done: number, total: number)}
	<div class="bg-muted h-2 overflow-hidden rounded-full" aria-hidden="true"><div class="bg-primary h-full rounded-full" style="width: {percent(done, total)}%"></div></div>
{/snippet}

{#snippet skeleton()}
	<div class="flex flex-col gap-2" role="status" aria-label={t('dash.loading')} data-testid="widget-loading">
		<div class="bg-muted h-9 w-20 animate-pulse rounded-lg"></div>
		<div class="bg-muted h-3 w-full animate-pulse rounded"></div>
		<div class="bg-muted h-3 w-2/3 animate-pulse rounded"></div>
	</div>
{/snippet}

{#snippet failed(retry: () => Promise<unknown>)}
	<div class="flex flex-col items-start gap-2" role="alert">
		<p class="text-muted-foreground text-sm">{t('dash.failed')}</p>
		<Button variant="outline" size="sm" onclick={() => retry()} data-testid="widget-retry">{t('dash.retry')}</Button>
	</div>
{/snippet}

{#snippet empty(text: string)}<p class="text-muted-foreground text-sm" data-testid="widget-empty">{text}</p>{/snippet}

{#snippet taskRow(taskID: string, title: string, detail: string)}
	<button type="button" class="hover:bg-muted -mx-2 flex min-h-11 w-[calc(100%+1rem)] flex-col justify-center rounded-lg px-2 text-left" onclick={() => openTask(taskID)}>
		<span class="text-sm font-medium [overflow-wrap:anywhere]">{title}</span>
		<span class="text-muted-foreground text-xs [overflow-wrap:anywhere]">{detail}</span>
	</button>
{/snippet}

{#snippet body(id: WidgetID)}
	{#if id === 'utilization'}
		<dl class="divide-y text-sm">
			{#if numbers}<div class="flex justify-between gap-3 py-2"><dt class="text-muted-foreground">{t('dash.util.agents')}</dt><dd class="font-medium">{center?.summary.activeAgents}</dd></div>{/if}
			{#if seatUse}<div class="flex justify-between gap-3 py-2"><dt class="text-muted-foreground">{t('dash.util.seats')}</dt><dd class="font-medium">{t('dash.util.seatsValue', { running: seatUse.running, total: seatUse.running + seatUse.free + seatUse.blocked + (seatUse.assigned ?? 0) })}</dd></div>{/if}
		</dl>
		<SystemStatusBar />
	{:else if id === 'flow'}
		{#if seats.loading && !seats.data}{@render skeleton()}
		{:else if seats.failed && !seats.data}{@render failed(seats.load)}
		{:else if items.length === 0}{@render empty(t('dash.flow.empty'))}
		{:else}
			<ol class="grid gap-2 sm:grid-cols-4 xl:grid-cols-8">
				{#each stations as s (s.stage)}
					<li class={['bg-muted/50 flex min-w-0 items-center justify-between gap-2 rounded-xl border px-3 py-2 sm:min-h-24 sm:flex-col sm:items-start', s.count > 0 && 'border-primary/50']} data-testid="flow-{s.stage}">
						<span class="text-xs font-medium [overflow-wrap:anywhere]">{t(`pipelineOverview.${s.stage}` as MessageKey)}</span>
						<span class="widget-number text-2xl">{s.count}</span>
					</li>
				{/each}
			</ol>
			{#if mine > 0}<p class="text-warning text-sm">{t('dash.flow.mine', { count: mine })}</p>{/if}
		{/if}
	{:else if id === 'activity'}
		{#if feed === null && !feedFailed}{@render skeleton()}
		{:else if feed === null}{@render failed(loadFeed)}
		{:else if feed.length === 0}{@render empty(t('dash.activity.empty'))}
		{:else}
			<ul class="divide-y">
				{#each feed as a (a.id)}
					<li class="py-2 text-sm [overflow-wrap:anywhere]">
						{#if a.taskID}<button type="button" class="text-left font-medium underline-offset-2 hover:underline" onclick={() => openTask(a.taskID!)}>{a.taskTitle}</button>
						{:else}<span class="font-medium">{a.projectName}</span>{/if}
						<p class="text-muted-foreground text-xs">{actor(a)} · {feedText(a)}{a.createdAt ? ` · ${clock(a.createdAt)}` : ''}</p>
					</li>
				{/each}
			</ul>
		{/if}
	{:else if !numbers && !centerFailed}{@render skeleton()}
	{:else if !numbers}{@render failed(loadCenter)}
	{:else if id === 'openTasks'}
		{#if numbers.open === 0}{@render empty(t('dash.open.empty'))}
		{:else}
			<p class="widget-number text-5xl" data-testid="dash-open-count">{numbers.open}</p>
			{@render bar(numbers.done, numbers.open + numbers.done)}
			<p class="text-muted-foreground text-xs">{t('dash.open.split', { done: numbers.done, inProgress: numbers.inProgress, open: numbers.open - numbers.inProgress })}</p>
			<div>{#each numbers.nextOpen as task (task.taskID)}{@render taskRow(task.taskID, task.title, task.projectName)}{/each}</div>
		{/if}
	{:else if id === 'projects'}
		{#if numbers.projects.length === 0}{@render empty(t('dash.projects.empty'))}
		{:else}
			<p class="flex flex-wrap items-baseline gap-2" title={t('dash.projects.hint')}><span class="widget-number text-5xl" data-testid="dash-on-schedule">{onSchedule}</span><span class="text-muted-foreground text-sm">{t('dash.projects.summary', { total: numbers.projects.length })}</span></p>
			<ul>
				{#each numbers.projects as p (p.projectID)}
					<li>
						<button type="button" class="hover:bg-muted -mx-2 flex min-h-11 w-[calc(100%+1rem)] flex-col justify-center gap-1 rounded-lg px-2 text-left" onclick={() => onproject(p.projectID)}>
							<span class="flex w-full justify-between gap-2 text-sm">
								<span class="min-w-0 font-medium [overflow-wrap:anywhere]">{p.name}</span>
								<span class="text-muted-foreground shrink-0">{p.total ? `${percent(p.done, p.total)} %` : t('dash.projects.noTasks')}</span>
							</span>
							{@render bar(p.done, p.total)}
							{#if !p.onSchedule || p.stale}<span class="text-xs">{#if !p.onSchedule}<span class="text-destructive">{t('dash.projects.late')}</span>{/if}{#if !p.onSchedule && p.stale}{' · '}{/if}{#if p.stale}<span class="text-warning">{t('dash.projects.stale')}</span>{/if}</span>{/if}
						</button>
					</li>
				{/each}
			</ul>
			<p class="text-muted-foreground text-xs">{t('dash.projects.hint')}</p>
		{/if}
	{:else if id === 'dueThisWeek'}
		{#if numbers.dueThisWeek.total === 0}{@render empty(t('dash.due.empty'))}
		{:else}
			<ul class="divide-y">
				{#each numbers.dueThisWeek.tasks as task (task.taskID)}
					<li class="flex items-center gap-3 py-1">
						<span class={['bg-muted flex size-11 shrink-0 flex-col items-center justify-center rounded-lg border leading-none', task.overdue && 'border-destructive/50 text-destructive']} aria-hidden="true">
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
			<p class="widget-number text-5xl">{percent(next.done, next.total)} %</p>
			{@render bar(next.done, next.total)}
			<button type="button" class="text-left text-sm font-medium underline-offset-2 hover:underline [overflow-wrap:anywhere]" onclick={() => onproject(next.projectID)}>{next.projectName}</button>
			<p class="text-muted-foreground text-xs">
				{t('dash.next.tasks', { done: next.done, total: next.total })}<br />
				{t('dash.next.milestone', { title: next.title, date: shortDate(next.dueAt) })} · {next.daysLeft === 0 ? t('dash.next.today') : next.daysLeft === 1 ? t('dash.next.dayOne') : t('dash.next.days', { count: next.daysLeft })}
			</p>
		{/if}
	{/if}
{/snippet}

<div class="flex flex-col gap-4" data-testid="dashboard">
	<header class="flex flex-wrap items-end justify-between gap-3">
		<div class="min-w-0">
			<p class="text-muted-foreground text-xs font-semibold tracking-widest uppercase">{t('dash.title')}</p>
			<h2 class="text-2xl leading-tight font-semibold tracking-tight [overflow-wrap:anywhere] sm:text-3xl" data-testid="view-heading">{greeting}</h2>
			<p class="text-muted-foreground mt-1 text-sm" data-testid="dash-summary">
				{[today, openText].filter(Boolean).join(' · ')}{#if numbers?.overdue}{' · '}<span class="text-destructive font-medium">{t('dash.overdueCount', { count: numbers.overdue })}</span>{/if}
			</p>
		</div>
		<div class="flex flex-wrap gap-2">
			{#if editing}<Button variant="ghost" size="sm" onclick={() => change(DEFAULT_LAYOUT)} data-testid="dash-reset">{t('dash.reset')}</Button>{/if}
			<Button variant={editing ? 'default' : 'outline'} size="sm" aria-pressed={editing} onclick={() => (editing = !editing)} data-testid="dash-customize">
				<SlidersHorizontal aria-hidden="true" />{t(editing ? 'dash.done' : 'dash.customize')}
			</Button>
		</div>
	</header>

	{#if editing}<p class="bg-muted rounded-xl px-4 py-2 text-sm">{t('dash.customizeHint')}</p>{/if}
	{#if saveFailed}<p class="text-destructive text-sm" role="alert">{t('dash.saveFailed')}</p>{/if}

	{#if shown.length === 0}
		<p class="text-muted-foreground rounded-2xl border border-dashed p-6 text-center text-sm" data-testid="dash-all-hidden">{t('dash.allHidden')}</p>
	{:else}
		<div class="grid grid-cols-1 items-start gap-3 lg:grid-cols-6" data-testid="dash-grid">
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
					{@render body(widget.id)}
				</DashboardWidget>
			{/each}
		</div>
	{/if}
</div>

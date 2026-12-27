<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { api } from '#lib/api.js';
	import { TIME_ZONE } from '#lib/calendar.js';
	import { cardDetail } from '#lib/cardDetail.svelte.js';
	import { instant } from '#lib/instant.svelte.js';
	import { t } from '#lib/i18n/index.js';
	import { startLiveRefresh } from '#lib/liveRefresh.js';
	import type { ProjectGroup } from '#lib/projectGroups.js';
	import { workspace } from '#lib/workspace.svelte.js';
	import {
		addDays, dayOf, extraMilestones, GROUPINGS, groupRows, STEP_DAYS, TIMELINE_ROWS, parseView, viewQuery, windowOf, ZOOMS,
		type TimelineResponse, type TimelineUnscheduled, type ViewState
	} from '#lib/timeline.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Segmented } from '#lib/components/ui/segmented/index.js';
	import { Select } from '#lib/components/ui/select/index.js';
	import { Message } from '#lib/components/ui/message/index.js';
	import { EmptyState } from '#lib/components/ui/empty-state/index.js';
	import { PageHeader } from '#lib/components/ui/page-header/index.js';
	import { Dialog } from '#lib/components/ui/dialog/index.js';
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import SlidersHorizontal from '@lucide/svelte/icons/sliders-horizontal';
	import CalendarRange from '@lucide/svelte/icons/calendar-range';
	import TimelineChart from './TimelineChart.svelte';
	import TimelineList from './TimelineList.svelte';
	import TimelineDetail from './TimelineDetail.svelte';
	import TimelineLegend from './TimelineLegend.svelte';

	/** Main area "Zeitleiste" (UX concept §6, step 8): reading the plan; −/+ in the detail moves a date by one day. */
	let { query = '', onquery, ontasks }: { query?: string; onquery: (query: string) => void; ontasks: () => void } = $props();

	const STORE = 'todolino-timeline';
	const PAGE = 500;
	const MAX_PAGES = 3;

	const stored = () => {
		try {
			return localStorage.getItem(STORE) ?? '';
		} catch {
			return '';
		}
	};
	let view = $state<ViewState>(parseView(untrack(() => query) || stored()));
	const today = dayOf(new Date());
	let anchor = $state(today);
	/** Narrow screens show the list with one shared axis; from 700 px (landscape phone, tablet) the chart. */
	let phone = $state(false);
	/** Phones, upright or on their side: the choices are folded away so that the cards get the screen. */
	let compact = $state(false);
	let optionsOpen = $state(false);
	/** Room for a column beside the chart: the detail, else the milestones. Below it the detail is a sheet. */
	let wide = $state(false);
	let ready = $state(false);

	/** As read from the server; `data` shows the moves of this tab over it. */
	let read = $state.raw<TimelineResponse | null>(null);
	const data = $derived.by(() => {
		if (!read) return null;
		const rows = instant.show(TIMELINE_ROWS, read.rows);
		return rows === read.rows ? read : { ...read, rows };
	});
	let truncated = $state(false);
	let failed = $state<'load' | 'missing' | null>(null);
	let loading = $state(true);
	let groups_ = $state<ProjectGroup[]>([]);
	let selected = $state<string | null>(null);
	let collapsed = $state<Record<string, boolean>>({});
	let undatedOpen = $state(false);
	let undated = $state<TimelineUnscheduled[] | null>(null);
	let undatedFailed = $state(false);
	/** Bumped by "Heute": the chart scrolls back to today. */
	let jump = $state(0);
	let jumpTo = $state<string | null>(null);

	const range = $derived(windowOf(view.zoom, anchor, phone));
	const names = $derived(Object.fromEntries(workspace.projects.map((p) => [p.id, p.name])));
	const groups = $derived(data ? groupRows(view.group, data.rows, data.milestones, names, data.from, data.to, t('timeline.noMilestone')) : []);
	const row = $derived(data?.rows.find((r) => r.taskID === selected) ?? null);
	const scope = $derived(view.projectGroup ? { groupID: view.projectGroup } : view.project ? { projectID: view.project } : {});
	const selection = $derived(view.projectGroup ? `g:${view.projectGroup}` : view.project ? `p:${view.project}` : '');
	const empty = $derived(!!data && groups.length === 0);
	const manyRows = $derived(groups.reduce((sum, group) => sum + group.rows.length, 0) > 10);

	let seq = 0;
	/** An answer overtaken by a newer read waits for that one: whoever reloads can rely on the page being fresh. */
	let newest: Promise<void> = Promise.resolve();
	const load = (): Promise<void> => (newest = readRows());
	async function readRows(): Promise<void> {
		const mine = ++seq;
		const r = range, s = scope;
		try {
			const base = { from: r.from, to: r.to, timeZone: TIME_ZONE, ...s, limit: String(PAGE) };
			let page = await api.timeline(base);
			const all = page;
			for (let i = 1; i < MAX_PAGES && page.nextCursor && mine === seq; i++) {
				page = await api.timeline({ ...base, cursor: page.nextCursor });
				all.rows = [...all.rows, ...page.rows];
				all.edges = [...all.edges, ...page.edges];
			}
			if (mine !== seq) return newest;
			read = all;
			truncated = !!page.nextCursor;
			failed = null;
			if (undatedOpen) void loadUndated();
			else undated = null;
		} catch (e) {
			if (mine !== seq) return newest;
			failed = (e as { status?: number }).status === 404 ? 'missing' : 'load';
			if (failed === 'missing') read = null;
		} finally {
			if (mine === seq) loading = false;
		}
	}
	async function loadUndated() {
		const mine = seq;
		try {
			const r = await api.timelineUnscheduled(scope);
			if (mine !== seq) return;
			undated = r.items;
			undatedFailed = false;
		} catch {
			if (mine === seq) undatedFailed = true;
		}
	}
	function toggleUndated() {
		undatedOpen = !undatedOpen;
		if (undatedOpen) void loadUndated();
	}

	$effect(() => {
		if (!ready) return;
		void range.from;
		void range.to;
		void selection;
		untrack(() => {
			loading = true;
			void load();
		});
	});
	// The address carries what differs from the default; the last choice is kept on this device.
	$effect(() => {
		const next = viewQuery(view);
		untrack(() => {
			try {
				localStorage.setItem(STORE, next);
			} catch {
				/* private mode: the address still carries the choice */
			}
			if (next !== query) onquery(next);
		});
	});

	onMount(() => {
		const media = [window.matchMedia('(max-width: 699px)'), window.matchMedia('(min-width: 1280px)'), window.matchMedia('(max-width: 699px), (max-height: 500px)')];
		const sync = () => ([phone, wide, compact] = media.map((m) => m.matches) as [boolean, boolean, boolean]);
		sync();
		ready = true;
		media.forEach((m) => m.addEventListener('change', sync));
		void api.listProjectGroups().then((g) => (groups_ = g), () => undefined);
		const stop = startLiveRefresh(load, { guardEditing: true });
		return () => {
			media.forEach((m) => m.removeEventListener('change', sync));
			stop();
		};
	});

	function choose(value: string) {
		const { zoom, group } = view;
		const id = value.slice(2);
		view = value.startsWith('p:') ? { zoom, group, project: id } : value.startsWith('g:') ? { zoom, group, projectGroup: id } : { zoom, group };
		selected = null;
		read = null;
	}
	function step(dir: 1 | -1) {
		jumpTo = null;
		anchor = addDays(anchor, dir * (phone ? 7 : STEP_DAYS[view.zoom]));
	}
	function goToday() {
		anchor = today;
		jumpTo = null;
		jump++;
	}
	const openCard = (id: string) => cardDetail.open({ type: 'task', id });
</script>

{#snippet legend()}<TimelineLegend arrows={!phone && !!data?.edges.length} />{/snippet}

{#snippet zoom()}
	<Segmented
		label={t('timeline.zoom')}
		bind:value={view.zoom}
		options={ZOOMS.map((z) => ({ value: z, label: t(`timeline.zoom.${z}`), testid: `timeline-zoom-${z}` }))}
	/>
{/snippet}

<div data-testid="timeline">
	<PageHeader title={t('area.timeline')} testid="view-heading">
		{#snippet actions()}
			{#if !compact}{@render zoom()}{/if}
			<div class="flex items-center gap-1.5">
				<Button variant="outline" size="icon" class="hit-area" aria-label={t('timeline.earlier')} title={t('timeline.earlier')} data-testid="timeline-earlier" onclick={() => step(-1)}><ChevronLeft aria-hidden="true" /></Button>
				<Button variant="outline" class="hit-area" data-testid="timeline-today" onclick={goToday}>{t('timeline.today')}</Button>
				<Button variant="outline" size="icon" class="hit-area" aria-label={t('timeline.later')} title={t('timeline.later')} data-testid="timeline-later" onclick={() => step(1)}><ChevronRight aria-hidden="true" /></Button>
			</div>
			{#if compact}
				<Button variant="outline" class="hit-area max-w-40" aria-expanded={optionsOpen} data-testid="timeline-options" onclick={() => (optionsOpen = !optionsOpen)}>
					<SlidersHorizontal aria-hidden="true" />
					<span class="truncate">{view.project ? (names[view.project] ?? t('timeline.view')) : (groups_.find((g) => g.id === view.projectGroup)?.name ?? t('timeline.view'))}</span>
				</Button>
			{/if}
		{/snippet}
	</PageHeader>

	{#if !compact || optionsOpen}
		<div class="mb-4 flex flex-wrap items-center gap-3" data-testid="timeline-choices">
			{#if compact}{@render zoom()}{/if}
			<Select class="max-w-full min-w-44" aria-label={t('timeline.selection')} data-testid="timeline-selection" value={selection} onchange={(e) => choose(e.currentTarget.value)}>
				<option value="">{t('timeline.allProjects')}</option>
				{#if groups_.length}
					<optgroup label={t('timeline.projectGroups')}>
						{#each groups_ as g (g.id)}<option value="g:{g.id}">{g.name}</option>{/each}
					</optgroup>
				{/if}
				<optgroup label={t('area.projects')}>
					{#each workspace.projects as p (p.id)}<option value="p:{p.id}">{p.name}</option>{/each}
				</optgroup>
			</Select>
			<Segmented
				label={t('timeline.group')}
				bind:value={view.group}
				options={GROUPINGS.map((g) => ({ value: g, label: t(`timeline.group.${g}`), testid: `timeline-group-${g}` }))}
			/>
		</div>
	{/if}

	{#if failed}
		<Message tone="error" class="mb-4" data-testid="timeline-error">
			{t(failed === 'missing' ? 'timeline.missing' : 'timeline.loadFailed')}
			{#snippet action()}
				<Button variant="outline" size="sm" class="hit-area" onclick={() => (failed === 'missing' ? choose('') : void load())}>
					{t(failed === 'missing' ? 'timeline.showAll' : 'common.retry')}
				</Button>
			{/snippet}
		</Message>
	{/if}

	{#if !data}
		{#if loading && !failed}
			<div class="skeleton-wait flex flex-col gap-2" role="status" aria-busy="true" aria-label={t('common.loading')} data-testid="timeline-loading">
				{#each [0, 1, 2, 3, 4] as i (i)}
					<div class="flex items-center gap-4">
						<div class="bg-muted h-7 w-40 rounded-lg motion-safe:animate-pulse"></div>
						<div class="bg-muted h-5 w-1/3 rounded-lg motion-safe:animate-pulse" style:margin-left="{i * 8}%"></div>
					</div>
				{/each}
			</div>
		{/if}
	{:else}
		{#if truncated}<p class="text-warning mb-2 text-sm" role="status">{t('timeline.truncated')}</p>{/if}
		<div class="flex min-w-0 items-start gap-4">
			<div class="min-w-0 flex-1">
				<!-- With many rows the key would be out of sight below them, so it stands above. -->
				{#if !empty && manyRows}<div class="mb-3">{@render legend()}</div>{/if}
				{#if empty}
					<EmptyState title={t('timeline.empty')} icon={CalendarRange}>
						<p>{t('timeline.emptyHint')}</p>
						<!-- The next step: give a card a date. With cards waiting for one they are shown here, else the tasks. -->
						{#if data.unscheduledCount === 0}
							<Button variant="outline" class="hit-area mt-1" data-testid="timeline-empty-action" onclick={ontasks}>{t('timeline.toTasks')}</Button>
						{:else if !undatedOpen}
							<Button variant="outline" class="hit-area mt-1 h-auto min-h-9 whitespace-normal" data-testid="timeline-empty-action" onclick={toggleUndated}>{t('timeline.showUndated', { count: data.unscheduledCount })}</Button>
						{/if}
					</EmptyState>
				{:else if phone}
					<TimelineList {groups} from={data.from} days={range.days} zoom={view.zoom} {today} {names} by={view.group} milestones={data.milestones} {collapsed} onselect={(id) => (selected = id)} onstep={step} />
				{:else}
					<TimelineChart {groups} edges={data.edges} from={data.from} days={range.days} zoom={view.zoom} {today} {jump} focus={jumpTo ?? anchor} by={view.group} milestones={data.milestones} {selected} {collapsed} onselect={(id) => (selected = id)} />
				{/if}

				{#if !empty && !manyRows}{@render legend()}{/if}

				{#if data.unscheduledCount > 0 && (!empty || undatedOpen)}
					<section class="mt-4">
						<Button variant="ghost" class="hit-area" aria-expanded={undatedOpen} data-testid="timeline-undated-toggle" onclick={toggleUndated}>
							{#if undatedOpen}<ChevronDown aria-hidden="true" />{:else}<ChevronRight aria-hidden="true" />{/if}
							{t('timeline.undated', { count: data.unscheduledCount })}
						</Button>
						{#if undatedOpen}
							{#if undatedFailed}
								<Message tone="error">
									{t('timeline.loadFailed')}
									{#snippet action()}<Button variant="outline" size="sm" onclick={() => void loadUndated()}>{t('common.retry')}</Button>{/snippet}
								</Message>
							{:else if undated}
								<ul class="surface-well mt-1 rounded-2xl p-1" data-testid="timeline-undated">
									{#each undated as u (u.taskID)}
										<li>
											<Button variant="ghost" class="h-auto min-h-11 w-full justify-start gap-3 text-left whitespace-normal" onclick={() => openCard(u.taskID)}>
												<span class="min-w-0 flex-1 [overflow-wrap:anywhere]">{u.title}</span>
												<span class="text-muted-foreground text-xs font-normal">{names[u.projectID] ?? ''}</span>
											</Button>
										</li>
									{/each}
								</ul>
								{#if undated.length < data.unscheduledCount}<p class="text-muted-foreground mt-1 text-xs">{t('timeline.undatedMore', { count: data.unscheduledCount - undated.length })}</p>{/if}
							{/if}
						{/if}
					</section>
				{/if}
			</div>

			{#if wide && row}
				<aside class="surface-module sticky top-4 max-h-[calc(100dvh-2rem)] w-80 shrink-0 overflow-y-auto rounded-2xl p-4" aria-label={t('timeline.detail')} data-testid="timeline-detail">
					{#key row.taskID}
						<TimelineDetail {row} project={names[row.projectID] ?? ''} edges={data.edges} milestones={extraMilestones('project', row, data.milestones)} onopen={openCard} onclose={() => (selected = null)} onchanged={load} />
					{/key}
				</aside>
			{:else if wide && !empty && data.milestones.some((m) => m.dueAt)}
				<aside class="w-56 shrink-0" aria-labelledby="timeline-milestones" data-testid="timeline-milestones">
					<h3 id="timeline-milestones" class="text-muted-foreground mb-1 text-xs font-semibold tracking-wide uppercase">{t('timeline.milestones')}</h3>
					<ul>
						{#each data.milestones.filter((m) => m.dueAt) as m (m.id)}
							<li>
								<Button
									variant="ghost"
									class="h-auto min-h-11 w-full justify-between gap-2 text-left whitespace-normal"
									onclick={() => {
										// Jump target: the chart moves to the day of the milestone.
										jumpTo = dayOf(m.dueAt!);
										if (jumpTo < data!.from || jumpTo >= data!.to) anchor = jumpTo;
										jump++;
									}}
								>
									<span class="min-w-0 [overflow-wrap:anywhere]">{m.title}</span>
									<span class="font-mono text-xs">{new Intl.DateTimeFormat('de-DE', { timeZone: TIME_ZONE, day: 'numeric', month: 'numeric' }).format(new Date(m.dueAt!))}</span>
								</Button>
							</li>
						{/each}
					</ul>
				</aside>
			{/if}
		</div>
	{/if}
</div>

{#if !wide && row && data}
	<Dialog bind:open={() => true, (v) => { if (!v) selected = null; }} title={row.title} sheet testid="timeline-detail">
		{#key row.taskID}
			<TimelineDetail {row} project={names[row.projectID] ?? ''} edges={data.edges} milestones={extraMilestones('project', row, data.milestones)} sheet onopen={(id) => { selected = null; openCard(id); }} onclose={() => (selected = null)} onchanged={load} />
		{/key}
	</Dialog>
{/if}

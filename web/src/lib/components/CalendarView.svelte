<script lang="ts">
	import { refusal } from '#lib/refusal.js';
	import { LockNote } from '#lib/components/ui/lock-note/index.js';
	import LoadingPlaceholder from '#lib/components/LoadingPlaceholder.svelte';
	import LoadFailed from './app/LoadFailed.svelte';
	import { Segmented } from '#lib/components/ui/segmented/index.js';
	import { onMount, tick, untrack } from 'svelte';
	import { api, type PlanningTask } from '#lib/api.js';
	import { can, roleOf } from '#lib/access.js';
	import {
		applyPatch, canDrag, civilKey, civilOf, commitSchedule, conflictLabels, dayEntries, dayStart, describeEntry, dropPlan, entryEnd, entryStart,
		formatDayHeading, formatTime, keyPlan, layoutDay, monthTitle, sameDay, scheduleErrorKey, shiftAnchor, shiftDay, unscheduledEntry, visibleRange,
		type CalendarView, type CivilDay, type DropTarget, type ScheduleEntry, type SchedulePatch, type UndoStep, monthGrid, berlinParts
	} from '#lib/calendar.js';
	import { autoStartMarks, revokedTitles } from '#lib/autoStart.js';
	import { cardDetail } from '#lib/cardDetail.svelte.js';
	import { t } from '#lib/i18n/index.js';
	import { startLiveRefresh } from '#lib/liveRefresh.js';
	import { formatTimestamp, formatWhen } from '#lib/planning.js';
	import { workspace } from '#lib/workspace.svelte.js';
	import Explainer from './app/Explainer.svelte';
	import CalendarScheduleDialog from './CalendarScheduleDialog.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';

	const HOUR_H = 48;
	const MIN_H = 20;
	/** Blocks with a conflict or read-only line need a second text line even for short cards. */
	const MIN_H_MARKED = 36;
	const HOURS = Array.from({ length: 24 }, (_, i) => i);
	const MONTH_LIMIT = 3;

	let view = $state<CalendarView>('week');
	let anchor = $state(new Date());
	let entries = $state<ScheduleEntry[]>([]);
	/** Cards without a start; the role comes from the project list, which may arrive after the first load. */
	let openTasks = $state<PlanningTask[]>([]);
	let moved = $state<ScheduleEntry[]>([]);
	const unscheduled = $derived([
		...openTasks
			.filter((pt) => !moved.some((m) => m.taskID === pt.task.id))
			.map((pt) => {
				const project = workspace.projects.find((p) => p.id === pt.task.projectID);
				return unscheduledEntry(pt, project ? can(roleOf(project), 'editTask') : false);
			}),
		...moved
	]);
	let truncated = $state(false);
	let loaded = $state(false);
	let loadFailed = $state(false);
	let status = $state('');
	let error = $state('');
	let undo = $state<UndoStep | null>(null);
	let dialogEntry = $state<ScheduleEntry | null>(null);
	let dropOver = $state<string | null>(null);
	let gridEl = $state<HTMLElement | null>(null);
	let scroller = $state<HTMLElement | null>(null);

	const range = $derived(visibleRange(view, anchor));
	const today = $derived(civilOf(new Date()));
	const weekCols = $derived(
		range.days.map((day) => {
			const r = dayEntries(entries, day);
			return { day, allDay: r.allDay, due: r.due, placed: layoutDay(r.timed, day) };
		})
	);
	const monthWeeks = $derived(monthGrid(anchor).map((week) => week.map((day) => ({ day, ...dayEntries(entries, day) }))));
	/** Phone: the week view is one day with the days of the week to tap; the data stays the week. */
	let phone = $state(false);
	const dayView = $derived(phone && view === 'week');
	let gridWidth = $state(0);
	/** The seven week columns (35.75rem) do not fit, e.g. on a tablet: the week scrolls sideways and says so. */
	const weekScrolls = $derived(!phone && gridWidth > 0 && gridWidth < 572);
	/** From 1280 px the month is always a grid: a visible scrollbar narrows the column but not the screen. */
	let wide = $state(false);
	/** Below that, where seven columns would cut the titles off: one row per day instead. */
	const monthList = $derived(phone || (!wide && gridWidth > 0 && gridWidth < 576));
	/** Today is never cut to "+n more" on phone and tablet. */
	const showsAll = (day: CivilDay) => monthList || (!wide && sameDay(day, today));
	const selectedKey = $derived(civilKey(civilOf(anchor)));
	const shown = $derived(dayView ? weekCols.filter((c) => civilKey(c.day) === selectedKey) : weekCols);
	const cols = $derived(dayView ? '4rem minmax(0, 1fr)' : '4.25rem repeat(7, minmax(4.5rem, 1fr))');
	const gridMin = $derived(dayView ? undefined : '35.75rem');
	const title = $derived(
		view === 'month'
			? monthTitle(anchor)
			: dayView
				? formatDayHeading(civilOf(anchor))
				: `${formatDayHeading(range.days[0])} bis ${formatDayHeading(range.days[6])}`
	);
	const step = (dir: 1 | -1) => (anchor = dayView ? shiftDay(anchor, dir) : shiftAnchor(view, anchor, dir));
	const dayName = (day: CivilDay) => new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', weekday: 'short' }).format(dayStart(day));
	onMount(() => {
		const narrow = window.matchMedia('(max-width: 639px)');
		const large = window.matchMedia('(min-width: 1280px)');
		const sync = () => {
			phone = narrow.matches;
			wide = large.matches;
		};
		sync();
		narrow.addEventListener('change', sync);
		large.addEventListener('change', sync);
		return () => {
			narrow.removeEventListener('change', sync);
			large.removeEventListener('change', sync);
		};
	});

	/** Phone and tablet: bring today into view once the entries are in (they move it down). */
	let scrollToToday = false;
	async function showToday() {
		await tick();
		const cell = gridEl?.querySelector('[data-testid="calendar-month-cell"] [aria-current="date"]')?.parentElement;
		if (!cell || wide) return;
		scrollToToday = false;
		cell.scrollIntoView({ block: monthList ? 'start' : 'nearest' });
	}
	function goToday() {
		anchor = new Date();
		scrollToToday = view === 'month';
	}
	$effect(() => {
		scrollToToday = view === 'month';
	});

	let seq = 0;
	let dragging = false;
	async function load() {
		const mine = ++seq;
		const r = range;
		try {
			const [sched, open] = await Promise.all([api.schedule(r.from.toISOString(), r.to.toISOString()), api.unscheduled()]);
			if (mine !== seq) return;
			const lost = revokedTitles(entries, sched.items);
			if (lost.length) status = t('autostart.revoked', { titles: lost.join(', ') });
			entries = sched.items;
			truncated = sched.truncated;
			openTasks = open;
			moved = [];
			loadFailed = false;
			if (scrollToToday) void showToday();
		} catch {
			if (mine === seq) loadFailed = true;
		} finally {
			if (mine === seq) loaded = true;
		}
	}
	const refresh = () => (dragging || pending > 0 ? undefined : load());

	$effect(() => {
		void range.from.getTime();
		void view;
		untrack(() => {
			error = '';
			void load();
		});
	});
	onMount(() => startLiveRefresh(refresh, { guardEditing: true }));
	$effect(() => {
		if (scroller && view === 'week' && loaded && !scroller.dataset.scrolled) {
			scroller.dataset.scrolled = '1';
			scroller.scrollTop = HOUR_H * 7;
		}
	});

	// Writes run one after the other: every keypress uses the version the previous one returned.
	let chain: Promise<void> = Promise.resolve();
	let pending = 0;
	const versions = new Map<string, number>();
	const find = (id: string) => entries.find((e) => e.taskID === id) ?? unscheduled.find((e) => e.taskID === id);
	function place(e: ScheduleEntry) {
		entries = entries.filter((x) => x.taskID !== e.taskID);
		moved = moved.filter((x) => x.taskID !== e.taskID);
		openTasks = openTasks.filter((x) => x.task.id !== e.taskID);
		if (e.plannedAt) entries = [...entries, e];
		else moved = [...moved, e];
	}
	function apply(entry: ScheduleEntry, patch: SchedulePatch) {
		const before = find(entry.taskID) ?? entry;
		const next = applyPatch(before, patch);
		place(next);
		error = '';
		pending++;
		chain = chain.then(async () => {
			const r = await commitSchedule((id, body) => api.scheduleTask(id, body), { ...before, version: versions.get(before.taskID) ?? before.version }, patch);
			if (r.ok) {
				versions.set(before.taskID, r.undo.version);
				undo = r.undo;
				status = patch.plannedAt === null ? t('calendar.removed', { title: before.title }) : t('calendar.moved', { text: describeEntry(next) });
			} else {
				place(before);
				undo = null;
				error = refusal(r.error) ?? t(r.key ?? 'calendar.error.generic');
			}
			pending--;
			if (pending === 0) {
				// Keep the new versions until the reload has brought them in: a key pressed meanwhile must not send the old one (409).
				await load();
				if (pending === 0) versions.clear();
			}
			void refocus(before.taskID);
		});
	}
	async function refocus(id: string) {
		await tick();
		gridEl?.querySelector<HTMLElement>(`[data-card="${id}"]`)?.focus();
	}
	async function doUndo() {
		const u = undo;
		if (!u) return;
		undo = null;
		error = '';
		try {
			await api.scheduleTask(u.taskID, { version: u.version, ...u.patch });
			status = t('calendar.undone');
		} catch (e) {
			error = refusal(e) ?? t(scheduleErrorKey(e) ?? 'calendar.error.generic');
		}
		await load();
	}

	// ---- drag and drop
	let drag: { entry: ScheduleEntry; grab: number } | null = null;
	function dragStart(ev: DragEvent, entry: ScheduleEntry) {
		if (!canDrag(entry) || !ev.dataTransfer) return ev.preventDefault();
		ev.dataTransfer.setData('text/plain', entry.taskID);
		ev.dataTransfer.effectAllowed = 'move';
		const el = ev.currentTarget as HTMLElement;
		const rect = el.getBoundingClientRect();
		drag = { entry, grab: el.dataset.block ? Math.max(0, ((ev.clientY - rect.top) / HOUR_H) * 60) : 0 };
		dragging = true;
	}
	function dragEnd() {
		drag = null;
		dragging = false;
		dropOver = null;
	}
	function over(ev: DragEvent, id: string) {
		if (!drag) return;
		ev.preventDefault();
		if (ev.dataTransfer) ev.dataTransfer.dropEffect = 'move';
		dropOver = id;
	}
	function drop(ev: DragEvent, target: DropTarget) {
		ev.preventDefault();
		const d = drag;
		dragEnd();
		if (!d) return;
		const plan = dropPlan(target, d.entry);
		if (plan) apply(d.entry, plan);
	}
	function dropSlot(ev: DragEvent, day: CivilDay) {
		const rect = (ev.currentTarget as HTMLElement).getBoundingClientRect();
		const minutes = ((ev.clientY - rect.top) / HOUR_H) * 60 - (drag?.grab ?? 0);
		drop(ev, { kind: 'slot', day, minutes });
	}

	function onKey(ev: KeyboardEvent, entry: ScheduleEntry) {
		if (ev.key === 'Enter') {
			ev.preventDefault();
			if (canDrag(entry)) dialogEntry = entry;
			else openCard(entry);
			return;
		}
		const patch = keyPlan(entry, ev.key, ev.shiftKey);
		if (!patch) return;
		ev.preventDefault();
		apply(entry, patch);
	}
	const openCard = (e: ScheduleEntry) => cardDetail.open({ type: 'task', id: e.taskID });
	const colorOf = (e: ScheduleEntry) => workspace.colorOf(e.projectID);

	const btn = 'focus-visible:ring-ring rounded-md focus-visible:ring-2 focus-visible:outline-none';
	const heading = (day: CivilDay) => formatDayHeading(day);
	const dayLabel = (day: CivilDay) => t('calendar.dropDay', { day: heading(day) });
	const todayAttr = (day: CivilDay) => (sameDay(day, today) ? 'date' : undefined);
	const timeRange = (e: ScheduleEntry) => `${formatTime(entryStart(e)!)} bis ${formatTime(entryEnd(e))}`;
</script>

{#snippet card(e: ScheduleEntry, cls: string, style = '')}
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<div
		role="button"
		tabindex="0"
		draggable={canDrag(e)}
		data-card={e.taskID}
		data-testid="calendar-card"
		data-draggable={canDrag(e)}
		data-block={style ? '1' : undefined}
		aria-label={describeEntry(e)}
		aria-keyshortcuts="Enter ArrowUp ArrowDown ArrowLeft ArrowRight"
		title={e.dueAt ? `${describeEntry(e)}. ${t('planning.due')}: ${formatTimestamp(e.dueAt)}` : describeEntry(e)}
		class={[cls, btn, 'surface-key text-foreground border-l-4 text-left text-xs', e.status === 'done' && 'opacity-60', canDrag(e) ? 'cursor-grab' : 'cursor-default']}
		style="border-left-color: {colorOf(e)}; {style}"
		ondragstart={(ev) => dragStart(ev, e)}
		ondragend={dragEnd}
		onkeydown={(ev) => onKey(ev, e)}
		onclick={() => openCard(e)}
	>
		<span class={['block font-medium', style ? 'truncate' : 'hyphens-auto [overflow-wrap:anywhere]', e.status === 'done' && 'line-through']}>{e.title}</span>
		{@render marks(e)}
	</div>
{/snippet}

{#snippet marks(e: ScheduleEntry)}
	{#if e.conflicts.length}
		<span class="text-warning flex items-center gap-1 font-medium" data-testid="calendar-conflict"><TriangleAlert class="size-3 shrink-0" aria-hidden="true" /><span class="truncate">{conflictLabels(e).join(', ')}</span></span>
	{/if}
	{@const auto = autoStartMarks(e, new Date())}
	{#if auto.badge}
		<span class="block truncate font-medium" data-testid="calendar-autostart">{t('autostart.mark')}{#if auto.overdue}<span data-testid="calendar-autostart-overdue">, {t('autostart.mark.overdue')}</span>{/if}</span>
	{/if}
	{#if auto.startedAt}<span class="text-muted-foreground block truncate" data-testid="calendar-autostarted">{t('autostart.mark.started', { time: formatTime(auto.startedAt) })}</span>{/if}
	{#if e.blocked}<span class="text-muted-foreground block truncate">{t('calendar.blocked')}</span>{/if}
	{#if !e.canEdit}<span class="text-muted-foreground block truncate">{t('calendar.readOnly')}</span>{/if}
{/snippet}

<section class="flex flex-col gap-3" data-testid="calendar-view">
	{#if workspace.projects.some((p) => !can(roleOf(p), 'editTask'))}<LockNote testid="calendar-lock" sentence={t('lock.calendar')} />{/if}
	<!-- Display "Kalender" of "Aufgaben" (UX step 3): the page brings the heading. -->
	<Explainer text={t('calendar.hint')} />

	<div class="flex flex-wrap items-center gap-2" role="toolbar" aria-label={t('calendar.nav')}>
		<Button variant="outline" size="icon-sm" aria-label={t('calendar.prev')} data-testid="calendar-prev" onclick={() => (step(-1))}><ChevronLeft aria-hidden="true" /></Button>
		<Button variant="outline" size="sm" data-testid="calendar-today" onclick={goToday}>{t('calendar.today')}</Button>
		<Button variant="outline" size="icon-sm" aria-label={t('calendar.next')} data-testid="calendar-next" onclick={() => (step(1))}><ChevronRight aria-hidden="true" /></Button>
		<h3 class="order-last min-w-0 basis-full text-base font-semibold sm:order-none sm:flex-1 sm:basis-auto" data-testid="calendar-title" aria-live="polite">{title}</h3>
		<Segmented
			label={t('calendar.views')}
			bind:value={view}
			options={(['week', 'month'] as const).map((v) => ({ value: v, label: t(v === 'week' && phone ? 'calendar.view.day' : `calendar.view.${v}`) }))}
		/>
	</div>

	{#if dayView}
		<div class="grid grid-cols-7 gap-1" role="group" aria-label={t('calendar.pickDay')} data-testid="calendar-day-strip">
			{#each range.days as day (civilKey(day))}
				<Button
					variant={civilKey(day) === selectedKey ? 'default' : 'outline'}
					class="h-auto min-h-11 min-w-0 shrink flex-col gap-0 px-0 text-xs"
					aria-pressed={civilKey(day) === selectedKey}
					aria-current={todayAttr(day)}
					aria-label={heading(day)}
					data-testid="calendar-day-pick"
					data-day={civilKey(day)}
					onclick={() => (anchor = dayStart(day))}
				>
					<span>{dayName(day)}</span>
					<span class={['text-sm', sameDay(day, today) && 'underline underline-offset-2']} data-tabular>{day.d}</span>
				</Button>
			{/each}
		</div>
	{/if}

	<div class="min-h-6 text-sm" data-testid="calendar-status">
		<p class="sr-only" role="status" aria-live="polite" data-testid="calendar-live">{status}</p>
		{#if error}<p class="text-destructive" role="alert" data-testid="calendar-error">{error}</p>{/if}
		{#if undo}
			<p class="flex flex-wrap items-center gap-2" data-testid="calendar-undo-bar">
				<span class="text-muted-foreground">{status}</span>
				<Button size="xs" variant="outline" data-testid="calendar-undo" onclick={doUndo}>{t('calendar.undo')}</Button>
			</p>
		{/if}
		{#if truncated}<p class="text-warning" role="status">{t('calendar.truncated')}</p>{/if}
		{#if loadFailed}
			<LoadFailed text={t('calendar.loadFailed')} onretry={load} testid="calendar-load-failed" />
		{:else if !loaded}
			<LoadingPlaceholder label={t('common.loading')} testid="calendar-loading" blocks={['col-span-2 h-10']} />
		{/if}
	</div>
	<p class="text-muted-foreground text-xs max-sm:sr-only">{t('calendar.keys')}</p>
	{#if view === 'week' && weekScrolls}<p class="text-muted-foreground text-xs" data-testid="calendar-scroll-hint">{t('calendar.scrollHint')}</p>{/if}

	<div class="flex flex-col gap-4 xl:flex-row xl:items-start">
		<div class="min-w-0 flex-1" bind:this={gridEl} bind:clientWidth={gridWidth} aria-busy={!loaded}>
			{#if view === 'week'}
				<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
				<div class="surface-module max-h-[70vh] overflow-auto rounded-2xl" bind:this={scroller} role="region" aria-label={t('calendar.gridLabel', { from: heading(range.days[0]), to: heading(range.days[6]) })} tabindex="0" data-testid="calendar-week">
					<div class="bg-popover sticky top-0 z-10 border-b" style:min-width={gridMin}>
						<div class="grid" style:grid-template-columns={cols}>
							<div></div>
							{#each shown as col (civilKey(col.day))}
								<div class="border-l px-1.5 py-1 text-center" aria-current={todayAttr(col.day)} data-testid="calendar-day-head"><span class={['inline-block rounded-lg px-1.5 py-0.5 text-xs font-semibold', sameDay(col.day, today) && 'bg-signal text-signal-ink']}>{heading(col.day)}</span></div>
							{/each}
							<div class="text-muted-foreground px-1 py-1 text-xs">{t('calendar.allDay')}</div>
							{#each shown as col (civilKey(col.day))}
								<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
								<div
									role="group"
									aria-label={t('calendar.dropAllDay', { day: heading(col.day) })}
									class={['bg-well flex min-h-8 flex-col gap-0.5 border-l p-0.5', dropOver === `a${civilKey(col.day)}` && 'bg-ui-accent-soft']}
									data-testid="calendar-allday"
									data-day={civilKey(col.day)}
									ondragover={(ev) => over(ev, `a${civilKey(col.day)}`)}
									ondragleave={() => (dropOver = null)}
									ondrop={(ev) => drop(ev, { kind: 'allDay', day: col.day })}
								>
									{#each col.allDay as e (e.taskID)}{@render card(e, 'rounded px-1 py-0.5')}{/each}
								</div>
							{/each}
						</div>
					</div>
					<div class="grid" style:grid-template-columns={cols} style:min-width={gridMin}>
						<div aria-hidden="true">
							{#each HOURS as h (h)}<div class="text-muted-foreground pr-1 text-right text-xs" style="height: {HOUR_H}px">{String(h).padStart(2, '0')}:00</div>{/each}
						</div>
						{#each shown as col (civilKey(col.day))}
							<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
							<div
								role="group"
								aria-label={dayLabel(col.day)}
								class={['relative border-l', dropOver === `s${civilKey(col.day)}` && 'bg-ui-accent-soft/50']}
								style="height: {HOUR_H * 24}px; background-image: repeating-linear-gradient(to bottom, transparent 0, transparent {HOUR_H - 1}px, var(--color-border) {HOUR_H - 1}px, var(--color-border) {HOUR_H}px)"
								data-testid="calendar-day"
								data-day={civilKey(col.day)}
								ondragover={(ev) => over(ev, `s${civilKey(col.day)}`)}
								ondragleave={() => (dropOver = null)}
								ondrop={(ev) => dropSlot(ev, col.day)}
							>
								{#each col.due as e (e.taskID)}
									{@const m = berlinParts(new Date(e.dueAt!))}
									<div class="border-destructive text-destructive pointer-events-none absolute inset-x-0 z-[1] border-t border-dashed truncate text-xs leading-4" style="top: {((m.h * 60 + m.min) / 60) * HOUR_H}px" data-testid="calendar-due" title={formatTimestamp(e.dueAt)}>{t('calendar.dueMark', { title: e.title })}</div>
								{/each}
								{#each col.placed as p (p.entry.taskID)}
									{@render card(p.entry, 'absolute overflow-hidden rounded px-1 py-0.5 z-[2]', `top: ${(p.startMin / 60) * HOUR_H}px; height: ${Math.max(p.entry.conflicts.length || !p.entry.canEdit || p.entry.autoStart || p.entry.autoStartedAt ? MIN_H_MARKED : MIN_H, ((p.endMin - p.startMin) / 60) * HOUR_H - 1)}px; left: ${(p.col / p.cols) * 100}%; width: calc(${100 / p.cols}% - 2px)`)}
								{/each}
							</div>
						{/each}
					</div>
				</div>
			{:else}
				<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
				<div class="surface-module overflow-hidden rounded-2xl [&_[data-testid=calendar-conflict]>span]:whitespace-normal [&_[data-testid=calendar-conflict]>span]:[overflow-wrap:anywhere]" data-testid="calendar-month" role="region" aria-label={title} tabindex="0">
					<div class={['grid', monthList ? 'grid-cols-1' : 'grid-cols-7']}>
						{#each monthList ? [] : range.days.slice(0, 7) as day (civilKey(day))}
							<div class="label-mono border-b px-1.5 py-2 text-center">{new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', weekday: 'short' }).format(dayStart(day))}</div>
						{/each}
						{#each monthWeeks as week (civilKey(week[0].day))}
							{#each week as cell (civilKey(cell.day))}
								{@const other = berlinParts(dayStart(cell.day)).m !== berlinParts(anchor).m}
								<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
								<div
									role="group"
									aria-label={t('calendar.dropAllDay', { day: heading(cell.day) })}
									class={['flex min-w-0 flex-col gap-0.5 border-t p-1', monthList ? (other ? 'hidden' : 'scroll-mt-20 scroll-mb-24') : 'min-h-24 scroll-mt-20 scroll-mb-24 border-l', other && 'bg-well', dropOver === `m${civilKey(cell.day)}` && 'bg-ui-accent-soft']}
									data-testid="calendar-month-cell"
									data-day={civilKey(cell.day)}
									ondragover={(ev) => over(ev, `m${civilKey(cell.day)}`)}
									ondragleave={() => (dropOver = null)}
									ondrop={(ev) => drop(ev, { kind: 'allDay', day: cell.day })}
								>
									<span class={['self-start rounded-tag px-1.5 font-mono text-xs', sameDay(cell.day, today) ? 'bg-signal text-signal-ink font-bold' : 'text-muted-foreground']} aria-current={todayAttr(cell.day)}>{monthList ? heading(cell.day) : cell.day.d}</span>
									{#each [...cell.allDay, ...cell.timed].slice(0, showsAll(cell.day) ? undefined : MONTH_LIMIT) as e (e.taskID)}
										{@render card(e, 'rounded px-1 py-0.5')}
									{/each}
									{#if !showsAll(cell.day) && cell.allDay.length + cell.timed.length > MONTH_LIMIT}
										<span class="text-muted-foreground text-xs">{t('calendar.more', { count: cell.allDay.length + cell.timed.length - MONTH_LIMIT })}</span>
									{/if}
									{#each cell.due as e (e.taskID)}
										<span class="text-destructive hyphens-auto text-xs [overflow-wrap:anywhere]" data-testid="calendar-due" title={formatTimestamp(e.dueAt)}>{t('calendar.dueMark', { title: e.title })}</span>
									{/each}
								</div>
							{/each}
						{/each}
					</div>
				</div>
			{/if}
		</div>

		<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
		<aside
			class={['surface-well w-full shrink-0 rounded-2xl p-3 xl:w-52', dropOver === 'side' && 'ring-ui-accent ring-2']}
			aria-labelledby="calendar-side-title"
			data-testid="calendar-sidebar"
			ondragover={(ev) => over(ev, 'side')}
			ondragleave={() => (dropOver = null)}
			ondrop={(ev) => drop(ev, { kind: 'unscheduled' })}
		>
			<h3 id="calendar-side-title" class="label-mono">{t('calendar.sidebar.title')} {#if unscheduled.length || (loaded && !loadFailed)}<span class="text-muted-foreground font-normal" data-tabular>({unscheduled.length})</span>{/if}</h3>
			<p class="text-muted-foreground mt-1 mb-2 text-xs">{t('calendar.sidebar.hint')}</p>
			{#if loaded && !loadFailed && unscheduled.length === 0}<p class="text-muted-foreground text-sm">{t('calendar.sidebar.empty')}</p>{/if}
			<ul class="flex max-h-[60vh] flex-col gap-1.5 overflow-y-auto">
				{#each unscheduled as e (e.taskID)}
					<li>
						{@render card(e, 'rounded-lg px-2 py-1.5')}
						{#if e.dueAt}<span class="text-muted-foreground block px-2 text-xs">{t('planning.due')} {formatWhen(e.dueAt)}</span>{/if}
					</li>
				{/each}
			</ul>
		</aside>
	</div>
</section>

{#if dialogEntry}
	<CalendarScheduleDialog
		entry={dialogEntry}
		onsave={(patch) => dialogEntry && apply(dialogEntry, patch)}
		onopencard={() => dialogEntry && openCard(dialogEntry)}
		onautostart={() => load()}
		onclose={() => (dialogEntry = null)}
	/>
{/if}

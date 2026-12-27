<script lang="ts">
	import { onMount } from 'svelte';
	import { api, ApiError } from '#lib/api.js';
	import { berlinToDate } from '#lib/calendar.js';
	import { t, type MessageKey } from '#lib/i18n/index.js';
	import { formatWhen } from '#lib/planning.js';
	import { addDays, dayDiff, dayOf, isLate, longDay, progressOf, shiftInstant, spanOf, type TimelineRow } from '#lib/timeline.js';
	import { conflictText } from './text.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import { Message } from '#lib/components/ui/message/index.js';
	import { Status } from '#lib/components/ui/status/index.js';
	import Minus from '@lucide/svelte/icons/minus';
	import Plus from '@lucide/svelte/icons/plus';
	import X from '@lucide/svelte/icons/x';

	/** One card of the timeline: dates with −/+ per day, duration, progress, dependencies, last activity. */
	let {
		row,
		project,
		edges,
		milestones = [],
		sheet = false,
		onopen,
		onclose,
		onchanged
	}: {
		row: TimelineRow;
		project: string;
		edges: { taskID: string; prerequisiteID: string }[];
		/** All milestones of the card, earliest first. */
		milestones?: string[];
		/** The phone sheet has its own title and also moves both dates at once. */
		sheet?: boolean;
		onopen: (taskID: string) => void;
		onclose: () => void;
		onchanged: () => Promise<unknown>;
	} = $props();

	const editable = $derived(row.canEdit && row.status !== 'done');
	const progress = $derived(progressOf(row));
	const note = $derived(conflictText(row));
	const late = $derived(isLate(row));
	const span = $derived(spanOf(row, dayOf(new Date())));
	const duration = $derived(span.start && span.end && span.start <= span.end ? dayDiff(span.start, span.end) + 1 : null);

	let prerequisites = $state<string[] | null>(null);
	let successors = $state<string[] | null>(null);
	let activity = $state<{ note: string; createdAt?: string | null } | null>(null);
	let busy = $state(false);
	let error = $state<MessageKey | null>(null);

	onMount(() => {
		void api.taskGraphDetails(row.projectID, false).then((graph) => {
			const ids = new Set(graph.edges.filter((e) => e.prerequisiteID === row.taskID).map((e) => e.taskID));
			successors = graph.tasks.filter((x) => ids.has(x.taskID)).map((x) => x.title ?? '').filter(Boolean);
		}, () => undefined);
		void api.taskContext(row.taskID).then((context) => {
			activity = [...context.progressNotes].sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''))[0] ?? null;
		}, () => undefined);
	});
	// The edges of the page change with a reload; the list of prerequisites follows them.
	$effect(() => {
		void edges;
		void api.dependencies(row.taskID).then((tasks) => (prerequisites = tasks.map((x) => x.title)), () => undefined);
	});

	async function write(run: () => Promise<unknown>) {
		if (busy) return;
		busy = true;
		error = null;
		try {
			await run();
		} catch (e) {
			const api_ = e instanceof ApiError ? e : null;
			error = api_?.isConflict ? 'timeline.error.conflict'
				: api_?.status === 403 ? 'timeline.error.readOnly'
				: api_?.reason === 'recurrence_requires_date' ? 'timeline.error.recurrence'
				: 'timeline.error.generic';
		}
		// Reload also after a failure: the card may have changed elsewhere.
		await onchanged();
		busy = false;
	}
	const writeStart = async (day: string, version = row.version) => (await api.scheduleTask(row.taskID, { version, startOn: day })).task.version;
	/** Due date: the planning is written as a whole, everything but the date as it is stored. */
	async function writeDue(next: (dueAt: string | null | undefined) => string) {
		const p = await api.getPlanning(row.taskID);
		await api.putPlanning(row.taskID, { dueAt: next(p.dueAt), plannedAt: p.plannedAt, priority: p.priority, recurrence: p.recurrence, reminders: p.reminders });
	}
	const moveStart = (days: number) => write(() => writeStart(addDays(row.start!, days)));
	const moveDue = (days: number) => write(() => writeDue((due) => shiftInstant(due!, days)));
	const moveBoth = (days: number) =>
		write(async () => {
			if (row.start) await writeStart(addDays(row.start, days));
			if (row.dueAt) await writeDue((due) => shiftInstant(due!, days));
		});
	const setStart = () => write(() => writeStart(row.end ?? dayOf(new Date())));
	const setDue = () =>
		write(() => {
			const day = row.start ?? dayOf(new Date());
			return writeDue(() => berlinToDate(+day.slice(0, 4), +day.slice(5, 7), +day.slice(8, 10), 17, 0).toISOString());
		});
</script>

{#snippet dateLine(label: string, value: string | undefined, move: (days: number) => void, set: () => void, id: string)}
	<div class="flex min-h-14 flex-wrap items-center justify-between gap-2 border-b py-1.5" data-testid="timeline-{id}">
		<span class="text-muted-foreground">{label}</span>
		{#if value}
			<span class="flex items-center gap-1.5">
				{#if editable}
					<Button variant="outline" size="icon-lg" loading={busy} aria-label={t('timeline.dayEarlier', { field: label })} data-testid="timeline-{id}-minus" onclick={() => move(-1)}><Minus aria-hidden="true" /></Button>
				{/if}
				<span class="min-w-28 text-center font-semibold" data-testid="timeline-{id}-value">{longDay(value)}</span>
				{#if editable}
					<Button variant="outline" size="icon-lg" loading={busy} aria-label={t('timeline.dayLater', { field: label })} data-testid="timeline-{id}-plus" onclick={() => move(1)}><Plus aria-hidden="true" /></Button>
				{/if}
			</span>
		{:else if editable}
			<Button variant="outline" class="h-11" loading={busy} data-testid="timeline-{id}-set" onclick={set}>{t('timeline.set', { field: label })}</Button>
		{:else}
			<span class="text-muted-foreground">{t('timeline.none')}</span>
		{/if}
	</div>
{/snippet}

{#snippet fact(label: string, value: string, id: string)}
	<div class="flex justify-between gap-3 border-b py-2.5" data-testid="timeline-{id}">
		<span class="text-muted-foreground shrink-0">{label}</span>
		<span class="min-w-0 text-right font-semibold [overflow-wrap:anywhere]">{value}</span>
	</div>
{/snippet}

<div class="text-sm">
	<div class="mb-2 flex items-start justify-between gap-2">
		<Badge variant="outline" class="whitespace-normal">{project}</Badge>
		{#if !sheet}
			<Button variant="ghost" size="icon" class="hit-area" aria-label={t('common.close')} onclick={onclose}><X aria-hidden="true" /></Button>
		{/if}
	</div>
	{#if !sheet}<h3 class="mb-2 text-base font-semibold [overflow-wrap:anywhere]">{row.title}</h3>{/if}
	{#if note}<Status state={late ? 'late' : 'waiting'} class="mb-2">{note}</Status>{/if}
	{#if row.status === 'done'}<Status state="done" class="mb-2">{t('timeline.done')}</Status>{/if}
	{#if error}<Message tone="error" class="mb-2" data-testid="timeline-detail-error">{t(error)}</Message>{/if}

	<!-- Worked cards: the days come from the history and are facts; only the due date can still be changed. -->
	{#if row.workStart}
		{@render fact(t('timeline.begun'), longDay(row.workStart), 'work-start')}
		{#if row.workEnd}{@render fact(t(row.status === 'done' ? 'timeline.finished' : 'timeline.handedOver'), longDay(row.workEnd), 'work-end')}{/if}
	{:else}
		{@render dateLine(t('timeline.start'), row.start, moveStart, setStart, 'start')}
	{/if}
	{#if !row.workStart || row.dueAt || editable}
		{@render dateLine(t('timeline.due'), row.end && row.dueAt ? dayOf(row.dueAt) : undefined, moveDue, setDue, 'due')}
	{/if}
	{#if !row.canEdit}<p class="text-muted-foreground border-b py-2" data-testid="timeline-read-only">{t('timeline.readOnly')}</p>{/if}
	{#if sheet && editable && !row.workStart && row.start && row.dueAt}
		<div class="flex flex-wrap gap-2 border-b py-2.5">
			<Button variant="outline" class="h-11" loading={busy} data-testid="timeline-both-day" onclick={() => moveBoth(1)}>{t('timeline.bothDay')}</Button>
			<Button variant="outline" class="h-11" loading={busy} data-testid="timeline-both-week" onclick={() => moveBoth(7)}>{t('timeline.bothWeek')}</Button>
		</div>
	{/if}

	{#if milestones.length}{@render fact(t('timeline.milestones'), milestones.join(', '), 'milestones-of')}{/if}
	{#if duration !== null}{@render fact(t(row.workStart ? 'timeline.workTime' : 'timeline.duration'), duration === 1 ? t('timeline.day') : t('timeline.days', { count: duration }), 'duration')}{/if}
	{#if progress !== null}
		<div class="border-b py-2.5" data-testid="timeline-detail-progress">
			<div class="flex justify-between gap-3"><span class="text-muted-foreground">{t('timeline.progress')}</span><span class="font-semibold">{t('timeline.percent', { percent: progress })}</span></div>
			<div class="bg-muted mt-1 h-1.5 rounded-full"><div class="bg-primary h-full rounded-full" style:width="{progress}%"></div></div>
		</div>
	{/if}
	{#if prerequisites?.length}{@render fact(t('timeline.dependsOn'), prerequisites.join(', '), 'depends-on')}{/if}
	{#if successors?.length}{@render fact(t('timeline.blocks'), successors.join(', '), 'blocks')}{/if}
	{#if activity}
		<p class="text-muted-foreground py-2.5 [overflow-wrap:anywhere]" data-testid="timeline-activity">{t('timeline.activity', { note: activity.note, when: formatWhen(activity.createdAt) })}</p>
	{/if}
	<div class="mt-3 flex flex-wrap gap-2">
		<Button class="h-11" data-testid="timeline-open-card" onclick={() => onopen(row.taskID)}>{t('timeline.openCard')}</Button>
	</div>
</div>

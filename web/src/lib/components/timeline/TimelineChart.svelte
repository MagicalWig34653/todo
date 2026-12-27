<script lang="ts">
	import { tick, untrack } from 'svelte';
	import { t } from '#lib/i18n/index.js';
	import { barOf, chartStart, DAY_PX, dayDiff, extraMilestones, isLate, progressOf, restOf, shortDay, stateOf, ticks, type Bar, type Group, type Grouping, type TimelineMilestone, type TimelineRow, type Zoom } from '#lib/timeline.js';
	import { rowText, shortConflictText, statusText } from './text.js';
	import { barTone, shareTone } from './bars.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import Check from '@lucide/svelte/icons/check';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';

	/** Desktop, tablet and landscape phone: names on the left, bars, milestones and dependency arrows on a day axis. */
	let {
		groups,
		edges,
		from,
		days,
		zoom,
		today,
		jump,
		focus,
		by,
		milestones,
		selected,
		collapsed,
		onselect
	}: {
		groups: Group[];
		edges: { taskID: string; prerequisiteID: string }[];
		from: string;
		days: number;
		zoom: Zoom;
		today: string;
		/** Bumped to scroll to `focus` again. */
		jump: number;
		/** The day the view is at: today, stepped to, or the milestone jumped to. */
		focus: string;
		by: Grouping;
		milestones: TimelineMilestone[];
		selected: string | null;
		collapsed: Record<string, boolean>;
		onselect: (taskID: string) => void;
	} = $props();

	const ROW = 44;
	const px = $derived(DAY_PX[zoom]);
	const width = $derived(days * px);
	const marks = $derived(ticks(zoom, from, days));
	type Line = { key: string; group: Group } | { key: string; row: TimelineRow; bar: Bar | null; rest: Bar | null };
	const lines = $derived<Line[]>(
		groups.flatMap((group) => [
			{ key: group.id, group },
			...(collapsed[group.id] ? [] : group.rows.map((row) => ({ key: `${group.id}:${row.taskID}`, row, bar: barOf(row, from, days, today), rest: restOf(row, from, days, today) })))
		])
	);
	const todayX = $derived(dayDiff(from, today) * px);
	const x = (bar: Bar) => bar.offset * px;
	/** A point is a dot in the middle of its day; a bar covers its days, but stays wide enough to tap. */
	const w = (bar: Bar) => (bar.kind === 'point' ? 16 : Math.max(8, bar.length * px - 2));
	const left = (bar: Bar) => (bar.kind === 'point' ? x(bar) + px / 2 - 8 : x(bar) + 1);

	/** End of the prerequisite to the start of the dependent card; only between cards that are on the chart. */
	const arrows = $derived.by(() => {
		const at = new Map(lines.flatMap((l, i) => ('row' in l && l.bar ? [[l.row.taskID, { i, bar: l.bar, row: l.row }] as const] : [])));
		return edges.flatMap((edge) => {
			const a = at.get(edge.prerequisiteID), b = at.get(edge.taskID);
			if (!a || !b) return [];
			const x1 = left(a.bar) + w(a.bar), y1 = a.i * ROW + ROW / 2;
			const x2 = left(b.bar), y2 = b.i * ROW + ROW / 2;
			// Room between the two: straight across. Otherwise back along the gap between the rows.
			const d = x2 - x1 >= 16 ? `M${x1} ${y1}H${x1 + 8}V${y2}H${x2 - 1}` : `M${x1} ${y1}H${x1 + 8}V${y2 - (y2 > y1 ? 1 : -1) * (ROW / 2)}H${x2 - 8}V${y2}H${x2 - 1}`;
			const late = b.row.conflicts.some((c) => c.kind === 'prerequisite_later' && c.prerequisiteID === edge.prerequisiteID);
			return [{ key: `${edge.prerequisiteID}>${edge.taskID}`, d, late, x2, y2 }];
		});
	});

	let scroller = $state<HTMLElement | null>(null);
	// Shows the day asked for at the start of the view: on the first draw, on another window and on "Heute". Only the
	// loaded window counts, so `focus` is read when `from` arrives.
	$effect(() => {
		void jump;
		void from;
		void zoom;
		const el = scroller;
		if (!el) return;
		untrack(() => {
			const start = chartStart(zoom, from, days, focus);
			void tick().then(() => (el.scrollLeft = start * px));
		});
	});
	const title = (group: Group) => (group.due ? `${group.title} · ${shortDay(group.due)}` : group.title);
</script>

<div class="surface-module flex min-w-0 overflow-hidden rounded-2xl" data-testid="timeline-chart">
	<div class="w-44 shrink-0 border-r lg:w-56">
		<div class="text-muted-foreground flex h-9 items-center border-b px-3 text-xs">{t('timeline.card')}</div>
		{#each lines as line (line.key)}
			{#if 'group' in line}
				<div class="bg-muted flex items-center border-b px-1" style:height="{ROW}px">
					<Button
						variant="ghost"
						class="h-10 w-full justify-start px-1.5 font-semibold"
						aria-expanded={!collapsed[line.group.id]}
						title={title(line.group)}
						data-testid="timeline-group"
						onclick={() => (collapsed[line.group.id] = !collapsed[line.group.id])}
					>
						{#if collapsed[line.group.id]}<ChevronRight aria-hidden="true" />{:else}<ChevronDown aria-hidden="true" />{/if}
						<span class="truncate">{title(line.group)}</span>
					</Button>
				</div>
			{:else}
				{@const note = shortConflictText(line.row)}
				{@const extra = extraMilestones(by, line.row, milestones)}
				<div class={['flex items-center border-b px-1', selected === line.row.taskID && 'bg-accent']} style:height="{ROW}px">
					<Button
						variant="ghost"
						class="h-11 w-full justify-start px-2 text-left font-normal whitespace-normal"
						aria-label={[rowText(line.row), ...extra].join(', ')}
						aria-current={selected === line.row.taskID || undefined}
						title={line.row.title}
						data-testid="timeline-row"
						onclick={() => onselect(line.row.taskID)}
					>
							{@const status = isLate(line.row) ? '' : statusText(line.row, today)}
							<span class="min-w-0 flex-1 leading-[1.125rem]">
								<span class="block truncate">{line.row.title}</span>
								<span class="flex items-center gap-1.5 text-xs">
									{#if status}<span class="text-muted-foreground shrink-0">{status}</span>{/if}
									{#if note}
										<span class={['flex shrink-0 items-center gap-1', isLate(line.row) ? 'text-destructive font-semibold' : 'text-muted-foreground']}>
											{#if isLate(line.row)}<TriangleAlert class="size-3" aria-hidden="true" />{/if}{note}
										</span>
									{/if}
									{#if extra.length}<span class="text-muted-foreground min-w-0 truncate">◆ {extra.join(', ')}</span>{/if}
								</span>
							</span>
					</Button>
				</div>
			{/if}
		{/each}
	</div>

	<!-- svelte-ignore a11y_no_noninteractive_tabindex (the axis scrolls sideways with the arrow keys) -->
	<div bind:this={scroller} class="min-w-0 flex-1 overflow-x-auto" tabindex="0" role="region" aria-label={t('timeline.axis')} data-testid="timeline-scroll">
		<div class="relative" style:width="{width}px">
			<div class="relative h-9 border-b" aria-hidden="true">
				{#each marks as m (m.offset)}
					<span class="text-muted-foreground absolute top-0 flex h-full items-center border-l pl-1.5 text-xs whitespace-nowrap" style:left="{m.offset * px}px">{m.label}</span>
				{/each}
			</div>
			<div class="relative" style:height="{lines.length * ROW}px">
				{#each marks as m (m.offset)}
					<i class="border-border/60 absolute inset-y-0 border-l" style:left="{m.offset * px}px" aria-hidden="true"></i>
				{/each}
				{#if todayX >= 0 && todayX < width}
					<i class="bg-destructive absolute inset-y-0 w-0.5" style:left="{todayX + px / 2}px" data-testid="timeline-today-line" aria-hidden="true"></i>
				{/if}
				<svg class="pointer-events-none absolute inset-0" {width} height={lines.length * ROW} aria-hidden="true">
					{#each arrows as a (a.key)}
						<g class={a.late ? 'text-destructive' : 'text-muted-foreground'} data-testid="timeline-arrow" data-late={a.late || undefined}>
							<path d={a.d} fill="none" stroke="currentColor" stroke-width="1.5" />
							<path d="M{a.x2} {a.y2}l-6 -4v8z" fill="currentColor" />
						</g>
					{/each}
				</svg>
				{#each lines as line, i (line.key)}
					<div class={['absolute inset-x-0 border-b', 'group' in line && 'bg-muted/60', 'row' in line && selected === line.row.taskID && 'bg-accent/60']} style:top="{i * ROW}px" style:height="{ROW}px">
						{#if 'group' in line}
							{#each line.group.marks as mark, n (mark.id)}
								{#if by === 'project'}
									<!-- Grouped by project no heading names the milestone: its name stands beside the diamond, up to the next one. -->
									{@const next = line.group.marks[n + 1]}
									<span
										class="absolute top-1/2 -translate-y-1/2 truncate text-xs font-semibold"
										style:left="{dayDiff(from, mark.day) * px + px / 2 + 12}px"
										style:max-width="{next ? Math.max(0, dayDiff(mark.day, next.day) * px - 24) : 160}px"
										data-testid="timeline-milestone-name">{mark.title}</span>
								{/if}
								<i
									class="bg-foreground absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rotate-45"
									style:left="{dayDiff(from, mark.day) * px + px / 2}px"
									title="{mark.title} · {shortDay(mark.day)}"
									data-testid="timeline-milestone"
								></i>
							{/each}
						{:else}
							{#if line.rest}
								<i
									class={['border-muted-foreground absolute top-1/2 h-5 -translate-y-1/2 border-[1.5px]', !line.rest.cutStart && 'rounded-r-md border-l-0']}
									style:left="{line.rest.offset * px}px"
									style:width="{Math.max(4, line.rest.length * px - 1)}px"
									data-testid="timeline-rest"
									aria-hidden="true"
								></i>
							{/if}
							{#if line.bar}
								{@const bar = line.bar}
								{@const late = isLate(line.row)}
								{@const state = stateOf(line.row)}
								{@const share = state === 'done' || bar.kind === 'point' ? null : progressOf(line.row)}
								<!-- The name in the left column is the control for keyboard and screen reader; the bar is the same target for the pointer. -->
								<Button
									variant="ghost"
									class={[
										'absolute top-1/2 h-5 -translate-y-1/2 justify-start overflow-hidden rounded-md p-0',
										barTone(state, late, share),
										bar.kind === 'point' && 'size-4 rounded-[0.5rem]',
										bar.kind === 'open' && 'rounded-r-none border-r-0 [mask-image:linear-gradient(to_right,black_40%,transparent)]'
									]}
									style="left: {left(bar)}px; width: {w(bar)}px"
									tabindex={-1}
									aria-hidden="true"
									data-testid="timeline-bar"
									data-kind={bar.kind}
									data-state={state}
									data-task={line.row.taskID}
									data-late={late || undefined}
									onclick={() => onselect(line.row.taskID)}
								>
									{#if share !== null}
										<span class={['absolute inset-y-0 left-0', shareTone(late)]} style:width="{share}%" data-testid="timeline-progress"></span>
									{/if}
									{#if state === 'done' && bar.kind !== 'point' && w(bar) >= 18}
										<Check class="text-background absolute top-1/2 right-0.5 size-3.5 -translate-y-1/2" aria-hidden="true" />
									{/if}
								</Button>
							{/if}
						{/if}
					</div>
				{/each}
			</div>
		</div>
	</div>
</div>

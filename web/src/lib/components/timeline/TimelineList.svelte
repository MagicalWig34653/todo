<script lang="ts">
	import { t } from '#lib/i18n/index.js';
	import { barOf, dayDiff, extraMilestones, isLate, shareOf, restOf, shortDay, stateOf, addDays, type Group, type Grouping, type TimelineMilestone, type Zoom } from '#lib/timeline.js';
	import { conflictText, rowText, statusText } from './text.js';
	import { barTone, shareTone } from './bars.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import Check from '@lucide/svelte/icons/check';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';

	/** Phone, upright: a grouped list, every card with a small bar on one shared axis. Swiping moves by a week; no dragging. */
	let {
		groups,
		from,
		days,
		zoom,
		today,
		names,
		by,
		milestones,
		collapsed,
		onselect,
		onstep
	}: {
		groups: Group[];
		from: string;
		days: number;
		zoom: Zoom;
		today: string;
		names: Record<string, string>;
		by: Grouping;
		milestones: TimelineMilestone[];
		collapsed: Record<string, boolean>;
		onselect: (taskID: string) => void;
		onstep: (dir: 1 | -1) => void;
	} = $props();

	const pct = (n: number) => `${(n / days) * 100}%`;
	const todayOffset = $derived(dayDiff(from, today));
	/** Up to four dates across the axis, each at the very place of its day. */
	const labels = $derived([0, 1, 2, 3].map((i) => i * Math.ceil(days / 4)).map((offset) => ({ offset, text: shortDay(addDays(from, offset)) })));

	let startX = 0, startY = 0;
	function touchstart(e: TouchEvent) {
		startX = e.touches[0].clientX;
		startY = e.touches[0].clientY;
	}
	function touchend(e: TouchEvent) {
		const dx = e.changedTouches[0].clientX - startX;
		const dy = e.changedTouches[0].clientY - startY;
		if (Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(dy)) onstep(dx < 0 ? 1 : -1);
	}
</script>

<!-- Week lines at the dates of the axis, behind the bars and the milestones. -->
{#snippet gridLines()}
	{#each labels.slice(1) as label (label.offset)}
		{#if label.offset < days}<span class="border-border absolute -inset-y-1 border-l" style:left={pct(label.offset)} data-testid="timeline-week-line" aria-hidden="true"></span>{/if}
	{/each}
{/snippet}

<div data-testid="timeline-list" role="group" aria-label={t('area.timeline')} ontouchstart={touchstart} ontouchend={touchend} data-zoom={zoom}>
	<!-- The axis stays at the top while the list scrolls under it. -->
	<div class="bg-background sticky top-0 z-10 border-b pt-1 pb-1" data-testid="timeline-axis">
		<div class="text-muted-foreground mx-3 font-mono text-xs" aria-hidden="true">
			<div class="relative h-4">
				{#each labels as label (label.offset)}<span class="absolute" style:left={pct(label.offset)}>{label.text}</span>{/each}
			</div>
		</div>
		<p class="text-muted-foreground px-3 text-xs">{t('timeline.swipe')}</p>
	</div>
	{#each groups as group (group.id)}
		<section>
			<h3 class="mt-3">
				<Button
					variant="ghost"
					class="h-auto min-h-11 w-full justify-start text-left font-semibold whitespace-normal"
					aria-expanded={!collapsed[group.id]}
					data-testid="timeline-group"
					onclick={() => (collapsed[group.id] = !collapsed[group.id])}
				>
					{#if collapsed[group.id]}<ChevronRight aria-hidden="true" />{:else}<ChevronDown aria-hidden="true" />{/if}
					<span class="min-w-0 [overflow-wrap:anywhere]">{group.due ? `${group.title} · ${shortDay(group.due)}` : group.title}</span>
				</Button>
			</h3>
			{#if !collapsed[group.id]}
				{#if by === 'project'}
					{#each group.marks as mark (mark.id)}
						<p class="text-muted-foreground flex items-center gap-2 px-3 py-1 text-xs" data-testid="timeline-milestone-name">
							<i class="bg-foreground size-2 shrink-0 rotate-45" aria-hidden="true"></i>
							<span class="min-w-0 [overflow-wrap:anywhere]">{mark.title} · {shortDay(mark.day)}</span>
						</p>
					{/each}
				{/if}
				{@const marks = group.marks.map((mark) => ({ ...mark, offset: dayDiff(from, mark.day) })).filter((mark) => mark.offset >= 0 && mark.offset < days)}
				{#if marks.length}
					<!-- The milestones on the shared axis, each at its day; the heading or the line above names them. -->
					<div class="relative mx-3 h-4" aria-hidden="true">
						{@render gridLines()}
						{#each marks as mark (mark.id)}
							<i class="bg-foreground absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rotate-45" style:left={pct(mark.offset + 0.5)} data-testid="timeline-milestone"></i>
						{/each}
						{#if todayOffset >= 0 && todayOffset < days}<span class="bg-destructive absolute -inset-y-1 w-0.5" style:left={pct(todayOffset + 0.5)}></span>{/if}
					</div>
				{/if}
				<ul>
					{#each group.rows as row (row.taskID)}
						{@const bar = barOf(row, from, days, today)}
							{@const rest = restOf(row, from, days, today)}
							{@const state = stateOf(row)}
							{@const status = statusText(row, today)}
							{@const share = bar?.kind === 'point' ? null : shareOf(row)}
						{@const late = isLate(row)}
						{@const note = conflictText(row)}
						{@const extra = extraMilestones(by, row, milestones)}
						<li>
							<Button variant="ghost" class="h-auto min-h-11 w-full flex-col items-stretch gap-1 px-3 py-2 text-left font-normal whitespace-normal" aria-label={[rowText(row), ...extra].join(', ')} data-testid="timeline-row" onclick={() => onselect(row.taskID)}>
								<span class="flex items-start justify-between gap-3">
									<span class="min-w-0 font-semibold [overflow-wrap:anywhere]">{row.title}</span>
									{#if status && !late}<span class="text-muted-foreground shrink-0 text-xs">{status}</span>{/if}
								</span>
								{#if note}
									<span class={['flex items-center gap-1 text-xs', late ? 'text-destructive font-semibold' : 'text-muted-foreground']}>
										{#if late}<TriangleAlert class="size-3.5 shrink-0" aria-hidden="true" />{/if}<span>{note}</span>
									</span>
								{/if}
								{#if extra.length && by === 'milestone'}
									<span class="flex flex-wrap gap-1">{#each extra as title (title)}<Badge variant="outline" class="whitespace-normal">◆ {title}</Badge>{/each}</span>
								{/if}
									<span class="relative block h-4 w-full">
										{@render gridLines()}
										{#if rest}
											<span
												class={['border-muted-foreground absolute inset-y-0 border-[1.5px]', !rest.cutStart && 'rounded-r-md border-l-0']}
												style:left={pct(rest.offset)}
												style:width={pct(rest.length)}
												data-testid="timeline-rest"
											></span>
										{/if}
										{#if bar}
											<span
												class={[
													'absolute inset-y-0 min-w-2 overflow-hidden rounded-md',
													barTone(state, late, share),
													bar.kind === 'point' && 'size-4 rounded-full',
													bar.kind === 'open' && '[mask-image:linear-gradient(to_right,black_40%,transparent)]'
												]}
												style:left={pct(bar.offset)}
												style:width={bar.kind === 'point' ? undefined : pct(bar.length)}
												data-testid="timeline-bar"
												data-kind={bar.kind}
												data-state={state}
												data-late={late || undefined}
											>
												{#if share !== null}<span class={['absolute inset-y-0 left-0', shareTone(late)]} style:width="{share}%"></span>{/if}
												{#if state === 'done' && bar.kind !== 'point' && bar.length / days >= 0.06}
													<Check class="text-background absolute top-1/2 right-0.5 size-3.5 -translate-y-1/2" aria-hidden="true" />
												{/if}
											</span>
										{/if}
									{#if todayOffset >= 0 && todayOffset < days}<span class="bg-destructive absolute -inset-y-1 w-0.5" style:left={pct(todayOffset + 0.5)} data-testid="timeline-today-line"></span>{/if}
								</span>
								<span class="sr-only">{names[row.projectID] ?? ''}</span>
							</Button>
						</li>
					{/each}
				</ul>
			{/if}
		</section>
	{/each}
</div>

<script lang="ts">
	import { t, type MessageKey } from '#lib/i18n/index.js';
	import { TASK_SEGMENTS, type TaskSegment } from '#lib/areas.js';
	import { workspace } from '#lib/workspace.svelte.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Card } from '#lib/components/ui/card/index.js';
	import { Segmented } from '#lib/components/ui/segmented/index.js';
	import PageHeader from './app/PageHeader.svelte';
	import PlanningView from './PlanningView.svelte';
	import InboxView from './InboxView.svelte';

	/**
	 * Area "Aufgaben" (UX concept §2, step 3): segments Heute · Anstehend · Als Nächstes · Eingang and the display
	 * Liste | Kalender. Each choice has its own address (`/tasks`, `/tasks/upcoming`, … `/tasks/calendar`).
	 */
	type Mode = TaskSegment | 'calendar';
	let { mode, onmode }: { mode: Mode; onmode: (m: Mode) => void } = $props();

	/** Last list segment, so "Liste" returns to it after the calendar. */
	let lastSegment = $state<TaskSegment>('today');
	$effect(() => {
		if (mode !== 'calendar') lastSegment = mode;
	});
	const count = (s: TaskSegment) => (s === 'today' ? workspace.todayCount : s === 'inbox' ? workspace.inboxCount : 0);

	let tabs = $state<(HTMLElement | null)[]>(TASK_SEGMENTS.map(() => null));
	/** Arrow keys move between the segments (tab pattern); Home/End jump to the ends. */
	function onkey(e: KeyboardEvent, i: number) {
		const n = TASK_SEGMENTS.length;
		const next = e.key === 'ArrowRight' ? (i + 1) % n : e.key === 'ArrowLeft' ? (i - 1 + n) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1;
		if (next < 0) return;
		e.preventDefault();
		onmode(TASK_SEGMENTS[next]);
		tabs[next]?.focus();
	}
</script>

<!-- The lists share the column of the project view; the calendar takes the full width. -->
<section class={['flex flex-col gap-3', mode !== 'calendar' && 'mx-auto w-full max-w-3xl']} data-testid="tasks-view">
	<PageHeader title={t('tasks.title')} testid="view-heading">
		{#snippet actions()}
			<Segmented
				label={t('tasks.display')}
				options={[{ value: 'list', label: t('tasks.list') }, { value: 'calendar', label: t('tasks.calendar') }]}
				value={mode === 'calendar' ? 'calendar' : 'list'}
				onchange={(d) => onmode(d === 'calendar' ? 'calendar' : lastSegment)}
			/>
		{/snippet}
	</PageHeader>

	{#if mode !== 'calendar'}
		<!-- Keys in a well: a tab list with counters. Scrolls sideways on narrow phones instead of wrapping. -->
		<div class="-mx-4 overflow-x-auto px-4 pb-1 menu:mx-0 menu:px-0">
			<div class="surface-well inline-flex gap-1 rounded-2xl p-[5px]" role="tablist" aria-label={t('tasks.segments')}>
				{#each TASK_SEGMENTS as s, i (s)}
					{@const on = mode === s}
					<!-- Narrower on the phone, so all four segments with counters fit into 390 px. -->
					<Button
						bind:ref={tabs[i]}
						variant={on ? 'outline' : 'ghost'}
						class="h-11 gap-1 rounded-[0.6875rem] px-2 max-[359px]:px-1 max-[359px]:text-xs menu:h-[38px] text-[13px] menu:gap-1.5 menu:px-3.5 menu:text-sm"
						role="tab"
						id="tasks-tab-{s}"
						aria-selected={on}
						aria-controls="tasks-panel"
						tabindex={on ? 0 : -1}
						data-testid="tasks-segment-{s}"
						onclick={() => onmode(s)}
						onkeydown={(e: KeyboardEvent) => onkey(e, i)}
					>
						{t(`nav.${s}` as MessageKey)}
						{#if count(s) > 0}<span class="text-muted-foreground font-mono text-xs font-normal" data-tabular data-testid="tasks-count-{s}">{count(s)}</span>{/if}
					</Button>
				{/each}
			</div>
		</div>
		<div id="tasks-panel" role="tabpanel" aria-labelledby="tasks-tab-{mode}">
			{#if mode === 'inbox'}<InboxView />{:else}<PlanningView {mode} oninbox={() => { onmode('inbox'); tabs[TASK_SEGMENTS.indexOf('inbox')]?.focus(); }} />{/if}
		</div>
	{:else}
		{#await import('./CalendarView.svelte')}
			<div class="skeleton-wait flex flex-col gap-3" role="status" aria-busy="true" aria-label={t('common.loading')} data-testid="view-loading">
				<Card loading aria-hidden="true" class="h-24" />
			</div>
		{:then m}<m.default />{/await}
	{/if}
</section>

<script lang="ts">
	import { t, type MessageKey } from '#lib/i18n/index.js';
	import { TASK_SEGMENTS, type TaskSegment } from '#lib/areas.js';
	import { workspace } from '#lib/workspace.svelte.js';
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

	let tabs: HTMLButtonElement[] = $state([]);
	/** Arrow keys move between the segments (tab pattern); Home/End jump to the ends. */
	function onkey(e: KeyboardEvent, i: number) {
		const n = TASK_SEGMENTS.length;
		const next = e.key === 'ArrowRight' ? (i + 1) % n : e.key === 'ArrowLeft' ? (i - 1 + n) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1;
		if (next < 0) return;
		e.preventDefault();
		onmode(TASK_SEGMENTS[next]);
		tabs[next]?.focus();
	}
	const seg = 'inline-flex min-h-9 items-center gap-1.5 rounded-md px-3 text-sm font-medium whitespace-nowrap transition-colors';
	/** Narrower on the phone, so all four segments with counters fit into 390 px without scrolling. */
	const segTab = 'inline-flex min-h-9 items-center gap-1 rounded-md px-2 text-[13px] font-medium whitespace-nowrap transition-colors menu:gap-1.5 menu:px-3 menu:text-sm';
</script>

<!-- The lists share the column of the project view; the calendar takes the full width. -->
<section class={['flex flex-col gap-3', mode !== 'calendar' && 'mx-auto w-full max-w-3xl']} data-testid="tasks-view">
	<PageHeader title={t('tasks.title')} testid="view-heading">
		{#snippet actions()}
			<div class="bg-muted inline-flex rounded-lg p-0.5" role="group" aria-label={t('tasks.display')}>
				{#each [['list', 'tasks.list'], ['calendar', 'tasks.calendar']] as const as [d, label] (d)}
					{@const on = (d === 'calendar') === (mode === 'calendar')}
					<button
						type="button"
						aria-pressed={on}
						class={[seg, on ? 'bg-background shadow-card' : 'text-muted-foreground hover:text-foreground']}
						data-testid="tasks-display-{d}"
						onclick={() => onmode(d === 'calendar' ? 'calendar' : lastSegment)}
					>{t(label)}</button>
				{/each}
			</div>
		{/snippet}
	</PageHeader>

	{#if mode !== 'calendar'}
		<!-- Scrolls sideways on narrow phones instead of wrapping. -->
		<div class="-mx-4 overflow-x-auto px-4 menu:mx-0 menu:px-0">
			<div class="bg-muted inline-flex rounded-lg p-0.5" role="tablist" aria-label={t('tasks.segments')}>
				{#each TASK_SEGMENTS as s, i (s)}
					{@const on = mode === s}
					<button
						bind:this={tabs[i]}
						type="button"
						role="tab"
						id="tasks-tab-{s}"
						aria-selected={on}
						aria-controls="tasks-panel"
						tabindex={on ? 0 : -1}
						class={[segTab, on ? 'bg-background shadow-card' : 'text-muted-foreground hover:text-foreground']}
						data-testid="tasks-segment-{s}"
						onclick={() => onmode(s)}
						onkeydown={(e) => onkey(e, i)}
					>
						{t(`nav.${s}` as MessageKey)}
						{#if count(s) > 0}<span class="text-muted-foreground text-xs font-normal" data-tabular data-testid="tasks-count-{s}">{count(s)}</span>{/if}
					</button>
				{/each}
			</div>
		</div>
		<div id="tasks-panel" role="tabpanel" aria-labelledby="tasks-tab-{mode}">
			{#if mode === 'inbox'}<InboxView />{:else}<PlanningView {mode} oninbox={() => { onmode('inbox'); tabs[TASK_SEGMENTS.indexOf('inbox')]?.focus(); }} />{/if}
		</div>
	{:else}
		{#await import('./CalendarView.svelte')}
			<div class="skeleton-wait flex flex-col gap-3" role="status" aria-busy="true" aria-label={t('common.loading')} data-testid="view-loading">
				<div class="bg-muted h-24 motion-safe:animate-pulse rounded-xl"></div>
			</div>
		{:then m}<m.default />{/await}
	{/if}
</section>

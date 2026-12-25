<script lang="ts">
	import { t, type MessageKey } from '#lib/i18n/index.js';
	import { TASK_SEGMENTS, type TaskSegment } from '#lib/areas.js';
	import { workspace } from '#lib/workspace.svelte.js';
	import { Card } from '#lib/components/ui/card/index.js';
	import { Tabs } from '#lib/components/ui/tabs/index.js';
	import { Segmented } from '#lib/components/ui/segmented/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import PageHeader from './app/PageHeader.svelte';
	import PlanningView from './PlanningView.svelte';
	import InboxView from './InboxView.svelte';

	/**
	 * Area "Aufgaben" (UX concept §2, step 3): segments Heute · Anstehend · Als Nächstes · Eingang and the display
	 * Liste | Kalender. Each choice has its own address (`/tasks`, `/tasks/upcoming`, … `/tasks/calendar`).
	 */
	type Mode = TaskSegment | 'calendar';
	let { mode, onmode }: { mode: Mode; onmode: (m: Mode | 'trash') => void } = $props();

	/** Last list segment, so "Liste" returns to it after the calendar. */
	let lastSegment = $state<TaskSegment>('today');
	$effect(() => {
		if (mode !== 'calendar') lastSegment = mode;
	});
	const count = (s: TaskSegment) => (s === 'today' ? workspace.todayCount : s === 'inbox' ? workspace.inboxCount : 0);

	let segments = $state<{ focus: (value: (typeof TASK_SEGMENTS)[number]) => void }>();
	/** Arrow keys move between the segments (tab pattern); Home/End jump to the ends. */
</script>

<!-- The lists share the column of the project view; the calendar takes the full width. -->
<section class={['flex flex-col gap-3', mode !== 'calendar' && 'w-full max-w-4xl']} data-testid="tasks-view">
	<PageHeader title={t('tasks.title')} testid="view-heading">
		{#snippet actions()}
			<Button variant="ghost" size="sm" data-testid="tasks-trash" onclick={() => onmode('trash')}><Trash2 class="size-4" aria-hidden="true" />{t('trash.title')}</Button>
			<Segmented
				label={t('tasks.display')}
				options={[{ value: 'list', label: t('tasks.list') }, { value: 'calendar', label: t('tasks.calendar') }]}
				value={mode === 'calendar' ? 'calendar' : 'list'}
				onchange={(d) => onmode(d === 'calendar' ? 'calendar' : lastSegment)}
			/>
		{/snippet}
	</PageHeader>

	{#if mode !== 'calendar'}
		<!-- Keys in a well: a tab list with counters. A second row when large text makes them too wide, so every tab stays visible. -->
		<div class="-mx-4 overflow-x-auto px-4 pb-1 menu:mx-0 menu:px-0">
			<Tabs
				bind:this={segments}
				items={TASK_SEGMENTS.map((value) => ({ value, label: t(`nav.${value}` as MessageKey) }))}
				value={mode}
				label={t('tasks.segments')}
				testid="tasks-segment"
				idPrefix="tasks-tab"
				controls="tasks-panel"
				class="inline-flex flex-wrap"
				itemClass="h-11 gap-1 px-2 text-[0.8125rem] max-[359px]:px-1 max-[359px]:text-xs menu:h-[38px] menu:gap-1.5 menu:px-3.5 menu:text-sm"
				onchange={onmode}
			>
				{#snippet extra(s)}
					{#if count(s) > 0}<span class="text-muted-foreground font-mono text-xs font-normal" data-tabular data-testid="tasks-count-{s}">{count(s)}</span>{/if}
				{/snippet}
			</Tabs>
		</div>
		<div id="tasks-panel" role="tabpanel" aria-labelledby="tasks-tab-{mode}">
			{#if mode === 'inbox'}<InboxView />{:else}<PlanningView {mode} oninbox={() => { onmode('inbox'); segments?.focus('inbox'); }} />{/if}
		</div>
	{:else}
		{#await import('./CalendarView.svelte')}
			<div class="skeleton-wait flex flex-col gap-3" role="status" aria-busy="true" aria-label={t('common.loading')} data-testid="view-loading">
				<Card loading aria-hidden="true" class="h-24" />
			</div>
		{:then m}<m.default />{/await}
	{/if}
</section>

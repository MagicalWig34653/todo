<script lang="ts">
	import { t, type MessageKey } from '#lib/i18n/index.js';
	import { TASK_SEGMENTS, type TaskSegment } from '#lib/areas.js';
	import { workspace } from '#lib/workspace.svelte.js';
	import { Card } from '#lib/components/ui/card/index.js';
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
		<!-- Two keys per row where the four do not fit side by side (phone). -->
		<div class="@container pb-1">
			<Segmented
				bind:this={segments}
				wrap
				class="@max-[30rem]:w-full"
				options={TASK_SEGMENTS.map((value) => ({ value, label: t(`nav.${value}` as MessageKey), name: count(value) > 0 ? `${t(`nav.${value}` as MessageKey)} ${count(value)}` : undefined, testid: `tasks-segment-${value}` }))}
				value={mode}
				label={t('tasks.segments')}
				tabs={{ idPrefix: 'tasks-tab', controls: 'tasks-panel', testid: 'tasks-segments' }}
				onchange={onmode}
			>
				{#snippet extra(s)}
					{#if count(s) > 0}<span class="text-muted-foreground in-aria-selected:text-text-2 ml-1.5 font-mono text-xs font-normal" data-tabular data-testid="tasks-count-{s}">{count(s)}</span>{/if}
				{/snippet}
			</Segmented>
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

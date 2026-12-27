<script lang="ts">
	import type { TaskStatus } from '#lib/api.js';
	import { t, type MessageKey } from '#lib/i18n/index.js';
	import { formatWhen, isOverdue } from '#lib/planning.js';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import Flag from '@lucide/svelte/icons/flag';
	import Clock from '@lucide/svelte/icons/clock';
	import CalendarDays from '@lucide/svelte/icons/calendar-days';
	import Repeat from '@lucide/svelte/icons/repeat';
	import Bell from '@lucide/svelte/icons/bell';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';

	/** Structural: works for `PlanningTask` entries and for task-list entries with a planning summary. */
	interface Chips {
		priority: number;
		dueAt?: string | null;
		plannedAt?: string | null;
		hasRecurrence?: boolean;
		reminderCount?: number;
	}
	let { pt, status }: { pt: Chips; status: TaskStatus } = $props();
	const done = $derived(status === 'done');
</script>

{#if pt.priority > 0}
	<Badge variant={pt.priority === 3 ? 'destructive' : pt.priority === 2 ? 'warning' : 'chip'} data-testid="chip-priority">
		<Flag aria-hidden="true" />{t(`planning.priority.${pt.priority}` as MessageKey)}
	</Badge>
{/if}
{#if pt.dueAt}
	{@const late = isOverdue(pt.dueAt, done)}
	<!-- Late differs in symbol and word of the tooltip, not only in red. -->
	<Badge variant="chip" class={late ? 'h-auto max-w-full whitespace-normal text-destructive' : 'h-auto max-w-full whitespace-normal'} data-testid="chip-due" title={late ? t('planning.overdue') : t('planning.due')}>
		{#if late}<TriangleAlert aria-hidden="true" /><span class="sr-only">{t('planning.overdue')}: </span>{:else}<Clock aria-hidden="true" />{/if}{t('planning.due')} {formatWhen(pt.dueAt)}
	</Badge>
{/if}
{#if pt.plannedAt}
	<Badge variant="chip" data-testid="chip-planned"><CalendarDays aria-hidden="true" />{t('planning.planned')} {formatWhen(pt.plannedAt)}</Badge>
{/if}
{#if pt.hasRecurrence}
	<Badge variant="chip" data-testid="chip-recurrence"><Repeat aria-hidden="true" />{t('planning.chip.recurrence')}</Badge>
{/if}
{#if pt.reminderCount}
	<Badge variant="chip" data-testid="chip-reminders"><Bell aria-hidden="true" />{t('planning.chip.reminders', { count: pt.reminderCount })}</Badge>
{/if}

<script lang="ts">
	import type { QueueEntry, SharedQueueEntry } from '#lib/api.js';
	import { cardDetail } from '#lib/cardDetail.svelte.js';
	import { t } from '#lib/i18n/index.js';
	import { deadlineInfo } from '#lib/seats.js';
	import { cardShortID, priorityText, type QueueActionInfo, queueReasonText, queueTypeText } from '#lib/seatsQueue.js';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import ProjectMark from '../now/ProjectMark.svelte';
	import CalendarClock from '@lucide/svelte/icons/calendar-clock';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
	import Star from '@lucide/svelte/icons/star';
	import Cpu from '@lucide/svelte/icons/cpu';
	import Play from '@lucide/svelte/icons/play';
	import ArrowUpToLine from '@lucide/svelte/icons/arrow-up-to-line';
	import GripVertical from '@lucide/svelte/icons/grip-vertical';
	import MessageCircleQuestion from '@lucide/svelte/icons/message-circle-question';
	import FlaskConical from '@lucide/svelte/icons/flask-conical';
	import EyeOff from '@lucide/svelte/icons/eye-off';

	/**
	 * One queue entry as a tile (Lino's choice A "Rangliste", card 15E7AF83): big number, card ID as link with the title below, project,
	 * deadline, priority (priority 1 highlighted with star and word), planned model, reason in plain text, and the button that does what
	 * dropping on the instant slot does. `owner` set = member view (no model, no Brain text, no button). `ref` follows the server clock.
	 */
	let {
		entry,
		number = null,
		ref,
		action = null,
		busy = false,
		owner = '',
		onaction,
		ondragstart,
		ondragend
	}: {
		entry: QueueEntry | SharedQueueEntry;
		number?: number | null;
		ref: Date;
		action?: QueueActionInfo | null;
		busy?: boolean;
		owner?: string;
		onaction?: (a: QueueActionInfo) => void;
		ondragstart?: (e: DragEvent) => void;
		ondragend?: () => void;
	} = $props();

	const own = $derived<QueueEntry | null>('id' in entry ? entry : null);
	const other = $derived('otherProject' in entry && entry.otherProject);
	const shortID = $derived(cardShortID(entry.taskID));
	const title = $derived(entry.card?.trim() || (other ? t('seats.otherProject') : t('seats.queue.withoutCard')));
	const due = $derived(deadlineInfo(entry, ref));
	const prio = $derived(priorityText(entry.priority, own?.priorityLabel));
	const first = $derived(entry.priority === 1);
	const stuck = $derived(entry.type === 'wartet' || entry.type === 'rechenlauf');
	const reason = $derived(queueReasonText(entry, number, owner || undefined));
	/** A stuck tile repeats no fixed sentence under its badge; only the Brain's own reason is shown there. */
	const showReason = $derived(stuck ? !!own?.reason?.trim() : !other);
	const stuckBadge = $derived(entry.type === 'wartet' && owner ? t('seats.queue.type.wartetOn', { owner }) : queueTypeText(entry.type));
	const canDrag = $derived(!!action && !!ondragstart);
	const chip = 'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium';
</script>

<li
	class={[
		'bg-card shadow-card relative flex min-w-0 gap-3 rounded-xl border p-3.5',
		first && 'border-ui-accent border-l-4'
	]}
	data-testid="queue-tile"
	data-entry={own?.id}
	data-number={number ?? undefined}
	data-type={entry.type}
	data-priority={entry.priority ?? undefined}
	draggable={canDrag ? 'true' : undefined}
	ondragstart={canDrag ? ondragstart : undefined}
	ondragend={canDrag ? ondragend : undefined}
>
	{#if number !== null}
		<span
			class={[
				'flex size-8 shrink-0 items-center justify-center rounded-full text-base font-bold tabular-nums',
				first ? 'bg-ui-accent text-ui-accent-foreground' : 'bg-foreground text-background'
			]}
			aria-hidden="true"
			data-testid="queue-number">{number}</span
		>
	{:else}
		<span class="bg-muted text-muted-foreground flex size-8 shrink-0 items-center justify-center rounded-full" aria-hidden="true">
			{#if entry.type === 'wartet'}<MessageCircleQuestion class="size-4" />{:else}<FlaskConical class="size-4" />{/if}
		</span>
	{/if}

	<div class="flex min-w-0 flex-1 flex-col gap-1.5">
		<div class="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
			<h4 class="min-w-0 text-base font-semibold">
				<span class="sr-only">{number !== null ? t('seats.queue.number', { number }) : stuckBadge}: </span>
				{#if shortID && entry.taskID}
					<button
						type="button"
						class="text-foreground decoration-ui-accent focus-visible:ring-ui-accent-ink max-menu:-my-2.5 max-menu:min-h-11 inline-flex min-h-6 items-center rounded font-mono tracking-tight underline decoration-2 underline-offset-4 outline-none focus-visible:ring-2"
						aria-label={t('seats.queue.openCard', { id: shortID, title })}
						onclick={() => cardDetail.open({ type: 'task', id: entry.taskID! })}
						data-testid="queue-card-link">{shortID}</button
					>
				{:else}
					<span class={['[overflow-wrap:anywhere]', other && 'text-muted-foreground inline-flex items-center gap-1.5 font-medium']} data-testid="queue-title-only"
						>{#if other}<EyeOff class="size-4 shrink-0" aria-hidden="true" />{/if}{title}</span
					>
				{/if}
			</h4>
			{#if entry.project && !other}
				<span class="text-muted-foreground inline-flex min-w-0 items-center gap-1 text-xs" data-testid="queue-project">
					{#if entry.projectID}<ProjectMark id={entry.projectID} />{/if}<span class="sr-only">{t('seats.project')}: </span><span class="truncate">{entry.project}</span>
				</span>
			{/if}
		</div>
		{#if shortID && entry.taskID}<p class="text-muted-foreground text-sm [overflow-wrap:anywhere]" data-testid="queue-title">{title}</p>{/if}

		<p class="flex flex-wrap items-center gap-1.5 text-xs" data-testid="queue-meta">
			{#if due}
				<span
					class={[chip, due.overdue ? 'border-red-700/40 bg-red-700/10 font-semibold text-red-700 dark:border-red-300/40 dark:bg-red-400/15 dark:text-red-300' : 'text-foreground']}
					data-testid="queue-deadline"
					>{#if due.overdue}<TriangleAlert class="size-3 shrink-0" aria-hidden="true" />{:else}<CalendarClock class="size-3 shrink-0" aria-hidden="true" />{/if}{due.text}</span
				>
			{:else if entry.type === 'folge'}
				<span class={[chip, 'text-muted-foreground']} data-testid="queue-deadline"><CalendarClock class="size-3 shrink-0" aria-hidden="true" />{t('seats.queue.noDeadline')}</span>
			{/if}
			{#if prio}
				<span
					class={[chip, first ? 'bg-ui-accent text-ui-accent-foreground border-ui-accent font-semibold' : entry.priority === 2 ? 'text-foreground' : 'text-muted-foreground border-transparent bg-muted']}
					data-testid="queue-priority">{#if first}<Star class="size-3 shrink-0 fill-current" aria-hidden="true" />{/if}{prio}</span
				>
			{/if}
			{#if own?.model}
				<span class={[chip, 'bg-muted border-transparent']} data-testid="queue-model"><Cpu class="size-3 shrink-0" aria-hidden="true" /><span class="sr-only">{t('seats.queue.model')}: </span>{own.model}</span>
			{/if}
			{#if stuck}<Badge variant="warning" class="text-warning-ink" data-testid="queue-type">{stuckBadge}</Badge>{/if}
		</p>

		{#if showReason}<p class="text-sm [overflow-wrap:anywhere]" data-testid="queue-reason">{reason}</p>{/if}

		{#if action && onaction}
			<div class="mt-0.5">
				<Button
					variant="outline"
					size="sm"
					class="border-ui-accent/60 text-ui-accent-ink max-menu:h-10"
					disabled={busy}
					onclick={() => onaction(action)}
					data-testid="queue-action"
					data-action={action.action}
					aria-label="{action.label}: {shortID ?? title}"
					>{#if action.action === 'startNow'}<Play aria-hidden="true" />{:else}<ArrowUpToLine aria-hidden="true" />{/if}{action.label}</Button
				>
			</div>
		{/if}
	</div>
	{#if canDrag}
		<span class="text-muted-foreground hidden shrink-0 cursor-grab self-start pt-1 [@media(pointer:fine)]:block" title={t('seats.queue.drag')} aria-hidden="true" data-testid="queue-grip"
			><GripVertical class="size-4" /></span
		>
	{/if}
</li>

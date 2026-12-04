<script lang="ts">
	import type { Seat } from '#lib/api.js';
	import { cardDetail } from '#lib/cardDetail.svelte.js';
	import { t } from '#lib/i18n/index.js';
	import { type AnySeat, deadlineInfo, lastSignText, otherProjectHint, seatBlockedText, seatCardRef, seatShowsOtherProject, seatStateInfo, sinceText, seatName } from '#lib/seats.js';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import ProjectMark from '../now/ProjectMark.svelte';
	import CalendarClock from '@lucide/svelte/icons/calendar-clock';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
	import Activity from '@lucide/svelte/icons/activity';
	import CircleCheck from '@lucide/svelte/icons/circle-check';
	import Ban from '@lucide/svelte/icons/ban';
	import Tag from '@lucide/svelte/icons/tag';
	import EyeOff from '@lucide/svelte/icons/eye-off';

	/**
	 * One seat as a tile: busy (project, card, job, since, deadline, life sign), free (clearly empty) or blocked (with reason). `ref` follows the server clock.
	 * A shared seat (ADR 0049) has no job and no tags; busy in a project the reader may not read it says "Anderes Projekt" and who can share it (`owner`).
	 * `level`: heading level of the seat name (one below its group).
	 */
	let { seat, ref, owner = '', level = 4 }: { seat: AnySeat; ref: Date; owner?: string; level?: 4 | 5 } = $props();

	const own = $derived<Seat | null>('otherProject' in seat ? null : seat);
	const other = $derived(seatShowsOtherProject(seat));
	const state = $derived(seatStateInfo(seat.state));
	const card = $derived(seatCardRef(seat));
	const due = $derived(deadlineInfo(seat, ref));
	const since = $derived(sinceText(seat, ref));
	const lastSign = $derived(lastSignText(seat, ref));
	const tags = $derived((own?.tags ?? []).filter((x) => x.trim()));
	// "Anderes Projekt" stays calm: the look of a free seat, no warning colour.
	const box = $derived(
		other ? 'bg-muted/40 border-dashed' : seat.state === 'running' ? 'bg-card shadow-card border-ui-accent/50' : seat.state === 'blocked' ? 'bg-warning-soft border-warning/40' : 'bg-muted/40 border-dashed'
	);
	const pill = $derived(
		other ? 'bg-muted text-muted-foreground' : seat.state === 'running' ? 'bg-ui-accent-soft text-ui-accent-ink' : seat.state === 'blocked' ? 'bg-warning/15 text-warning-ink' : 'bg-muted text-muted-foreground'
	);
	const Icon = $derived(seat.state === 'running' ? Activity : seat.state === 'blocked' ? Ban : CircleCheck);
</script>

<li class={['flex min-w-0 flex-col gap-2 rounded-xl border p-3.5', box]} data-testid="seat-tile" data-seat={seat.id} data-state={seat.state} data-kind={seat.kind} data-other-project={other || undefined}>
	<div class="flex min-w-0 items-center justify-between gap-2">
		<svelte:element this={`h${level}`} class="min-w-0 text-base font-semibold [overflow-wrap:anywhere]" data-testid="seat-name">{seatName(seat)}</svelte:element>
		<Badge class={['shrink-0 text-[13px]', pill]} data-testid="seat-state"><Icon aria-hidden="true" />{state.text}</Badge>
	</div>

	{#if other}
		<div class="flex min-w-0 flex-col gap-1" data-testid="seat-other-project">
			<p class="flex min-w-0 items-center gap-1.5 text-sm font-medium"><EyeOff class="size-4 shrink-0" aria-hidden="true" />{t('seats.otherProject')}</p>
			<p class="text-muted-foreground text-sm [overflow-wrap:anywhere]">{otherProjectHint(owner)}</p>
		</div>
	{:else if seat.state === 'running'}
		{#if seat.project}
			<p class="text-muted-foreground flex min-w-0 items-center gap-1.5 text-xs" data-testid="seat-project">
				{#if seat.projectID}<ProjectMark id={seat.projectID} />{/if}
				<span class="sr-only">{t('seats.project')}: </span><span class="min-w-0 truncate">{seat.project}</span>
			</p>
		{/if}
		{#if seat.card}
			<p class="text-sm font-medium [overflow-wrap:anywhere]" data-testid="seat-card">
				{#if card}
					<button
						type="button"
						class="text-ui-accent-ink focus-visible:ring-ui-accent-ink max-menu:min-h-11 min-h-6 max-w-full rounded text-left underline underline-offset-2 outline-none focus-visible:ring-2"
						onclick={() => cardDetail.open(card)}>{t('seats.openCard', { title: seat.card })}</button
					>
				{:else}
					{t('seats.reportedCard', { title: seat.card })}
					<span class="text-muted-foreground block text-xs font-normal">{t('seats.cardWithoutLink')}</span>
				{/if}
			</p>
		{/if}
		{#if own?.job}<p class="text-muted-foreground text-[13px] [overflow-wrap:anywhere]" data-testid="seat-job"><span class="font-medium">{t('seats.job')}:</span> {own.job}</p>{/if}
		<p class="text-muted-foreground flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs" data-testid="seat-meta">
			{#if since}<span data-testid="seat-since">{since}</span>{/if}
			{#if lastSign}<span data-testid="seat-last-sign">{lastSign}</span>{/if}
			{#if due}
				<span
					class={['inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-medium', due.overdue ? 'border-red-700/40 bg-red-700/10 font-semibold text-red-700 dark:border-red-300/40 dark:bg-red-400/15 dark:text-red-300' : 'text-foreground']}
					data-testid="seat-deadline"
					data-overdue={due.overdue}
				>
					{#if due.overdue}<TriangleAlert class="size-3 shrink-0" aria-hidden="true" />{:else}<CalendarClock class="size-3 shrink-0" aria-hidden="true" />{/if}
					{due.text}
				</span>
			{/if}
		</p>
	{:else if seat.state === 'blocked'}
		<p class="text-sm [overflow-wrap:anywhere]" data-testid="seat-reason">{seatBlockedText(seat)}</p>
	{:else}
		<p class="text-muted-foreground text-sm" data-testid="seat-free-text">{t('seats.freeText')}</p>
	{/if}

	{#if tags.length > 0}
		<ul class="mt-auto flex flex-wrap gap-1.5 pt-0.5" aria-label={t('seats.tags')} data-testid="seat-tags">
			{#each tags as tag, i (tag + i)}<li><Badge variant="outline" data-testid="seat-tag"><Tag aria-hidden="true" />{tag}</Badge></li>{/each}
		</ul>
	{/if}
</li>

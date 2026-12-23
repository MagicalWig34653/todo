<script lang="ts">
	import type { Seat } from '#lib/api.js';
	import { cardDetail } from '#lib/cardDetail.svelte.js';
	import { t } from '#lib/i18n/index.js';
	import { type AnySeat, deadlineInfo, lastSignText, otherProjectHint, seatBlockedText, seatCardRef, seatShowsOtherProject, seatStateInfo, sinceText, seatName } from '#lib/seats.js';
	import { historySteps, seatNow, seatVerdictInfo, visibleTags, waitingForInfo, waitingOpenText, waitingRef } from '#lib/seatsSituation.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Status, type StatusState } from '#lib/components/ui/status/index.js';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import Ban from '@lucide/svelte/icons/ban';
	import ProjectMark from '../now/ProjectMark.svelte';
	import CalendarClock from '@lucide/svelte/icons/calendar-clock';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
	import Tag from '@lucide/svelte/icons/tag';
	import EyeOff from '@lucide/svelte/icons/eye-off';
	import UserRound from '@lucide/svelte/icons/user-round';
	import ArrowRight from '@lucide/svelte/icons/arrow-right';
	import History from '@lucide/svelte/icons/history';

	/**
	 * One seat as a tile: busy (project, card, job, since, deadline, life sign), free (clearly empty) or blocked (with reason). `ref` follows the server clock.
	 * A shared seat (ADR 0049) has no job and no tags; busy in a project the reader may not read it says "Anderes Projekt" and who can share it (`owner`).
	 * In a project the member may read it carries the situation picture like an own seat (Lino 4.12. 14:25, seats.yaml 1.4.0).
	 * `level`: heading level of the seat name (one below its group).
	 */
	let { seat, ref, owner = '', level = 4, me = null, capacity = false }: { seat: AnySeat; ref: Date; owner?: string; level?: 4 | 5; me?: string | null; capacity?: boolean } = $props();

	const own = $derived<Seat | null>('otherProject' in seat ? null : seat);
	const other = $derived(seatShowsOtherProject(seat));
	const state = $derived(seatStateInfo(seat.state));
	const card = $derived(seatCardRef(seat));
	const due = $derived(deadlineInfo(seat, ref));
	const since = $derived(sinceText(seat, ref));
	const lastSign = $derived(lastSignText(seat, ref));
	/** Situation picture (card 42EBA1D0): own seats, and a member's seats in readable projects (1.4.0); never "Anderes Projekt". */
	const verdict = $derived(other || capacity ? null : seatVerdictInfo(seat, ref));
	// On "Jetzt" the order id the Brain tags a seat with is an internal code; account and reserve marks stay.
	const tags = $derived(visibleTags(own?.tags, !!verdict).filter((tag) => !capacity || !/^f-[0-9a-f]{6,}$/i.test(tag)));
	/** "gerade:" what runs now; the activity, else the Brain's job sentence (tools/seats.py writes it into job). */
	const current = $derived(other ? { now: '', job: '' } : seatNow({ state: seat.state, activity: seat.activity, job: own?.job }));
	const steps = $derived(other || seat.state !== 'running' ? [] : historySteps(seat.history));
	const waiting = $derived(!other && seat.state === 'running' && seat.waitingFor ? waitingForInfo(seat.waitingFor, ref, me) : null);
	const jump = $derived(waiting ? waitingRef({ waitingFor: seat.waitingFor, taskID: seat.taskID }) : null);
	/* Traffic light of the catalog: yellow while working or waiting, signal yellow when it waits for you, red when it hangs. */
	const verdictState = $derived<StatusState>(verdict?.tone === 'warn' || verdict?.tone === 'bad' ? 'late' : waiting?.mine ? 'waiting' : 'progress');
	const seatStatus = $derived<StatusState>(other || seat.state === 'free' ? 'open' : 'progress');
	// A busy seat is a raised module, a free one an empty recess; "Anderes Projekt" stays as calm as a free seat.
	const box = $derived(
		other || seat.state === 'free'
			? 'surface-well'
			: verdict?.tone === 'bad' || verdict?.tone === 'warn'
				? 'surface-module border-l-4 border-destructive'
				: seat.state === 'blocked'
					? 'surface-module border-l-4 border-warning'
					: 'surface-module'
	);
</script>

<li
	class={['flex min-w-0 flex-col gap-2 rounded-2xl p-4', box]}
	data-testid="seat-tile"
	data-seat={seat.id}
	data-state={seat.state}
	data-kind={seat.kind}
	data-verdict={verdict?.kind}
	data-other-project={other || undefined}
>
	<!-- The name keeps its width; a long verdict wraps below it instead of splitting "claude-1". -->
	<div class="flex min-w-0 flex-wrap items-center justify-between gap-x-2 gap-y-1">
		<svelte:element this={`h${level}`} class="max-w-full shrink-0 text-base font-semibold [overflow-wrap:anywhere]" data-testid="seat-name">{seatName(seat)}</svelte:element>
		{#if verdict}
			<!-- Symbol and word first, colour only adds (card 42EBA1D0): arbeitet / wartet auf … / hängt seit … / wartet grundlos. -->
			<Status state={verdictState} class="shrink-0 text-[13px] font-semibold" data-testid="seat-verdict" data-tone={verdict.tone}
				><span class="sr-only">{t('seats.verdict.label')}: </span>{verdict.text}</Status
			>
		{:else if seat.state === 'blocked' && !other}
			<Badge variant="warning" class="shrink-0 text-[13px]" data-testid="seat-state"><Ban aria-hidden="true" />{state.text}</Badge>
		{:else}
			<Status state={seatStatus} class="shrink-0 text-[13px]" data-testid="seat-state">{state.text}</Status>
		{/if}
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
				<span class="sr-only">{t('seats.project')}: </span><span class="min-w-0 [overflow-wrap:anywhere]">{seat.project}</span>
			</p>
		{/if}
		{#if seat.card}
			<p class="text-sm font-medium [overflow-wrap:anywhere]" data-testid="seat-card">
				{#if card}
					<Button variant="link" class="h-auto min-h-6 max-w-full justify-start px-0 text-left underline underline-offset-2 whitespace-normal [overflow-wrap:anywhere] max-menu:min-h-11" onclick={() => cardDetail.open(card)}>{t('seats.openCard', { title: seat.card })}</Button>
				{:else}
					{t('seats.reportedCard', { title: seat.card })}
					<span class="text-muted-foreground block text-xs font-normal">{t('seats.cardWithoutLink')}</span>
				{/if}
			</p>
		{/if}
		{#if !capacity}
			{#if current.now}
				<p class="text-sm [overflow-wrap:anywhere]" data-testid={seat.activity?.trim() ? 'seat-activity' : 'seat-job'}>
					<span class="text-muted-foreground font-medium">{t('seats.activity')}:</span>
					{current.now}
				</p>
			{/if}
			{#if waiting}
				<div
					class={['flex min-w-0 flex-col gap-1 rounded-xl px-3 py-2', waiting.mine ? 'surface-well border-l-4 border-warning' : 'surface-well']}
					data-testid="seat-waiting-for"
					data-mine={waiting.mine || undefined}
				>
					<p class="flex items-center gap-1.5 text-sm font-semibold"><UserRound class="size-4 shrink-0" aria-hidden="true" />{waiting.title}</p>
					<p class="text-sm [overflow-wrap:anywhere]" data-testid="seat-waiting-what">{waiting.what}{#if waiting.since}<span class="text-muted-foreground">{' · '}{waiting.since}</span>{/if}</p>
					{#if jump}
						<Button variant="link" class="h-auto min-h-6 gap-1 self-start px-0 underline underline-offset-2 max-menu:min-h-11" onclick={() => cardDetail.open(jump)} data-testid="seat-waiting-jump" data-ref-type={jump.type}
							>{waitingOpenText(jump)}<ArrowRight class="size-3.5" aria-hidden="true" /></Button
						>
					{/if}
				</div>
			{/if}
			{#if current.job}<p class="text-muted-foreground text-[13px] [overflow-wrap:anywhere]" data-testid="seat-job"><span class="font-medium">{t('seats.job')}:</span> {current.job}</p>{/if}
			<p class="text-muted-foreground flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs" data-testid="seat-meta">
				{#if since}<span data-testid="seat-since">{since}</span>{/if}
				{#if lastSign}<span data-testid="seat-last-sign">{lastSign}</span>{/if}
				{#if due}
					<span
						class={['inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-medium', due.overdue ? 'border-destructive/40 bg-destructive/10 font-semibold text-destructive' : 'text-foreground']}
						data-testid="seat-deadline"
						data-overdue={due.overdue}
					>
						{#if due.overdue}<TriangleAlert class="size-3 shrink-0" aria-hidden="true" />{:else}<CalendarClock class="size-3 shrink-0" aria-hidden="true" />{/if}
						{due.text}
					</span>
				{/if}
			</p>
			{#if steps.length > 0}
				<!-- The last steps with clock time, folded (Lino 4.12. 14:25: "was hat der in den 30 min gemacht?"). -->
				<details class="group text-sm" data-testid="seat-history">
					<summary
						class="focus-visible:ring-ring max-menu:min-h-11 inline-flex min-h-6 cursor-pointer list-none items-center gap-1.5 rounded text-[13px] font-medium outline-none focus-visible:ring-2 [&::-webkit-details-marker]:hidden"
						><History class="size-3.5 shrink-0" aria-hidden="true" />{steps.length === 1 ? t('seats.historyOne') : t('seats.history', { count: steps.length })}</summary
					>
					<ol class="surface-well mt-1.5 flex flex-col gap-1 rounded-xl px-3 py-2" aria-label={t('seats.historyLabel')}>
						{#each steps as step, i (i)}
							<li class="flex min-w-0 gap-2 [overflow-wrap:anywhere]" data-testid="seat-history-step">
								{#if step.time}<time class="text-muted-foreground shrink-0 font-mono text-xs leading-5 tabular-nums">{step.time}</time>{/if}<span>{step.text}</span>
							</li>
						{/each}
					</ol>
				</details>
			{/if}
		{/if}
	{:else if seat.state === 'blocked'}
		<p class="text-sm [overflow-wrap:anywhere]" data-testid="seat-reason">{seatBlockedText(seat)}</p>
		<!-- Only the owner receives the instant seat; say how it goes on (Abnahme f-1a854839 R2, 5). -->
		{#if seat.kind === 'instant'}<p class="text-sm">{t('seats.instant.blockedHelp')}</p>{/if}
	{:else}
		<p class="text-muted-foreground text-sm" data-testid="seat-free-text">{t('seats.freeText')}</p>
	{/if}

	{#if tags.length > 0}
		<ul class="mt-auto flex flex-wrap gap-1.5 pt-0.5" aria-label={t('seats.tags')} data-testid="seat-tags">
			{#each tags as tag, i (tag + i)}<li><Badge variant="outline" data-testid="seat-tag"><Tag aria-hidden="true" />{tag}</Badge></li>{/each}
		</ul>
	{/if}
</li>

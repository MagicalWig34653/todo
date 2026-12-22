<script lang="ts">
	import { tick } from 'svelte';
	import { api, ApiError, type SearchHit, type SeatInstant } from '#lib/api.js';
	import { cardDetail } from '#lib/cardDetail.svelte.js';
	import { t } from '#lib/i18n/index.js';
	import { type OwnSeat, pickableHits, instantErrorText, seatBlockedText, sinceText } from '#lib/seats.js';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import ProjectMark from '../now/ProjectMark.svelte';
	import Ban from '@lucide/svelte/icons/ban';
	import CircleCheck from '@lucide/svelte/icons/circle-check';
	import Hourglass from '@lucide/svelte/icons/hourglass';

	/**
	 * The own instant seat while nothing runs on it (card 0812C8D9): hand a card to it by button and search, or take it back.
	 * No drag and drop, so keyboard, screen reader and phone use the same way. A running seat is a normal SeatTile.
	 */
	let {
		seat,
		assignment,
		ref,
		level = 4,
		onchange
	}: { seat: OwnSeat; assignment: SeatInstant | null; ref: Date; level?: 4 | 5; onchange: (next: SeatInstant | null) => void } = $props();

	let picking = $state(false);
	let q = $state('');
	/** Null while a search is running or nothing was asked yet. */
	let hits = $state<SearchHit[] | null>(null);
	let searchFailed = $state(false);
	/** Counted up by "Erneut versuchen": the same input is searched again. */
	let attempt = $state(0);
	/** More cards match than are offered. */
	let more = $state(false);
	let busy = $state(false);
	let error = $state('');
	let chooseButton = $state<HTMLElement | null>(null);
	let withdrawButton = $state<HTMLElement | null>(null);
	let box = $state<HTMLElement | null>(null);
	/** From two characters on it is a search; before that the open cards are offered to choose from. Both: last changed first. */
	const term = $derived(q.trim().length >= 2 ? q.trim() : '');
	const blocked = $derived(seat.state === 'blocked');
	const since = $derived(assignment ? sinceText({ since: assignment.assignedAt }, ref) : '');

	$effect(() => {
		const text = term;
		void attempt;
		hits = null;
		searchFailed = false;
		more = false;
		if (!picking) return;
		let current = true;
		const timer = setTimeout(async () => {
			try {
				const page = await api.search({ ...(text ? { q: text } : { status: 'open' }), sort: 'recent' });
				if (!current) return;
				const open = pickableHits(page.items);
				hits = open.slice(0, 8);
				more = !!page.nextCursor || open.length > hits.length;
			} catch {
				if (current) searchFailed = true;
			}
		}, text ? 200 : 0);
		return () => {
			current = false;
			clearTimeout(timer);
		};
	});

	async function open() {
		picking = true;
		q = '';
		error = '';
		await tick();
		box?.querySelector('input')?.focus();
	}
	async function retry() {
		attempt += 1;
		await tick();
		box?.querySelector('input')?.focus();
	}
	async function close() {
		picking = false;
		error = '';
		await tick();
		chooseButton?.focus();
	}
	async function assign(taskID: string, title: string) {
		if (busy) return;
		busy = true;
		error = '';
		try {
			const r = await api.assignInstantSeat(taskID);
			picking = false;
			onchange(r.instant);
			await tick();
			withdrawButton?.focus();
		} catch (e) {
			const refusal = e instanceof ApiError ? e : null;
			error = instantErrorText(refusal, title);
			// This card cannot be handed over (finished, gone or no longer writable): do not offer it again.
			if (refusal && (refusal.reason === 'task_done' || refusal.status === 403 || refusal.status === 404)) hits = hits?.filter((h) => h.id !== taskID) ?? null;
		} finally {
			busy = false;
		}
	}
	async function withdraw() {
		if (busy) return;
		busy = true;
		error = '';
		try {
			await api.withdrawInstantSeat();
			onchange(null);
			await tick();
			chooseButton?.focus();
		} catch {
			error = instantErrorText(null);
		} finally {
			busy = false;
		}
	}
</script>

<li
	bind:this={box}
	class={['flex min-w-0 flex-col gap-2 rounded-xl border p-3.5', blocked ? 'bg-warning-soft border-warning/40' : assignment ? 'bg-card shadow-card border-ui-accent/50' : 'bg-muted/40 border-dashed']}
	data-testid="seat-tile"
	data-seat={seat.id}
	data-state={assignment && !blocked ? 'assigned' : seat.state}
	data-kind="instant"
>
	<div class="flex min-w-0 items-center justify-between gap-2">
		<svelte:element this={`h${level}`} class="min-w-0 text-base font-semibold" data-testid="seat-name">{t('seats.instant.name')}</svelte:element>
		<Badge class={['shrink-0 text-[13px]', blocked ? 'bg-warning/15 text-warning-ink' : assignment ? 'bg-ui-accent-soft text-ui-accent-ink' : 'bg-muted text-muted-foreground']} data-testid="seat-state">
			{#if blocked}<Ban aria-hidden="true" />{t('seats.state.blocked')}{:else if assignment}<Hourglass aria-hidden="true" />{t('seats.instant.assigned')}{:else}<CircleCheck aria-hidden="true" />{t('seats.state.free')}{/if}
		</Badge>
	</div>

	{#if blocked}<p class="text-sm [overflow-wrap:anywhere]" data-testid="seat-reason">{seatBlockedText(seat)}</p>{/if}

	{#if assignment}
		<p class="text-muted-foreground flex min-w-0 items-center gap-1.5 text-xs">
			<ProjectMark id={assignment.projectID} />
			<span class="sr-only">{t('seats.project')}: </span><span class="min-w-0 truncate">{assignment.projectName}</span>
		</p>
		<p class="text-sm font-medium [overflow-wrap:anywhere]">
			<button
				type="button"
				class="text-ui-accent-ink focus-visible:ring-ui-accent-ink max-menu:min-h-11 min-h-6 max-w-full rounded text-left underline underline-offset-2 outline-none focus-visible:ring-2"
				onclick={() => cardDetail.open({ type: 'task', id: assignment.taskID })}>{t('seats.openCard', { title: assignment.title })}</button
			>
		</p>
		<p class="text-muted-foreground text-sm" role="status">{t(blocked ? 'seats.instant.waitingBlocked' : 'seats.instant.waiting')}</p>
		{#if since}<p class="text-muted-foreground text-xs">{t('seats.instant.since', { since })}</p>{/if}
		<Button bind:ref={withdrawButton} variant="outline" class="max-menu:h-11 self-start" aria-disabled={busy} onclick={withdraw}>{t('seats.instant.withdraw')}</Button>
	{:else if !picking}
		<p class="text-muted-foreground text-sm">{t('seats.instant.hint')}</p>
		<Button bind:ref={chooseButton} class="max-menu:h-11 self-start" onclick={open}>{t('seats.instant.choose')}</Button>
	{:else}
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<div
			class="flex min-w-0 flex-col gap-2"
			onkeydown={(e) => {
				if (e.key !== 'Escape') return;
				e.stopPropagation();
				void close();
			}}
		>
			<label class="flex flex-col gap-1 text-sm font-medium">
				{t('seats.instant.search')}
				<Input type="search" class="max-menu:h-11" autocomplete="off" bind:value={q} oninput={() => (error = '')} />
			</label>
			<div aria-live="polite">
				{#if error}
					<p class="text-warning-ink text-sm [overflow-wrap:anywhere]" role="alert">{error}</p>
				{:else if searchFailed}
					<p class="text-warning-ink text-sm">{t('seats.instant.searchFailed')}</p>
					<Button variant="outline" class="max-menu:h-11 mt-1" onclick={retry}>{t('seats.instant.retry')}</Button>
				{:else if hits === null}
					<p class="text-muted-foreground text-sm">{t(term ? 'seats.instant.searching' : 'seats.instant.loading')}</p>
				{:else if hits.length === 0 && !more}
					<p class="text-muted-foreground text-sm">{t('seats.instant.noHit')}</p>
				{/if}
				{#if !term}<p class="text-muted-foreground text-[13px]">{t('seats.instant.searchHint')}</p>{/if}
			</div>
			{#if hits?.length}
				<ul class="flex flex-col gap-1" aria-label={t('seats.instant.results')}>
					{#each hits as hit (hit.id)}
						<li>
							<button
								type="button"
								class="bg-background hover:bg-accent focus-visible:ring-ui-accent-ink border-border max-menu:min-h-11 flex min-h-10 w-full min-w-0 flex-col items-start rounded-lg border px-3 py-1.5 text-left outline-none focus-visible:ring-2"
								aria-disabled={busy}
								onclick={() => assign(hit.id, hit.task?.title ?? '')}
							>
								<span class="max-w-full text-sm font-medium [overflow-wrap:anywhere]">{hit.task?.title}</span>
								<span class="text-muted-foreground max-w-full truncate text-xs">{hit.project.name}</span>
							</button>
						</li>
					{/each}
				</ul>
			{/if}
			{#if more}<p class="text-muted-foreground text-[13px]">{t(term ? 'seats.instant.more' : 'seats.instant.moreOpen')}</p>{/if}
			<Button variant="ghost" class="max-menu:h-11 self-start" onclick={close}>{t('seats.instant.cancel')}</Button>
		</div>
	{/if}
	{#if error && !(picking && !assignment)}<p class="text-warning-ink text-sm" role="alert">{error}</p>{/if}
</li>

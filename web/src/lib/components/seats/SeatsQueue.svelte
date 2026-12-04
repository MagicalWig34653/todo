<script lang="ts">
	import { api, ApiError, type QueueEntry, type SeatInstant, type SeatsSnapshot } from '#lib/api.js';
	import { t } from '#lib/i18n/index.js';
	import { reviewWait } from '#lib/seatsSituation.js';
	import {
		cardShortID, instantSlot, queueAction, type QueueActionInfo, queueCountText, queueView, wishErrorText
	} from '#lib/seatsQueue.js';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import QueueTile from './QueueTile.svelte';
	import Zap from '@lucide/svelte/icons/zap';
	import CircleCheck from '@lucide/svelte/icons/circle-check';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';

	/**
	 * The owner's queue (card 15E7AF83, Lino's choice A "Rangliste"): the box "Sofort-Platz" above the numbered tiles, then what is stuck and
	 * what the Brain checks. Button and drop on the box send the same wish (POST /v1/seats/queue/{id}/wish); the answer is the new snapshot.
	 */
	let {
		snapshot,
		ref,
		assignment = null,
		onupdate
	}: { snapshot: SeatsSnapshot; ref: Date; assignment?: SeatInstant | null; onupdate: (s: SeatsSnapshot) => void } = $props();

	const view = $derived(queueView(snapshot));
	const slot = $derived(instantSlot(snapshot, assignment?.title));
	const actions = $derived(new Map(view.ranked.map((r) => [r.entry.id, queueAction(r, view, slot.state)])));
	/** Where "Auf Nr. …" puts a card without priority 1: right behind the waiting priority-1 run. */
	const target = $derived.by(() => {
		let n = 0;
		for (const r of view.ranked) {
			if (r.entry.priority !== 1) break;
			n += 1;
		}
		return n + 1;
	});
	const CHECK_SHOWN = 3;
	let showAllChecking = $state(false);
	const checkingShown = $derived(showAllChecking ? view.checking : view.checking.slice(0, CHECK_SHOWN));

	let pending = $state<string | null>(null);
	let done = $state('');
	let failure = $state<{ entry: QueueEntry; action: QueueActionInfo; text: string } | null>(null);
	let dragging = $state<string | null>(null);
	let over = $state(false);

	const label = (e: QueueEntry) => cardShortID(e.taskID) ?? e.card?.trim() ?? t('seats.queue.withoutCard');

	async function wish(entry: QueueEntry, action: QueueActionInfo) {
		if (pending) return;
		pending = entry.id;
		done = '';
		failure = null;
		try {
			const next = await api.seatsWish(entry.id, action.action);
			onupdate(next);
			if (action.action === 'startNow') done = t('seats.queue.done.startNow', { id: label(entry) });
			else {
				const number = queueView(next).ranked.find((r) => r.entry.id === entry.id)?.number ?? action.target ?? 1;
				done = t('seats.queue.done.moveFirst', { id: label(entry), number });
			}
		} catch (e) {
			failure = { entry, action, text: wishErrorText(action.action, e instanceof ApiError && e.status !== 0 ? (e.reason ?? 'refused') : undefined) };
		} finally {
			pending = null;
		}
	}

	function dragStart(entry: QueueEntry, e: DragEvent) {
		dragging = entry.id;
		e.dataTransfer?.setData('text/plain', entry.id);
		if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
	}
	const dragged = $derived(dragging ? view.ranked.find((r) => r.entry.id === dragging) : undefined);
	const dropAction = $derived(dragged ? (actions.get(dragged.entry.id) ?? null) : null);
	const dropText = $derived(
		!dragged ? '' : !dropAction ? t('seats.queue.dropNone') : dropAction.action === 'startNow' ? t('seats.queue.dropStart') : t('seats.queue.dropMove', { number: dropAction.target ?? 1 })
	);
	function dragOver(e: DragEvent) {
		if (!dragging) return;
		e.preventDefault();
		if (e.dataTransfer) e.dataTransfer.dropEffect = dropAction ? 'move' : 'none';
		over = true;
	}
	function drop(e: DragEvent) {
		e.preventDefault();
		const id = dragging ?? e.dataTransfer?.getData('text/plain');
		const r = view.ranked.find((x) => x.entry.id === id);
		const a = r ? actions.get(r.entry.id) : null;
		dragging = null;
		over = false;
		if (r && a) void wish(r.entry, a);
	}
	const busyTitle = $derived(slot.seat?.card?.trim() || cardShortID(slot.seat?.taskID) || '');
	const startingID = $derived(slot.starting ? label(slot.starting) : '');
</script>

<section class="flex min-w-0 flex-col gap-4" aria-labelledby="seats-queue-title" data-testid="seats-queue" id="warteschlange">
	<h2 id="seats-queue-title" class="text-lg font-semibold">
		{t('seats.queue.title')} <span class="text-muted-foreground text-sm font-normal whitespace-nowrap">({queueCountText(view)})</span>
	</h2>

	{#if done}<p class="text-success flex items-start gap-1.5 text-sm font-medium" role="status" data-testid="queue-done"><CircleCheck class="mt-0.5 size-4 shrink-0" aria-hidden="true" />{done}</p>{/if}
	{#if failure}
		<div class="border-destructive/40 bg-destructive/10 flex flex-col items-start gap-2 rounded-xl border px-3.5 py-2.5 text-sm" role="alert" data-testid="queue-error">
			<p class="flex items-start gap-1.5"><TriangleAlert class="text-destructive mt-0.5 size-4 shrink-0" aria-hidden="true" />{failure.text}</p>
			<Button variant="outline" size="sm" class="max-menu:h-10" disabled={!!pending} onclick={() => failure && wish(failure.entry, failure.action)}>{t('seats.queue.retry')}</Button>
		</div>
	{/if}

	{#if view.ranked.length > 0 || slot.state === 'starting'}
		<div
			class={[
				'relative flex flex-col gap-1.5 rounded-xl border-2 border-dashed px-3.5 py-3 transition-colors',
				over && dropAction ? 'border-ui-accent bg-ui-accent-soft' : slot.state === 'free' ? 'border-ui-accent/60 bg-ui-accent-soft/40' : 'border-border bg-muted/40'
			]}
			role="group"
			aria-labelledby="seats-queue-slot"
			data-testid="queue-slot"
			data-state={slot.state}
			ondragover={dragOver}
			ondragleave={() => (over = false)}
			ondrop={drop}
		>
			<div class="flex flex-wrap items-center gap-2">
				<Zap class="text-ui-accent-ink size-4 shrink-0" aria-hidden="true" />
				<h3 id="seats-queue-slot" class="text-base font-semibold">{t('seats.queue.slot')}</h3>
				{#if slot.state === 'free'}<Badge variant="success">{t('seats.queue.slotFree')}</Badge>
				{:else if assignment && slot.state === 'busy'}<Badge variant="accent">{t('seats.instant.assigned')}</Badge>
				{:else if slot.state === 'busy'}<Badge variant="warning" class="text-warning-ink">{t('seats.queue.slotBusyBadge')}</Badge>
				{:else}<Badge variant="accent">{t('seats.queue.slotStarting')}</Badge>{/if}
			</div>
			{#if dragged}
				<!-- Over the box, not instead of its text: the drop target keeps its size while a tile is dragged. -->
				<p
					class={['absolute inset-0 flex items-center justify-center rounded-[10px] px-3 text-center text-sm font-semibold', dropAction ? 'bg-ui-accent-soft/95 text-ui-accent-ink' : 'bg-muted/95 text-muted-foreground']}
					aria-live="polite"
					data-testid="queue-drop-hint"
				>
					{dropText}
				</p>
			{/if}
			{#if slot.state === 'free'}
				<p class="hidden text-sm [@media(pointer:fine)]:block">{t('seats.queue.slotFreeText')}</p>
				<p class="text-sm [@media(pointer:fine)]:hidden">{t('seats.queue.slotFreeTextTouch')}</p>
			{:else}
				{#if slot.state === 'starting'}<p class="text-sm [overflow-wrap:anywhere]">{t('seats.queue.slotStartingText', { id: startingID, title: slot.starting?.card?.trim() ?? '' })}</p>
				{:else if assignment}<p class="text-sm [overflow-wrap:anywhere]">{t('seats.instant.queueSlot', { title: assignment.title })}</p>
				{:else if busyTitle}<p class="text-sm [overflow-wrap:anywhere]">{t('seats.queue.slotBusyWith', { title: busyTitle })}</p>{/if}
				{#if view.ranked.length > target}<p class="text-muted-foreground text-sm">{t('seats.queue.slotBusyText', { number: target })}</p>{/if}
			{/if}
		</div>
	{/if}

	{#if view.ranked.length > 0}
		<div class="flex flex-col gap-2">
			<h3 class="text-base font-semibold">{t('seats.queue.order')} <span class="text-muted-foreground font-normal">({view.ranked.length})</span></h3>
			<p class="text-muted-foreground text-sm">{t('seats.queue.orderHint')}</p>
			<ol class="flex flex-col gap-2.5" data-testid="queue-order">
				{#each view.ranked as r (r.entry.id)}
					<QueueTile
						entry={r.entry}
						number={r.number}
						{ref}
						action={actions.get(r.entry.id) ?? null}
						busy={!!pending}
						onaction={(a) => wish(r.entry, a)}
						ondragstart={(e) => dragStart(r.entry, e)}
						ondragend={() => {
							dragging = null;
							over = false;
						}}
					/>
				{/each}
			</ol>
		</div>
	{:else}
		<p class="text-muted-foreground text-sm" data-testid="queue-empty">{t('seats.queue.empty')}</p>
	{/if}

	{#if view.stuck.length > 0}
		<div class="flex flex-col gap-2">
			<h3 class="text-base font-semibold">{t('seats.queue.stuck')} <span class="text-muted-foreground font-normal">({view.stuck.length})</span></h3>
			<ul class="flex flex-col gap-2.5" data-testid="queue-stuck">
				{#each view.stuck as e (e.id)}<QueueTile entry={e} {ref} />{/each}
			</ul>
		</div>
	{/if}

	{#if view.checking.length > 0}
		<div class="flex flex-col gap-2" data-testid="queue-checking">
			<h3 class="text-base font-semibold">{t('seats.queue.checking')} <span class="text-muted-foreground font-normal">({view.checking.length})</span></h3>
			<ul class="bg-card divide-y rounded-xl border text-sm">
				{#each checkingShown as e (e.id)}
					{@const wait = reviewWait(e, ref)}
					<!-- Who checks and since when; over 60 minutes yellow (card 42EBA1D0). -->
					<li class={['flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 px-3.5 py-2', wait.long && 'bg-warning-soft']} data-testid="queue-check" data-long={wait.long || undefined}>
						<span class="min-w-0 [overflow-wrap:anywhere]">{e.card?.trim() || t('seats.queue.withoutCard')}{#if e.project}<span class="text-muted-foreground">{' · '}{e.project}</span>{/if}</span>
						<span class={['inline-flex items-center gap-1 text-xs', wait.long ? 'text-warning-ink font-semibold' : 'text-muted-foreground']} data-testid="queue-check-wait"
							>{#if wait.long}<TriangleAlert class="size-3 shrink-0" aria-hidden="true" /><span class="sr-only">{t('seats.review.long')}: </span>{/if}{wait.text}</span
						>
					</li>
				{/each}
			</ul>
			{#if view.checking.length > CHECK_SHOWN}
				<Button variant="ghost" size="sm" class="max-menu:h-10 self-start" aria-expanded={showAllChecking} onclick={() => (showAllChecking = !showAllChecking)}>
					{showAllChecking ? t('seats.queue.less') : t('seats.queue.more', { count: view.checking.length - CHECK_SHOWN })}
				</Button>
			{/if}
		</div>
	{/if}
</section>

<script lang="ts">
	import type { BrainOrder } from '#lib/api.js';
	import { cardDetail } from '#lib/cardDetail.svelte.js';
	import { t } from '#lib/i18n/index.js';
	import { type OrderRow, orderQuestion, ordersView } from '#lib/seatsSituation.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import CalendarClock from '@lucide/svelte/icons/calendar-clock';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
	import MessageCircleQuestion from '@lucide/svelte/icons/message-circle-question';
	import CircleCheck from '@lucide/svelte/icons/circle-check';

	/**
	 * "Deine Aufträge ans Brain" (card 42EBA1D0): each HITL order with number, one sentence and deadline; status offen / vergeben (f-ID, card) /
	 * erledigt / Frage an dich. Overdue ones on top and red; done ones folded away. Without orders it says so (Abnahme B10: state "keine Aufträge").
	 */
	let { orders, ref }: { orders: readonly BrainOrder[]; ref: Date } = $props();

	const view = $derived(ordersView(orders, ref));
	let showDone = $state(false);
	const red = 'border-red-700/40 bg-red-700/10 text-red-700 dark:border-red-300/40 dark:bg-red-400/15 dark:text-red-300';
	const chip = 'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium';
	const statusChip = (r: OrderRow) =>
		r.order.status === 'question'
			? 'border-ui-accent bg-ui-accent-soft text-ui-accent-ink font-semibold'
			: r.order.status === 'done'
				? 'bg-success-soft text-success border-success/40'
				: r.order.status === 'assigned'
					? 'text-foreground'
					: 'bg-muted text-muted-foreground border-transparent';
</script>

{#snippet row(r: OrderRow)}
	<li
		class={['flex min-w-0 flex-col gap-1.5 px-3.5 py-3', r.overdue && 'border-l-4 border-l-red-700 bg-red-700/5 dark:border-l-red-300 dark:bg-red-400/10']}
		data-testid="brain-order"
		data-order={r.order.id}
		data-status={r.order.status}
		data-overdue={r.overdue || undefined}
	>
		<p class="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
			{#if r.label}<span class="text-muted-foreground shrink-0 font-mono text-sm font-semibold tabular-nums" data-testid="brain-order-number">{r.label}</span>{/if}
			<span class={['min-w-0 text-sm font-medium [overflow-wrap:anywhere]', r.order.status === 'done' && 'text-muted-foreground']} data-testid="brain-order-text">{r.order.text}</span>
		</p>
		<p class="flex flex-wrap items-center gap-1.5 text-xs">
			<span class={[chip, statusChip(r)]} data-testid="brain-order-status"
				>{#if r.order.status === 'question'}<MessageCircleQuestion class="size-3 shrink-0" aria-hidden="true" />{:else if r.order.status === 'done'}<CircleCheck
						class="size-3 shrink-0"
						aria-hidden="true"
					/>{/if}{r.status}</span
			>
			{#if r.deadline}
				<span class={[chip, r.overdue ? [red, 'font-semibold'] : 'text-foreground']} data-testid="brain-order-deadline"
					>{#if r.overdue}<TriangleAlert class="size-3 shrink-0" aria-hidden="true" />{:else}<CalendarClock class="size-3 shrink-0" aria-hidden="true" />{/if}{r.deadline}</span
				>
			{:else if r.order.status !== 'done'}
				<span class={[chip, 'text-muted-foreground']}>{t('seats.orders.noDeadline')}</span>
			{/if}
			{#if r.order.card?.trim()}
				{#if r.order.taskID}
					<button
						type="button"
						class="text-ui-accent-ink focus-visible:ring-ui-accent-ink max-menu:min-h-11 inline-flex min-h-6 max-w-full items-center rounded text-left text-xs font-medium underline underline-offset-2 outline-none focus-visible:ring-2 [overflow-wrap:anywhere]"
						onclick={() => cardDetail.open({ type: 'task', id: r.order.taskID! })}
						data-testid="brain-order-card">{t('seats.openCard', { title: r.order.card.trim() })}</button
					>
				{:else}
					<span class="text-muted-foreground [overflow-wrap:anywhere]" data-testid="brain-order-card">{r.order.card.trim()}</span>
				{/if}
			{/if}
		</p>
		{#if r.order.status === 'question' && (r.order.question?.trim() || r.order.questionID)}
			{@const q = orderQuestion(r.order)}
			<div class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
				{#if q?.gone}
					<p class="text-muted-foreground text-sm" data-testid="brain-order-question">{q.text}</p>
				{:else if q}
					<p class="text-sm [overflow-wrap:anywhere]" data-testid="brain-order-question"><span class="font-medium">{t('seats.orders.question')}:</span> {q.text}</p>
				{/if}
				<!-- Where to answer (Abnahme R2 N3): straight to the question, like "Wartet auf dich" on a tile. -->
				{#if r.order.questionID}
					<button
						type="button"
						class="text-ui-accent-ink focus-visible:ring-ui-accent-ink max-menu:min-h-11 inline-flex min-h-6 items-center rounded text-sm font-semibold underline underline-offset-2 outline-none focus-visible:ring-2"
						onclick={() => cardDetail.open({ type: 'question', id: r.order.questionID! })}
						data-testid="brain-order-answer">{t('seats.orders.answer')}</button
					>
				{/if}
			</div>
		{/if}
	</li>
{/snippet}

<section class="flex flex-col gap-2" aria-labelledby="brain-orders-title" id="auftraege" data-testid="brain-orders">
		<h3 id="brain-orders-title" class="flex flex-wrap items-baseline gap-x-2 text-base font-semibold">
			{t('seats.orders.title')}
			<span class="text-muted-foreground text-sm font-normal">({view.active.length})</span>
			{#if view.overdue > 0}
				<span class={[chip, red, 'font-semibold']} data-testid="brain-orders-overdue"
					><TriangleAlert class="size-3 shrink-0" aria-hidden="true" />{view.overdue === 1 ? t('seats.orders.overdueOne') : t('seats.orders.overdue', { count: view.overdue })}</span
				>
			{/if}
		</h3>
		{#if view.active.length > 0}
			<ul class="bg-card shadow-card divide-y overflow-hidden rounded-xl border" data-testid="brain-orders-active">
				{#each view.active as r (r.order.id)}{@render row(r)}{/each}
			</ul>
		{:else}
			<p class="text-muted-foreground text-sm" data-testid="brain-orders-none">{t('seats.orders.none')}</p>
		{/if}
		{#if view.done.length > 0}
			<Button variant="ghost" size="sm" class="max-menu:h-10 self-start" aria-expanded={showDone} onclick={() => (showDone = !showDone)} data-testid="brain-orders-toggle-done">
				{showDone ? t('seats.orders.hideDone') : view.done.length === 1 ? t('seats.orders.showDoneOne') : t('seats.orders.showDone', { count: view.done.length })}
			</Button>
			{#if showDone}
				<ul class="bg-card divide-y overflow-hidden rounded-xl border" data-testid="brain-orders-done">
					{#each view.done as r (r.order.id)}{@render row(r)}{/each}
				</ul>
			{/if}
		{/if}
	</section>

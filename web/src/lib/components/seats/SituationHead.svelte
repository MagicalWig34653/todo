<script lang="ts">
	import type { SeatsHeader } from '#lib/api.js';
	import { t } from '#lib/i18n/index.js';
	import { idleWithWorkText, situationLine, type SituationCounts } from '#lib/seatsSituation.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import OctagonAlert from '@lucide/svelte/icons/octagon-alert';
	import UserRound from '@lucide/svelte/icons/user-round';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';

	/**
	 * Head of the situation picture (card 42EBA1D0): arbeitet / wartet berechtigt / hängt / frei as four numbers, the red line when seats lie
	 * free although cards are ready (with the Brain's reason), and the filter "Wartet auf mich (N)" (card 382D5679; only when N > 0).
	 * Overdue orders to the Brain are a link to their section further down, so the tiles stay in the first view (Abnahme B9).
	 */
	let {
		counts,
		header,
		mine = 0,
		onlyMine = false,
		ontoggle,
		overdueOrders = 0,
		summary = ''
	}: { counts: SituationCounts; header: SeatsHeader; mine?: number; onlyMine?: boolean; ontoggle?: () => void; overdueOrders?: number; summary?: string } = $props();

	const idle = $derived(idleWithWorkText(header));
	const line = $derived(situationLine(counts));
	// Darker red than --destructive: 4.5:1 on the light tint (Abnahme B5).
	const red = 'border-red-700/40 bg-red-700/10 text-red-700 dark:border-red-300/40 dark:bg-red-400/15 dark:text-red-300';
	const cells = $derived([
		{ key: 'working', value: counts.working, label: t('seats.situation.working'), dot: 'bg-success' },
		{ key: 'waiting', value: counts.waiting, label: t('seats.situation.waiting'), dot: 'bg-ui-accent' },
		{ key: 'stuck', value: counts.stuck, label: t('seats.situation.stuck'), dot: 'bg-red-700 dark:bg-red-300', hint: t('seats.situation.stuckHint') },
		{ key: 'free', value: counts.free, label: t('seats.situation.free'), dot: 'bg-muted-foreground/50' }
	]);
</script>

<section class="mb-4 flex flex-col gap-3" aria-label={t('seats.situation')} data-testid="seats-situation">
	<!-- One count per seat: belegt = arbeitet + wartet + hängt + ohne Einschätzung + ohne Kachel (Abnahme R2/R3 N1); the line names the
	     blocked seats too, so it adds up to the total. Not a fifth cell, so the first tile stays in the phone's first view (B9). -->
	{#if summary}
		<p class="text-sm">
			<span class="font-medium" data-testid="seats-summary">{summary}</span>{#if counts.hidden > 0}<span
					class="font-medium"
					data-testid="situation-hidden"
					data-count={counts.hidden}>{' · '}{t('seats.situation.hiddenPart', { count: counts.hidden })}</span
				>{/if}{#if counts.unknown > 0}<span class="font-medium" data-testid="situation-unknown" data-count={counts.unknown}
					>{' · '}{t('seats.situation.unknownPart', { count: counts.unknown })}</span
				>{/if}<span class="text-muted-foreground" data-testid="situation-note">. {line.note}</span>
		</p>
	{/if}
	<dl class="grid grid-cols-2 gap-2 @3xl/seats:grid-cols-4 @xl/seats:gap-3">
		{#each cells as c (c.key)}
			<div
				class={['bg-card shadow-card flex min-w-0 flex-col gap-0.5 rounded-xl border px-3.5 py-2.5', c.key === 'stuck' && c.value > 0 && 'border-red-700/50 dark:border-red-300/50']}
				data-testid="situation-{c.key}"
				data-count={c.value}
			>
				<dt class="text-muted-foreground flex flex-wrap items-center gap-x-1.5 text-xs font-medium">
					<span class={['size-2 shrink-0 rounded-full', c.dot]} aria-hidden="true"></span>{c.label}
					<!-- Visible on the phone too, not only as a tooltip (Abnahme B6). -->
					{#if c.hint}<span class="font-normal" data-testid="situation-{c.key}-hint">{c.hint}</span>{/if}
				</dt>
				<dd class={['m-0 text-2xl font-semibold tabular-nums', c.key === 'stuck' && c.value > 0 && 'text-red-700 dark:text-red-300']}>{c.value}</dd>
			</div>
		{/each}
	</dl>
	{#if idle}
		<p class={['flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-sm font-medium [overflow-wrap:anywhere]', red]} role="status" data-testid="seats-idle-with-work">
			<OctagonAlert class="mt-0.5 size-4 shrink-0" aria-hidden="true" />{idle}
		</p>
	{/if}
	{#if overdueOrders > 0}
		<a
			href="#auftraege"
			class={['inline-flex min-h-10 items-center gap-2 self-start rounded-xl border px-3.5 py-2 text-sm font-semibold underline-offset-4 hover:underline', red]}
			data-testid="seats-orders-jump"><TriangleAlert class="size-4 shrink-0" aria-hidden="true" />{t('seats.orders.jump', { count: overdueOrders })}</a
		>
	{/if}
	{#if mine > 0 || onlyMine}
		<div>
			<Button
				variant={onlyMine ? 'default' : 'outline'}
				size="sm"
				class="max-menu:h-10"
				aria-pressed={onlyMine}
				title={onlyMine ? t('seats.waitingForMeFilterOff') : t('seats.waitingForMeOnly')}
				onclick={() => ontoggle?.()}
				data-testid="seats-waiting-for-me"><UserRound aria-hidden="true" />{t('seats.waitingForMe', { count: mine })}</Button
			>
		</div>
	{/if}
</section>

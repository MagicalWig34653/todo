<script lang="ts">
	import type { SeatsHeader } from '#lib/api.js';
	import { t } from '#lib/i18n/index.js';
	import { idleWithWorkText, type SituationCounts } from '#lib/seatsSituation.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import OctagonAlert from '@lucide/svelte/icons/octagon-alert';
	import UserRound from '@lucide/svelte/icons/user-round';

	/**
	 * Head of the situation picture (card 42EBA1D0): arbeitet / wartet berechtigt / hängt / frei as four numbers, the red line when seats lie
	 * free although cards are ready (with the Brain's reason), and the filter "Wartet auf mich (N)" (card 382D5679; only when N > 0).
	 */
	let {
		counts,
		header,
		mine = 0,
		onlyMine = false,
		ontoggle
	}: { counts: SituationCounts; header: SeatsHeader; mine?: number; onlyMine?: boolean; ontoggle?: () => void } = $props();

	const idle = $derived(idleWithWorkText(header.idleWithWork));
	const cells = $derived([
		{ key: 'working', value: counts.working, label: t('seats.situation.working'), dot: 'bg-success' },
		{ key: 'waiting', value: counts.waiting, label: t('seats.situation.waiting'), dot: 'bg-ui-accent' },
		{ key: 'stuck', value: counts.stuck, label: t('seats.situation.stuck'), dot: 'bg-destructive', hint: t('seats.situation.stuckHint') },
		{ key: 'free', value: counts.free, label: t('seats.situation.free'), dot: 'bg-muted-foreground/50' }
	]);
</script>

<section class="mb-4 flex flex-col gap-3" aria-label={t('seats.situation')} data-testid="seats-situation">
	<dl class="grid grid-cols-2 gap-2 @3xl/seats:grid-cols-4 @xl/seats:gap-3">
		{#each cells as c (c.key)}
			<div
				class={['bg-card shadow-card flex min-w-0 flex-col gap-0.5 rounded-xl border px-3.5 py-2.5', c.key === 'stuck' && c.value > 0 && 'border-destructive/50']}
				data-testid="situation-{c.key}"
				data-count={c.value}
				title={c.hint}
			>
				<dt class="text-muted-foreground flex items-center gap-1.5 text-xs font-medium"><span class={['size-2 shrink-0 rounded-full', c.dot]} aria-hidden="true"></span>{c.label}</dt>
				<dd class={['m-0 text-2xl font-semibold tabular-nums', c.key === 'stuck' && c.value > 0 && 'text-destructive']}>{c.value}</dd>
			</div>
		{/each}
	</dl>
	{#if idle}
		<p
			class="border-destructive/50 bg-destructive/10 text-destructive flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-sm font-medium [overflow-wrap:anywhere]"
			role="status"
			data-testid="seats-idle-with-work"
		>
			<OctagonAlert class="mt-0.5 size-4 shrink-0" aria-hidden="true" />{idle}
		</p>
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

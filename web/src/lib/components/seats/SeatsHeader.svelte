<script lang="ts">
	import type { SeatsHeader } from '#lib/api.js';
	import { t } from '#lib/i18n/index.js';
	import { brainNote } from '#lib/seatsSituation.js';
	import { ampelInfo, codexLines, freeForBrainText, nextResetText, type SeatCounts, summaryText } from '#lib/seats.js';
	import CircleCheck from '@lucide/svelte/icons/circle-check';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
	import OctagonX from '@lucide/svelte/icons/octagon-x';
	import CircleHelp from '@lucide/svelte/icons/circle-help';

	/** Top of the page: quota ampel, accounts free for the Brain, Codex share, next reset, the Brain's note and the seat summary. `ref` follows the server clock. */
	/** `summary` false: the seat line stands in the situation head instead, beside the numbers it adds up to (Abnahme R2 N1). */
	let { header, counts, ref, summary = true }: { header: SeatsHeader; counts: SeatCounts; ref: Date; summary?: boolean } = $props();

	const ampel = $derived(ampelInfo(header.ampel));
	const free = $derived(freeForBrainText(header.freeForBrain));
	const codex = $derived(codexLines(header));
	const reset = $derived(nextResetText(header.nextReset, ref));
	const note = $derived(brainNote(header.note));
	const tone = {
		ok: 'bg-success-soft text-success border-success/40',
		warn: 'bg-warning-soft text-warning-ink border-warning/40',
		bad: 'bg-destructive/10 text-destructive border-destructive/40',
		none: 'bg-muted text-muted-foreground border-border'
	} as const;
	const icon = { ok: CircleCheck, warn: TriangleAlert, bad: OctagonX, none: CircleHelp } as const;
	const Icon = $derived(icon[ampel.tone]);
	const cell = 'bg-card shadow-card flex min-w-0 flex-col gap-1 rounded-xl border px-3.5 py-3';
	const label = 'text-muted-foreground text-xs font-medium';
	const value = 'text-base font-semibold [overflow-wrap:anywhere]';
</script>

<section class="mb-6 flex flex-col gap-3" aria-label={t('seats.header')} data-testid="seats-header">
	<dl class={['grid grid-cols-1 gap-2 @md:grid-cols-2 @xl:gap-3', reset ? '@3xl:grid-cols-4' : '@3xl:grid-cols-3']}>
		<div class={cell} data-testid="seats-ampel" data-tone={ampel.tone}>
			<dt class={label}>{t('seats.ampel')}</dt>
			<dd class="m-0"><span class={['inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-base font-semibold', tone[ampel.tone]]}><Icon class="size-4 shrink-0" aria-hidden="true" />{ampel.text}</span></dd>
		</div>
		<div class={cell} data-testid="seats-free-for-brain">
			<dt class={label}>{t('seats.freeForBrain')}</dt>
			<dd class={[value, 'm-0', !free && 'text-muted-foreground']}>{free ?? '–'}</dd>
		</div>
		<div class={cell} data-testid="seats-codex">
			<dt class={label}>{t('seats.codex')}</dt>
			<dd class={[value, 'm-0', !codex && 'text-muted-foreground']}>
				{#if codex}<span class="block">{codex.main}</span>{#if codex.sub}<span class="text-muted-foreground block text-sm font-normal">{codex.sub}</span>{/if}{:else}–{/if}
			</dd>
		</div>
		<!-- Without a reported reset the cell is left out instead of showing "–" (card 15E7AF83). -->
		{#if reset}
			<div class={cell} data-testid="seats-reset">
				<dt class={label}>{t('seats.nextReset')}</dt>
				<dd class={[value, 'm-0']}>{reset}</dd>
			</div>
		{/if}
	</dl>
	{#if note}<p class="bg-muted/60 rounded-xl border px-3.5 py-2.5 text-sm [overflow-wrap:anywhere]" data-testid="seats-note">{note}</p>{/if}
	{#if summary}<p class="text-sm font-medium" data-testid="seats-summary" aria-label="{t('seats.summaryLabel')}: {summaryText(counts)}">{summaryText(counts)}</p>{/if}
</section>

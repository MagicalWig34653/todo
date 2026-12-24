<script lang="ts">
	import type { SeatsHeader } from '#lib/api.js';
	import { t } from '#lib/i18n/index.js';
	import { brainNote } from '#lib/seatsSituation.js';
	import { ampelInfo, codexLines, freeForBrainText, nextResetText, type SeatCounts, summaryText } from '#lib/seats.js';

	import { Status, type StatusState } from '#lib/components/ui/status/index.js';

	/** Top of the page: quota ampel, accounts free for the Brain, Codex share, next reset, the Brain's note and the seat summary. `ref` follows the server clock. */
	let { header, counts, ref }: { header: SeatsHeader; counts: SeatCounts; ref: Date } = $props();

	const ampel = $derived(ampelInfo(header.ampel));
	const free = $derived(freeForBrainText(header.freeForBrain));
	const codex = $derived(codexLines(header));
	const reset = $derived(nextResetText(header.nextReset, ref));
	const note = $derived(brainNote(header.note));
	const AMPEL_STATE: Record<typeof ampel.tone, StatusState> = { ok: 'done', warn: 'progress', bad: 'late', none: 'open' };
	const cell = 'flex min-w-0 flex-col gap-1';
	const label = 'text-screen-ink-2 font-mono text-xs';
	const value = 'text-xl leading-tight font-light tracking-tight [overflow-wrap:anywhere]';
</script>

<!-- Two boxes per row on the phone, so the seats themselves stay on the first screen. -->
<section class="mb-6 flex flex-col gap-3" aria-label={t('seats.header')} data-testid="seats-header">
	<dl class={['surface-screen m-[5px] grid grid-cols-2 gap-x-4 gap-y-3 rounded-2xl px-4 py-3.5', reset ? '@3xl:grid-cols-4' : '@3xl:grid-cols-3']}>
		<div class={cell} data-testid="seats-ampel" data-tone={ampel.tone}>
			<dt class={label}>{t('seats.ampel')}</dt>
			<dd class="m-0"><Status state={AMPEL_STATE[ampel.tone]} class="text-base font-semibold">{ampel.text}</Status></dd>
		</div>
		<div class={cell} data-testid="seats-free-for-brain">
			<dt class={label}>{t('seats.freeForBrain')}</dt>
			<dd class={[value, 'm-0', !free && 'text-screen-ink-2']}>{free ?? '–'}</dd>
		</div>
		<div class={cell} data-testid="seats-codex">
			<dt class={label}>{t('seats.codex')}</dt>
			<dd class={[value, 'm-0', !codex && 'text-screen-ink-2']}>
				{#if codex}<span class="block">{codex.main}</span>{#if codex.sub}<span class="text-screen-ink-2 block text-sm font-normal">{codex.sub}</span>{/if}{:else}–{/if}
			</dd>
		</div>
		<!-- Without a reported reset the cell is left out instead of showing "–" (card 15E7AF83). -->
		{#if reset}
			<div class={cell} data-testid="seats-reset">
				<dt class={label}>{t('seats.nextReset')}</dt>
				<dd class={[value, 'm-0 text-balance']}>{reset}</dd>
			</div>
		{/if}
	</dl>
	{#if note}<p class="surface-well rounded-2xl px-4 py-2.5 text-sm [overflow-wrap:anywhere]" data-testid="seats-note">{note}</p>{/if}
	<p class="text-sm font-medium" data-testid="seats-summary" aria-label="{t('seats.summaryLabel')}: {summaryText(counts)}">{summaryText(counts)}</p>
</section>

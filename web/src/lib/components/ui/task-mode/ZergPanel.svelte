<script lang="ts">
	import { Button } from '#lib/components/ui/button/index.js';
	import { t } from '#lib/i18n/index.js';
	import ZergFacts from './ZergFacts.svelte';
	import ZergSurface from './ZergSurface.svelte';

	/** The open Zerg card: title, what it means, the critters, the reported numbers and the one way to end it. */
	let {
		agents,
		quotaPercent,
		note,
		lock,
		busy = false,
		onend
	}: {
		agents?: number | null;
		quotaPercent?: number | null;
		/** When the numbers were reported. */
		note?: string;
		/** Why this person cannot end it. */
		lock?: string;
		busy?: boolean;
		/** Without it there is no key to end the Zerg. */
		onend?: () => void;
	} = $props();
</script>

<div class="flex flex-wrap items-center justify-between gap-2">
	<h3 class="text-xl font-bold">{t('mode.zergName')}</h3>
	<span class="zerg-priority">{t('mode.zergTag')}</span>
</div>
<p class="text-sm">{t('mode.hint.zerg')}</p>
<ZergSurface strip />
<ZergFacts {agents} {quotaPercent} {note} />
{#if onend}
	<Button variant="outline" class="zerg-end self-start" loading={busy} data-testid="zerg-end" onclick={onend}>{t('mode.end')}</Button>
{:else if lock}
	<p class="text-xs" data-testid="mode-lock">{lock}</p>
{/if}

<style>
	.zerg-priority {
		border-radius: 9px;
		background: var(--zerg-lime);
		color: var(--zerg-lime-ink);
		padding: 0.25rem 0.625rem;
		font: 700 0.75rem/1.2 var(--font-mono);
	}
	:global([data-slot='button'].zerg-end) {
		border: 0;
		background: var(--zerg-ink);
		color: var(--zerg-edge);
	}
	:global([data-slot='button'].zerg-end:hover) {
		background: var(--zerg-ink-hover);
		color: var(--zerg-edge);
	}
</style>

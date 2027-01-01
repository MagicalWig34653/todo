<script lang="ts">
	import { t } from '#lib/i18n/index.js';

	/** The mode of a card as a short mark in lists and boards; nothing for a normal card. */
	let { mode }: { mode?: 'fast' | 'zerg' | null } = $props();
</script>

{#if mode === 'zerg'}
	<span class="zerg-tag" data-testid="mode-tag" data-mode="zerg">{t('mode.zergName')} · {t('mode.zergTag')}</span>
{:else if mode === 'fast'}
	<span class="rounded-tag border-foreground text-foreground inline-flex items-center border px-2 py-0.5 font-mono text-xs font-semibold whitespace-nowrap" data-testid="mode-tag" data-mode="fast">{t('mode.fast')}</span>
{/if}

<style>
	.zerg-tag {
		display: inline-flex;
		border-radius: 9px;
		background: var(--zerg-lime);
		color: var(--zerg-lime-ink);
		padding: 0.25rem 0.5625rem;
		font: 700 0.75rem/1.2 var(--font-mono);
		white-space: nowrap;
	}
</style>

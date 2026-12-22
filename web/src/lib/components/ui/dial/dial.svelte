<script lang="ts">
	import { t } from '#lib/i18n/index.js';
	import { cn } from '#lib/utils.js';

	/**
	 * Round progress: a ring of dots around a moulded knob that shows the number. The latest filled dot carries the signal
	 * colour; the value is in the ARIA attributes, so the dots are never the only carrier.
	 */
	let { percent, label, loading = false, class: className }: { percent: number; label: string; loading?: boolean; class?: string } = $props();

	const DOTS = 32;
	const filled = $derived(loading || percent <= 0 ? 0 : Math.max(1, Math.round((Math.min(100, percent) / 100) * DOTS)));
	// Open at the bottom: 270 degrees, starting bottom left.
	const points = Array.from({ length: DOTS }, (_, i) => {
		const angle = ((135 + (i * 270) / (DOTS - 1)) * Math.PI) / 180;
		return { x: 50 + 45 * Math.cos(angle), y: 50 + 45 * Math.sin(angle) };
	});
</script>

<div
	data-slot="dial"
	class={cn('relative mx-auto aspect-square w-44 max-w-full', className)}
	role="progressbar"
	aria-label={label}
	aria-valuemin={0}
	aria-valuemax={100}
	aria-valuenow={loading ? undefined : percent}
	aria-busy={loading || undefined}
>
	<svg viewBox="0 0 100 100" class="absolute inset-0 size-full" aria-hidden="true">
		{#each points as point, i (i)}
			<circle cx={point.x} cy={point.y} r="2.2" class={[loading ? 'busy-pending fill-dot-off' : i >= filled ? 'fill-dot-off' : i === filled - 1 && filled < DOTS ? 'fill-signal' : 'fill-foreground']} data-on={i < filled ? '' : undefined} />
		{/each}
	</svg>
	<div class="surface-key absolute inset-[16%] flex items-center justify-center rounded-full shadow-[inset_0_1px_0_var(--key-highlight),0_4px_0_var(--key-rim),0_10px_16px_-4px_var(--drop)]" aria-hidden="true">
		<span class="text-4xl font-extralight tracking-tight tabular-nums">{loading ? '–' : percent}<span class="text-base">%</span></span>
	</div>
	{#if loading}<span class="sr-only" role="status">{t('common.loading')}</span>{/if}
</div>

<script lang="ts">
	import { t } from '#lib/i18n/index.js';
	import { cn } from '#lib/utils.js';
	import { dialDots } from '../dot-display/matrix.js';

	/** Progress as a knob in a ring of dots. The number is the information, the dots are decoration to it. */
	let {
		percent,
		label,
		caption,
		loading = false,
		ink = false,
		class: className,
		...rest
	}: { percent: number; label: string; caption?: string; loading?: boolean; ink?: boolean; class?: string; 'data-testid'?: string } = $props();

	const COUNT = 31;
	const dots = Array.from({ length: COUNT }, (_, i) => {
		const angle = ((-225 + i * 9) * Math.PI) / 180;
		return { x: 80 + 68 * Math.cos(angle), y: 80 + 68 * Math.sin(angle) };
	});
	const value = $derived(Math.round(Math.min(100, Math.max(0, percent))));
	const lit = $derived(loading ? { filled: 0, next: -1 } : dialDots(value, COUNT));
</script>

<div
	data-slot="dial"
	class={cn('relative h-[150px] w-40 shrink-0', className)}
	role="progressbar"
	aria-label={label}
	aria-valuemin={0}
	aria-valuemax={100}
	aria-valuenow={loading ? undefined : value}
	aria-valuetext={loading ? t('common.loading') : caption ? `${value} %, ${caption}` : `${value} %`}
	aria-busy={loading || undefined}
	{...rest}
>
	<svg class="absolute top-0 left-0 size-40" viewBox="0 0 160 160" aria-hidden="true">
		{#each dots as dot, i (i)}
			<circle cx={dot.x} cy={dot.y} r="3.3" class={[i === lit.next ? 'fill-signal' : i < lit.filled ? (ink ? 'fill-tick-on' : 'fill-ui-accent') : 'fill-dot-off', loading && 'busy-pending']} style:--i={i % 4} />
		{/each}
	</svg>
	<div class="surface-key absolute top-7 left-7 flex size-26 flex-col items-center justify-center rounded-full shadow-[inset_0_1px_0_var(--key-highlight),0_5px_0_var(--key-rim),0_14px_20px_-4px_var(--drop)]" aria-hidden="true">
		<span class="type-dot text-[2.125rem] leading-none tabular-nums">{#if loading}–{:else}{value}<small class="font-sans text-base font-light tracking-normal"> %</small>{/if}</span>
		{#if caption && !loading}<span class="text-muted-foreground mt-1 max-w-22 text-center font-mono text-xs leading-tight">{caption}</span>{/if}
	</div>
</div>

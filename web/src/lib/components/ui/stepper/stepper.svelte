<script lang="ts">
	import type { HTMLAttributes } from 'svelte/elements';
	import Minus from '@lucide/svelte/icons/minus';
	import Plus from '@lucide/svelte/icons/plus';
	import { Button } from '#lib/components/ui/button/index.js';
	import { t } from '#lib/i18n/index.js';
	import { cn } from '#lib/utils.js';

	/** A small count between two keys. At a limit the key that would pass it is marked unavailable, but keeps the focus. */
	let {
		value = $bindable(),
		min = 0,
		max = 99,
		label,
		disabled = false,
		class: className,
		...rest
	}: Omit<HTMLAttributes<HTMLDivElement>, 'children'> & { value: number; min?: number; max?: number; label: string; disabled?: boolean } = $props();
</script>

<div data-slot="stepper" class={cn('grid w-fit grid-cols-[3rem_4rem_3rem] items-center', className)} role="group" aria-label={label} {...rest}>
	<Button variant="secondary" size="icon-lg" class="w-12 aria-disabled:cursor-default aria-disabled:opacity-50" aria-label={t('stepper.less')} {disabled} aria-disabled={value <= min || undefined} onclick={() => (value = Math.max(min, value - 1))}><Minus aria-hidden="true" /></Button>
	<output class={cn('text-center text-[2rem] leading-none font-light tabular-nums', disabled && 'text-muted-foreground')} aria-live="polite">{value}</output>
	<Button variant="secondary" size="icon-lg" class="w-12 aria-disabled:cursor-default aria-disabled:opacity-50" aria-label={t('stepper.more')} {disabled} aria-disabled={value >= max || undefined} onclick={() => (value = Math.min(max, value + 1))}><Plus aria-hidden="true" /></Button>
</div>

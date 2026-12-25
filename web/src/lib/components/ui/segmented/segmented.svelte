<script lang="ts" generics="T extends string">
	import type { Snippet } from 'svelte';
	import { t } from '#lib/i18n/index.js';
	import { DotGlyph, type GlyphName } from '#lib/components/ui/dot-glyph/index.js';
	import { cn } from '#lib/utils.js';

	/**
	 * Switch between a few views or values: the chosen one is a raised thumb that slides over. All segments are equally wide,
	 * so the thumb needs no measuring. `extra` adds a mark behind a label.
	 * With `glyph` a segment shows a dot sign instead of the label; the label then describes it (hover, keyboard focus, screen
	 * reader) and `tone` colours the sign while it is chosen or hovered. A `null` option is an empty place, marked by a small dot.
	 * With `tabs` it is the tab list of a page: one key in the tab order, arrows, Home and End move and choose.
	 * Text switches clip sideways: the thumb glides far outside for a moment when the keys rearrange.
	 * With `toggle` pressing a key reports it even when chosen, for a single key that switches something on and off.
	 */
	let {
		options,
		value = $bindable(),
		label,
		disabled = false,
		loading = false,
		wrap = false,
		extra,
		tabs,
		toggle = false,
		class: className,
		onchange,
		onpeek
	}: {
		options: ({ value: T; label: string; disabled?: boolean; testid?: string; /** Spoken name where the label alone says too little. */ name?: string; glyph?: GlyphName; tone?: 'get' | 'put' | 'delete' | 'conflict'; lit?: boolean } | null)[];
		/** `undefined`: a mixed choice, no thumb; `lit` options are partly chosen. */
		value: T | undefined;
		label: string;
		disabled?: boolean;
		loading?: boolean;
		/** Two per row where the surrounding `@container` is narrower than 30rem, for long labels that would be cut off side by side. */
		wrap?: boolean;
		extra?: Snippet<[T]>;
		/** `idPrefix-value` on every tab, `controls` the panel it shows, `testid` on the list. */
		tabs?: { idPrefix?: string; controls?: string; testid?: string };
		toggle?: boolean;
		class?: string;
		onchange?: (value: T) => void;
		/** Pointer or keyboard focus reaches a key, before it is chosen (to read ahead). */
		onpeek?: (value: T) => void;
	} = $props();

	/** Stacked: the labels do not fit side by side (large text), so every segment gets its own row instead of being cut off. */
	let stacked = $state(false);
	let root = $state<HTMLElement>();
	$effect(() => {
		if (!root || signs) return;
		const node = root;
		const measure = () => {
			const widest = Math.max(0, ...[...node.querySelectorAll<HTMLElement>('[data-label]')].map((label) => label.scrollWidth));
			// The padding of a segment is what the label cannot use; 10 px for the well, 1 px for rounding.
			const button = node.querySelector('button');
			const style = button && getComputedStyle(button);
			const padding = style ? parseFloat(style.paddingLeft) + parseFloat(style.paddingRight) : 0;
			// With `wrap` two keys share a row where the container is narrower than 30rem (the same limit as the styles).
			const narrow = wrap && (node.parentElement?.clientWidth ?? 0) < 30 * parseFloat(getComputedStyle(document.documentElement).fontSize);
			const columns = narrow ? 2 : options.length;
			stacked = widest > 0 && node.clientWidth > 0 && columns * (widest + padding) + 10 > node.clientWidth + 1;
		};
		const observer = new ResizeObserver(measure);
		observer.observe(node);
		node.querySelectorAll('[data-label]').forEach((label) => observer.observe(label));
		// A stacked control can hold its container narrow (shrink-wrapped head), so a wider window would not reach the
		// observer: try side by side again, the observer measures the result.
		let width = window.innerWidth;
		const widened = () => {
			if (window.innerWidth > width) stacked = false;
			width = window.innerWidth;
		};
		window.addEventListener('resize', widened);
		return () => {
			observer.disconnect();
			window.removeEventListener('resize', widened);
		};
	});

	// An empty place has no value either: a mixed choice must not match it.
	const index = $derived(value === undefined ? -1 : options.findIndex((o) => o?.value === value));
	const signs = $derived(options.some((o) => o?.glyph));
	function choose(next: T) {
		if (toggle) return onchange?.(next);
		if (next === value) return;
		value = next;
		onchange?.(next);
	}
	const places = $derived(options.filter((o) => o !== null));
	const keys = () => [...(root?.querySelectorAll<HTMLButtonElement>('button') ?? [])];
	/** The key in the tab order of a tab list: the chosen one, otherwise the first. */
	const entry = $derived(places.find((o) => o.value === value)?.value ?? places[0]?.value);

	export function focus(target: T) {
		keys()[places.findIndex((o) => o.value === target)]?.focus();
	}

	function onkeydown(e: KeyboardEvent) {
		if (!tabs || e.altKey || e.ctrlKey || e.metaKey) return;
		const at = keys().indexOf(e.currentTarget as HTMLButtonElement);
		const n = places.length;
		const next = e.key === 'ArrowRight' ? (at + 1) % n : e.key === 'ArrowLeft' ? (at - 1 + n) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1;
		if (at < 0 || next < 0) return;
		e.preventDefault();
		choose(places[next].value);
		keys()[next]?.focus();
	}
</script>

<div
	bind:this={root}
	data-slot="segmented"
	data-stacked={stacked || undefined}
	class={cn('surface-well relative inline-grid max-w-full min-w-0 auto-cols-fr grid-flow-col rounded-[0.9375rem] p-[5px]', signs ? 'auto-cols-[44px]' : 'overflow-x-clip', wrap && !stacked && '@max-[30rem]:grid-flow-row @max-[30rem]:grid-cols-2', stacked && 'grid w-full grid-flow-row grid-cols-1', disabled && 'opacity-50', className)}
	role={tabs ? 'tablist' : 'group'}
	aria-label={label}
	aria-orientation={tabs ? 'horizontal' : undefined}
	data-testid={tabs?.testid}
	aria-busy={loading || undefined}
>
	{#if index >= 0}
		<i
			class={['surface-key slide-thumb absolute top-[5px] bottom-[8px] left-[5px] rounded-[0.625rem] shadow-[inset_0_1px_0_var(--key-highlight),0_3px_0_var(--key-rim),0_6px_10px_-2px_var(--drop)]', loading && 'busy-pending', wrap && !stacked && 'wrapping', stacked && 'stacked']}
			style:--count={options.length}
			style:--at={index}
			style:--column={index % 2}
			style:--row={Math.floor(index / 2)}
			style:--rows={Math.ceil(options.length / 2)}
			aria-hidden="true"
		></i>
	{/if}
	{#each options as option, place (option?.value ?? place)}
		{#if !option}
			<span class="relative grid h-[max(38px,2.375rem)] place-items-center pb-[3px] pointer-coarse:h-11" data-slot="segmented-absent" aria-hidden="true"
				><i class="bg-muted-foreground size-1 rounded-full opacity-35"></i></span>
		{:else}
		<button
			type="button"
			class={[
				'tactile-flat relative h-[max(38px,2.375rem)] pointer-coarse:h-11 min-w-0 rounded-[0.625rem] disabled:pointer-events-none',
				option.glyph
					? ['sign grid place-items-center pb-[3px]', option.tone ? `tone-${option.tone}` : 'tone-none']
					: 'text-text-2 hover:text-foreground data-[state=hover]:text-foreground aria-pressed:text-foreground aria-selected:text-foreground truncate px-[14px] max-[22rem]:px-1 text-[0.84375rem] font-medium aria-pressed:pb-[3px] aria-pressed:font-semibold aria-selected:pb-[3px] aria-selected:font-semibold'
			]}
			role={tabs ? 'tab' : undefined}
			id={tabs?.idPrefix ? `${tabs.idPrefix}-${option.value}` : undefined}
			aria-selected={tabs ? option.value === value : undefined}
			aria-controls={tabs?.controls}
			tabindex={tabs ? (option.value === entry ? 0 : -1) : undefined}
			aria-pressed={tabs ? undefined : option.value === value ? 'true' : option.lit ? 'mixed' : 'false'}
			aria-label={option.name ?? (option.glyph ? option.label : undefined)}
			data-tip={option.glyph ? option.label : undefined}
			data-testid={option.testid}
			disabled={disabled || loading || option.disabled}
			onclick={() => choose(option.value)}
			{onkeydown}
			onpointerenter={() => onpeek?.(option.value)}
			onfocus={() => onpeek?.(option.value)}
		>
			{#if option.glyph}
				<DotGlyph name={option.glyph} />
			{:else if loading && option.value === value}
				<!-- Same three dots as a loading key: visible even when nothing may move. -->
				<span class="opacity-0" data-label>{option.label}</span>
				<span class="absolute inset-0 flex items-center justify-center gap-1" aria-hidden="true">
					{#each { length: 3 }, i (i)}<i class="busy-dot size-1.5 rounded-full bg-current" style:--i={i}></i>{/each}
				</span>
			{:else}
				<span class="inline-block" data-label>{option.label}{@render extra?.(option.value)}</span>
			{/if}
		</button>
		{/if}
	{/each}
	{#if loading}<span class="sr-only" role="status">{t('common.loading')}</span>{/if}
</div>

<style>
	.slide-thumb {
		width: calc((100% - 10px) / var(--count));
		transform: translateX(calc(var(--at) * 100%));
	}
	/* One per row: the thumb is one row high, 3px short of it for its lip. */
	.slide-thumb.stacked {
		bottom: auto;
		height: calc((100% - 10px) / var(--count) - 3px);
		width: calc(100% - 10px);
		transform: translateY(calc(var(--at) * (100% + 3px)));
	}
	/* Two per row: the thumb is one row high, 3px short of it for its lip. */
	@container (width < 30rem) {
		.slide-thumb.wrapping {
			bottom: auto;
			height: calc((100% - 10px) / var(--rows) - 3px);
			width: calc((100% - 10px) / 2);
			transform: translate(calc(var(--column) * 100%), calc(var(--row) * (100% + 3px)));
		}
	}
	.sign {
		color: var(--text-3);
	}
	.sign:hover,
	.sign[aria-pressed='true'],
	.sign[aria-pressed='mixed'] {
		color: var(--tone, var(--text));
	}
	.tone-get {
		--tone: var(--action-get);
	}
	.tone-put {
		--tone: var(--action-put);
	}
	.tone-delete {
		--tone: var(--action-delete);
	}
	.tone-conflict {
		--tone: var(--action-conflict);
	}
	/* The description: on keyboard focus everywhere, on hover only where a pointer can hover. */
	.sign:focus-visible::before {
		content: attr(data-tip);
	}
	@media (hover: hover) {
		.sign:hover::before {
			content: attr(data-tip);
		}
	}
	.sign:focus-visible::before,
	.sign:hover::before {
		position: absolute;
		bottom: calc(100% + 9px);
		left: 50%;
		z-index: 9;
		translate: -50% 0;
		padding: 8px 10px;
		border-radius: 9px;
		background: var(--text);
		color: var(--raised);
		font: 500 0.78125rem/1.25 var(--font-sans);
		white-space: nowrap;
		pointer-events: none;
	}
	/* Phones only: the description wraps, and at the right end opens inwards, so it never widens the page. */
	@media (width < 40rem) {
		.sign:focus-visible::before,
		.sign:hover::before {
			width: max-content;
			max-width: 10.5rem;
			text-align: center;
			white-space: normal;
		}
		.sign:last-of-type:focus-visible::before,
		.sign:last-of-type:hover::before {
			right: 0;
			left: auto;
			translate: none;
		}
	}
</style>

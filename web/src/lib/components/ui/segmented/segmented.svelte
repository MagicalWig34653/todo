<script lang="ts" generics="T extends string">
	import { flushSync, type Snippet } from 'svelte';
	import { t } from '#lib/i18n/index.js';
	import { DotGlyph, type GlyphName } from '#lib/components/ui/dot-glyph/index.js';
	import { cn } from '#lib/utils.js';

	/**
	 * Switch between a few views or values: the chosen one is a raised thumb that slides over. All segments are equally wide,
	 * so the thumb needs no measuring. `extra` adds a mark behind a label.
	 * With `glyph` a segment shows a dot sign instead of the label; the label then describes it (hover, keyboard focus, screen
	 * reader) and `tone` colours the sign while it is chosen or hovered. A `null` option is an empty place, marked by a small dot.
	 */
	let {
		options,
		value = $bindable(),
		label,
		disabled = false,
		loading = false,
		wrap = false,
		extra,
		class: className,
		onchange
	}: {
		options: ({ value: T; label: string; disabled?: boolean; testid?: string; glyph?: GlyphName; tone?: 'get' | 'put' | 'delete' | 'conflict'; lit?: boolean } | null)[];
		/** `undefined`: a mixed choice, no thumb; `lit` options are partly chosen. */
		value: T | undefined;
		label: string;
		disabled?: boolean;
		loading?: boolean;
		/** Two per row where the surrounding `@container` is narrower than 30rem, for long labels that would be cut off side by side. */
		wrap?: boolean;
		extra?: Snippet<[T]>;
		class?: string;
		onchange?: (value: T) => void;
	} = $props();

	/** Stacked: the labels do not fit side by side (large text), so every segment gets its own row instead of being cut off. */
	let stacked = $state(false);
	let root = $state<HTMLElement>();
	// A segment that is added later (a tab that arrives with the data) has to be measured too.
	const count = $derived(options.length);
	$effect(() => {
		if (!root || signs || !count) return;
		const node = root;
		// Always judged from the side-by-side layout: a stacked control shrinks its surroundings and would never unstack.
		// Each label against its own segment, so that rounding does not add up over the segments.
		const measure = () => {
			stacked = false;
			flushSync();
			stacked = [...node.querySelectorAll<HTMLElement>('[data-label]')].some((label) => {
				const segment = label.closest('button')!;
				const style = getComputedStyle(segment);
				// Unrounded widths: rounded ones hide an overflow of a pixel, which already cuts the word.
				const room = segment.getBoundingClientRect().width - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
				return segment.clientWidth > 0 && label.getBoundingClientRect().width > room + 0.5;
			});
		};
		// One frame later: changing sizes inside the observer's own callback raises its loop error.
		let frame = 0;
		const observer = new ResizeObserver(() => {
			cancelAnimationFrame(frame);
			frame = requestAnimationFrame(measure);
		});
		observer.observe(node);
		// The stacked control only grows with its surroundings, never by itself.
		if (node.parentElement) observer.observe(node.parentElement);
		node.querySelectorAll('[data-label]').forEach((label) => observer.observe(label));
		return () => {
			cancelAnimationFrame(frame);
			observer.disconnect();
		};
	});

	// An empty place has no value either: a mixed choice must not match it.
	const index = $derived(value === undefined ? -1 : options.findIndex((o) => o?.value === value));
	const signs = $derived(options.some((o) => o?.glyph));
	function choose(next: T) {
		if (next === value) return;
		value = next;
		onchange?.(next);
	}
</script>

<div
	bind:this={root}
	data-slot="segmented"
	data-stacked={stacked || undefined}
	class={cn('surface-well relative inline-grid max-w-full min-w-0 auto-cols-fr grid-flow-col rounded-[0.9375rem] p-[5px]', signs && 'auto-cols-[44px]', wrap && !stacked && '@max-[30rem]:grid-flow-row @max-[30rem]:grid-cols-2', stacked && 'grid w-full grid-flow-row grid-cols-1', disabled && 'opacity-50', className)}
	role="group"
	aria-label={label}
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
					: 'text-text-2 hover:text-foreground data-[state=hover]:text-foreground aria-pressed:text-foreground truncate px-[14px] max-[22rem]:px-1 text-[0.84375rem] font-medium aria-pressed:pb-[3px] aria-pressed:font-semibold'
			]}
			aria-pressed={option.value === value ? 'true' : option.lit ? 'mixed' : 'false'}
			aria-label={option.glyph ? option.label : undefined}
			data-tip={option.glyph ? option.label : undefined}
			data-testid={option.testid}
			disabled={disabled || loading || option.disabled}
			onclick={() => choose(option.value)}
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

<script lang="ts">
	import { untrack } from 'svelte';
	import { t } from '#lib/i18n/index.js';
	import { cn } from '#lib/utils.js';
	import { columnValues, dotRadius, REACH, ROWS, SPACING, springStep, type Dot } from './matrix.js';

	/**
	 * Dark dot screen: a key figure and its series as dots. Frames are only drawn while something moves (new data, pointer,
	 * loading wave); at rest nothing runs. The figure and the label carry the information, the dots are decoration to them.
	 */
	let {
		series = [],
		value,
		label,
		summary,
		empty,
		error,
		loading = false,
		highlight = 1,
		class: className
	}: {
		series?: number[];
		value: number;
		label: string;
		/** What the picture shows, for screen readers. */
		summary?: string;
		empty?: string;
		error?: string;
		loading?: boolean;
		/** How many of the latest series entries carry the signal colour. */
		highlight?: number;
		class?: string;
	} = $props();

	let canvas = $state<HTMLCanvasElement | null>(null);
	const message = $derived(error ?? (!loading && series.every((v) => v <= 0) ? empty : undefined));
	const HEIGHT = ROWS * SPACING + 6;
	let dots: Dot[] = [];
	let columns = 0;
	let pointer = { x: -999, y: -999 };
	let frame = 0;
	let born = 0;
	let calm = false;

	function draw(now: number) {
		frame = 0;
		const context = canvas?.getContext('2d');
		if (!canvas || !context) return;
		const style = getComputedStyle(canvas);
		const ink = style.getPropertyValue('--screen-ink');
		const signal = style.getPropertyValue('--signal');
		const rest = style.getPropertyValue('--screen-dot');
		const data = message ? [] : series;
		const values = columnValues(data, columns);
		const signalFrom = columns - Math.round((columns * highlight) / Math.max(1, data.length));
		const width = canvas.clientWidth;
		context.clearRect(0, 0, width, HEIGHT);
		const age = now - born;
		const wave = loading && !calm;
		let moving = wave;
		for (let i = 0; i < dots.length; i++) {
			const column = i % columns;
			const row = Math.floor(i / columns);
			const x = SPACING / 2 + column * SPACING;
			const y = HEIGHT - SPACING / 2 - row * SPACING;
			let goal = loading ? 2 : dotRadius(row, values[column]);
			if (wave) goal += Math.max(0, Math.sin(now / 170 - column * 0.35)) * 2;
			if (!calm && age < column * 9 + row * 22) goal = 1;
			const near = Math.hypot(x - pointer.x, y - pointer.y);
			if (near < REACH) goal += (1 - near / REACH) * (goal > 3 ? 1.6 : 2.4);
			const next = calm ? { r: goal, v: 0, settled: true } : springStep(dots[i], goal);
			dots[i] = next;
			if (!next.settled || (!calm && age < column * 9 + row * 22)) moving = true;
			const filled = !loading && next.r > 1.7 && row < values[column];
			context.fillStyle = filled ? (column >= signalFrom ? signal : ink) : rest;
			context.beginPath();
			context.arc(x, y, Math.max(0.8, Math.min(6, next.r)), 0, Math.PI * 2);
			context.fill();
		}
		canvas.dataset.moving = String(moving);
		if (moving) kick();
	}
	function kick() {
		if (!frame) frame = requestAnimationFrame(draw);
	}

	function resize() {
		if (!canvas) return;
		const ratio = window.devicePixelRatio || 1;
		const width = canvas.clientWidth;
		canvas.width = width * ratio;
		canvas.height = HEIGHT * ratio;
		canvas.getContext('2d')?.setTransform(ratio, 0, 0, ratio, 0, 0);
		columns = Math.floor(width / SPACING);
		dots = Array.from({ length: columns * ROWS }, (_, i) => dots[i] ?? { r: 1, v: 0 });
		kick();
	}

	$effect(() => {
		if (!canvas) return;
		calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
		born = performance.now();
		const observer = new ResizeObserver(() => resize());
		observer.observe(canvas);
		return () => {
			observer.disconnect();
			cancelAnimationFrame(frame);
			frame = 0;
		};
	});
	$effect(() => {
		// New data builds up column by column.
		void [series.join(), loading, message];
		untrack(() => {
			born = performance.now();
			kick();
		});
	});

	function move(event: PointerEvent) {
		if (event.pointerType === 'touch' || !canvas) return;
		const box = canvas.getBoundingClientRect();
		pointer = { x: event.clientX - box.left, y: event.clientY - box.top };
		kick();
	}
	function leave() {
		pointer = { x: -999, y: -999 };
		kick();
	}
</script>

<figure
	data-slot="dot-display"
	class={cn('surface-screen m-[5px] grid items-center gap-4 rounded-2xl px-4 py-3.5 sm:grid-cols-[auto_1fr]', className)}
	aria-busy={loading || undefined}
>
	<figcaption class="min-w-[min(7.5rem,100%)]">
		<span class="block text-[4.25rem] leading-none font-extralight tracking-[-0.05em] tabular-nums">{loading || error ? '–' : value}</span>
		<span class="text-screen-ink-2 text-[0.8125rem]">{label}</span>
		{#if loading}<span class="sr-only" role="status">{t('common.loading')}</span>{/if}
		{#if message}<span class="text-screen-ink mt-1 block max-w-[16rem] text-[0.8125rem]" role={error ? 'alert' : undefined}>{message}</span>{/if}
	</figcaption>
	<canvas bind:this={canvas} class="block w-full min-w-0 touch-pan-y" style:height={`${HEIGHT}px`} aria-hidden="true" onpointermove={move} onpointerleave={leave}></canvas>
	{#if summary}<p class="sr-only">{summary}</p>{/if}
</figure>

<script module lang="ts">
	// Named dot screens that have been shown since the app was opened: they stand at once when they come back.
	const built = new Set<string>();
</script>

<script lang="ts">
	import { untrack, type Snippet } from 'svelte';
	import { t } from '#lib/i18n/index.js';
	import { cn } from '#lib/utils.js';
	import { columnValues, dotRadius, plannedFrom, REACH, ROWS, SPACING, springStep, type Dot } from './matrix.js';

	/**
	 * Dark dot screen: a key figure and its series as dots. Frames are only drawn while something moves (new data, pointer,
	 * loading wave); at rest nothing runs. The figure and the label carry the information, the dots are decoration to them.
	 * The dots build up column by column on the first showing and when `period` changes; new numbers only move their own dots.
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
		planned = [],
		late = [],
		labels = [],
		name,
		period = '',
		children,
		class: className,
		...rest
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
		/** What is still to come, after the series: hollow dots behind a "today" line. */
		planned?: number[];
		/** Per series entry: how many of its items were late (diamonds, not only another colour). */
		late?: number[];
		/** Axis under the dots, evenly spread. */
		labels?: string[];
		/** Remembers the build-up across visits; without it every new instance builds up. */
		name?: string;
		/** The time range shown; switching it builds up again. */
		period?: string;
		/** More figures under the number (e.g. StatList). */
		children?: Snippet;
		class?: string;
		'data-testid'?: string;
	} = $props();

	let canvas = $state<HTMLCanvasElement | null>(null);
	const message = $derived(error ?? (!loading && series.every((v) => v <= 0) ? empty : undefined));
	const HEIGHT = ROWS * SPACING + 6;
	let dots: Dot[] = [];
	let columns = 0;
	let pointer = { x: -999, y: -999 };
	let frame = 0;
	let born = -Infinity;
	/** The period drawn last by this instance; null before the first drawing. */
	let drawn: string | null = null;
	let calm = false;
	let today = $state<number | null>(null);

	// Without the wide gamut colour space the canvas clips the Display P3 tokens to sRGB.
	const context2d = () => canvas?.getContext('2d', { colorSpace: 'display-p3' });

	function draw(now: number) {
		frame = 0;
		const context = context2d();
		if (!canvas || !context) return;
		const style = getComputedStyle(canvas);
		const ink = style.getPropertyValue('--screen-ink');
		const signal = style.getPropertyValue('--signal');
		const rest = style.getPropertyValue('--screen-dot');
		const alert = style.getPropertyValue('--alert');
		const hollow = style.getPropertyValue('--screen-ink-2');
		const data = message ? [] : series;
		const ahead = message || loading ? [] : planned;
		const values = columnValues([...data, ...ahead], columns);
		const from = plannedFrom(data.length, ahead.length, columns);
		const signalFrom = from - Math.round((from * highlight) / Math.max(1, data.length));
		const width = canvas.clientWidth;
		context.clearRect(0, 0, width, HEIGHT);
		let still = calm;
		if (dots.length && !loading && drawn !== period) {
			if (drawn === null && name && built.has(name)) still = true;
			else born = now;
			drawn = period;
			if (name) built.add(name);
		}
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
			if (!still && age < column * 9 + row * 22) goal = 1;
			const near = Math.hypot(x - pointer.x, y - pointer.y);
			if (near < REACH) goal += (1 - near / REACH) * (goal > 3 ? 1.6 : 2.4);
			const next = still ? { r: goal, v: 0, settled: true } : springStep(dots[i], goal);
			dots[i] = next;
			if (!next.settled || (!still && age < column * 9 + row * 22)) moving = true;
			const filled = !loading && next.r > 1.7 && row < values[column];
			const radius = Math.max(0.8, Math.min(6, next.r));
			context.beginPath();
			if (filled && column >= from) {
				context.strokeStyle = hollow;
				context.lineWidth = 1.4;
				context.arc(x, y, radius - 0.7, 0, Math.PI * 2);
				context.stroke();
				continue;
			}
			// Late items are the top dots of the first column of their entry.
			const entry = Math.floor((column * (data.length + ahead.length)) / columns);
			const first = column === Math.ceil((entry * columns) / (data.length + ahead.length));
			const overdue = filled && first && row >= values[column] - (late[entry] ?? 0);
			context.fillStyle = overdue ? alert : filled ? (column >= signalFrom ? signal : ink) : rest;
			if (overdue) {
				context.moveTo(x, y - radius * 1.2);
				context.lineTo(x + radius * 1.2, y);
				context.lineTo(x, y + radius * 1.2);
				context.lineTo(x - radius * 1.2, y);
			} else context.arc(x, y, radius, 0, Math.PI * 2);
			context.fill();
		}
		today = ahead.length ? from * SPACING : null;
		if (today !== null) {
			context.fillStyle = signal;
			context.fillRect(today - 0.75, 0, 1.5, HEIGHT);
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
		context2d()?.setTransform(ratio, 0, 0, ratio, 0, 0);
		columns = Math.floor(width / SPACING);
		dots = Array.from({ length: columns * ROWS }, (_, i) => dots[i] ?? { r: 1, v: 0 });
		kick();
	}

	$effect(() => {
		if (!canvas) return;
		calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
		const observer = new ResizeObserver(() => resize());
		observer.observe(canvas);
		return () => {
			observer.disconnect();
			cancelAnimationFrame(frame);
			frame = 0;
		};
	});
	// A refresh hands over new arrays with the same numbers: only a change of the content asks for a frame.
	const content = $derived(JSON.stringify([series, planned, late, loading, message, period]));
	$effect(() => {
		void content;
		untrack(kick);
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
	class={cn('surface-screen m-[5px] grid items-center gap-4 rounded-2xl px-4 py-3.5 grid-cols-[minmax(0,1fr)] sm:grid-cols-[auto_minmax(0,1fr)]', className)}
	aria-busy={loading || undefined}
	{...rest}
>
	<figcaption class="min-w-[min(7.5rem,100%)]">
		<span class="type-dot block text-[4.25rem] leading-none tabular-nums">{loading || error ? '–' : value}</span>
		<span class="text-screen-ink-2 text-[0.8125rem]">{label}</span>
		{#if loading}<span class="sr-only" role="status">{t('common.loading')}</span>{/if}
		{#if message}<span class="text-screen-ink mt-1 block max-w-[16rem] text-[0.8125rem]" role={error ? 'alert' : undefined}>{message}</span>{/if}
		{@render children?.()}
	</figcaption>
	<div class="relative min-w-0 overflow-x-clip">
		<!-- The line of the tag stands from the first frame on; its place along the dots is known only once they are drawn. -->
		{#if planned.length && !message && !loading}
			<span class={cn('bg-signal text-signal-ink mb-1 inline-block -translate-x-1/2 rounded-lg px-2 py-0.5 font-mono text-xs font-semibold', today === null && 'invisible')} style:transform={`translateX(${today ?? 0}px)`}>{t('day.title')}</span>
		{/if}
		<canvas bind:this={canvas} class="block w-full min-w-0 touch-pan-y" style:height={`${HEIGHT}px`} aria-hidden="true" onpointermove={move} onpointerleave={leave}></canvas>
		{#if labels.length}
			<div class="text-screen-ink-2 mt-1 flex justify-between gap-2 font-mono text-xs">
				{#each labels as tick (tick)}<span>{tick}</span>{/each}
			</div>
		{/if}
	</div>
	{#if summary}<p class="sr-only">{summary}</p>{/if}
</figure>

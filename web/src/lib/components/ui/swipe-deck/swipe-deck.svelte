<script lang="ts">
	import type { Snippet } from 'svelte';
	import { swipeAction } from '#lib/decisionStack.js';
	import { cn } from '#lib/utils.js';

	/**
	 * The top card of a pile: up to two edges behind it, and a swipe with mouse or finger (right, left, down). A direction
	 * without a word in `labels` does nothing and shows no stamp. Text fields and elements marked `data-no-swipe` keep their
	 * own gestures. Downwards a finger only swipes from the parts marked `data-swipe-handle`, everywhere else it scrolls.
	 * The buttons stay the way for keyboard and screen reader; this component adds no control of its own.
	 */
	let {
		behind = 0,
		labels,
		onswipe,
		children,
		class: className
	}: { behind?: number; labels: { yes?: string; no?: string; later?: string }; onswipe: (action: 'yes' | 'no' | 'later') => void; children: Snippet; class?: string } = $props();

	let start: { x: number; y: number; id: number; handle: boolean } | null = null;
	let dx = $state(0);
	let dy = $state(0);
	let dragging = $state(false);
	/** A drag that ended on a button must not also press it. */
	let swallow = false;

	const action = $derived(swipeAction(dx, dy));
	const stamp = $derived(action && labels[action] ? { action, text: labels[action] } : null);

	function down(e: PointerEvent) {
		swallow = false;
		const target = e.target as Element;
		if (e.button !== 0 || target.closest('input, textarea, select, [data-no-swipe]')) return;
		start = { x: e.clientX, y: e.clientY, id: e.pointerId, handle: e.pointerType === 'mouse' || !!target.closest('[data-swipe-handle]') };
	}
	function move(e: PointerEvent) {
		if (!start || e.pointerId !== start.id) return;
		const x = e.clientX - start.x;
		const y = start.handle ? e.clientY - start.y : 0;
		if (!dragging) {
			if (Math.abs(x) < 8 && Math.abs(y) < 8) return;
			dragging = true;
			(e.currentTarget as Element).setPointerCapture?.(start.id);
		}
		dx = x;
		dy = Math.max(0, y);
	}
	function end(e: PointerEvent, cancelled = false) {
		if (!start || e.pointerId !== start.id) return;
		const done = !cancelled && dragging ? swipeAction(dx, dy) : null;
		swallow = dragging;
		start = null;
		dragging = false;
		dx = 0;
		dy = 0;
		if (done && labels[done]) onswipe(done);
	}
	function click(e: MouseEvent) {
		if (!swallow) return;
		swallow = false;
		e.preventDefault();
		e.stopPropagation();
	}
</script>

<div data-slot="swipe-deck" class={cn('relative isolate', behind > 0 && 'pb-2', behind > 1 && 'pb-4', className)}>
	{#if behind > 1}<div class="surface-module absolute inset-x-6 top-6 bottom-0 -z-20 rounded-[1.625rem] opacity-60" aria-hidden="true"></div>{/if}
	{#if behind > 0}<div class={['surface-module absolute inset-x-3 top-3 -z-10 rounded-[1.625rem] opacity-80', behind > 1 ? 'bottom-2' : 'bottom-0']} aria-hidden="true"></div>{/if}
	<!-- svelte-ignore a11y_no_static_element_interactions, a11y_click_events_have_key_events -->
	<div
		class={['relative touch-pan-y [&_[data-swipe-handle]]:touch-none', dragging ? 'cursor-grabbing select-none' : 'transition-transform duration-200 motion-reduce:transition-none']}
		style:transform={dx || dy ? `translate(${dx}px, ${dy}px) rotate(${dx / 40}deg)` : undefined}
		data-testid="swipe-card"
		onpointerdown={down}
		onpointermove={move}
		onpointerup={(e) => end(e)}
		onpointercancel={(e) => end(e, true)}
		onclickcapture={click}
		ondragstart={(e) => e.preventDefault()}
	>
		{@render children()}
		{#if stamp}
			<span
				class={['surface-screen pointer-events-none absolute top-4 rounded-xl px-4 py-2 text-lg font-bold', stamp.action === 'yes' ? 'left-4' : stamp.action === 'no' ? 'right-4' : 'left-1/2 -translate-x-1/2']}
				aria-hidden="true"
				data-testid="swipe-stamp">{stamp.text}</span
			>
		{/if}
	</div>
</div>

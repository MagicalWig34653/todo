<script lang="ts">
	import { cn } from '#lib/utils.js';

	/**
	 * The right edge of a column that can be made wider or narrower: drag with mouse or finger, arrow keys in steps, Home
	 * and End to the limits, Enter or a double click back to the standard width. It lies on the edge of its positioned
	 * parent, reaching mostly outward so it covers little of the column; only a grip on the edge shows (on hover, focus and while dragging, always on touch screens).
	 */
	interface Props {
		value: number;
		min: number;
		max: number;
		step?: number;
		label: string;
		/** Tooltip: how to use it. */
		hint?: string;
		valueText?: string;
		/** Every new width, also while dragging. */
		onresize: (value: number) => void;
		/** The width is chosen: the drag has ended or a key has moved it. */
		oncommit?: () => void;
		onreset: () => void;
		class?: string;
	}
	let { value, min, max, step = 16, label, hint, valueText, onresize, oncommit, onreset, class: className }: Props = $props();

	/** Pointer travel before a press counts as a drag, so a click or double click never changes the width. */
	const SLOP = 3;
	let drag = $state<{ pointer: number; x: number; value: number; moved: boolean; changed: boolean }>();

	/** Unchanged widths are not reported: at a limit of a narrow window the wider choice of another window stays stored. */
	function resize(next: number) {
		const clamped = Math.round(Math.min(max, Math.max(min, next)));
		if (clamped === value) return false;
		onresize(clamped);
		return true;
	}
	function down(e: PointerEvent) {
		if (e.button !== 0 || drag) return;
		e.preventDefault(); // no text selection while dragging
		(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
		drag = { pointer: e.pointerId, x: e.clientX, value, moved: false, changed: false };
	}
	function move(e: PointerEvent) {
		if (e.pointerId !== drag?.pointer) return;
		const dx = e.clientX - drag.x;
		if (!drag.moved && Math.abs(dx) < SLOP) return;
		drag.moved = true;
		if (resize(drag.value + dx)) drag.changed = true;
	}
	function end(e: PointerEvent) {
		if (e.pointerId !== drag?.pointer) return;
		if (drag.changed) oncommit?.();
		drag = undefined;
	}
	function key(e: KeyboardEvent) {
		if (e.altKey || e.ctrlKey || e.metaKey) return;
		const next = { ArrowLeft: value - step, ArrowRight: value + step, Home: min, End: max }[e.key];
		if (next === undefined && e.key !== 'Enter') return;
		e.preventDefault();
		if (next === undefined) onreset();
		else if (resize(next)) oncommit?.();
	}
</script>

<!-- A focusable separator is the ARIA window splitter, an interactive widget. -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
<div
	data-slot="resize-handle"
	role="separator"
	aria-orientation="vertical"
	aria-label={label}
	aria-valuenow={value}
	aria-valuemin={min}
	aria-valuemax={max}
	aria-valuetext={valueText}
	title={hint}
	tabindex="0"
	data-dragging={drag ? '' : undefined}
	class={cn('group/resize absolute inset-y-0 -right-4 z-10 w-5 cursor-col-resize touch-none outline-none select-none pointer-coarse:-right-5 pointer-coarse:w-7', className)}
	onpointerdown={down}
	onpointermove={move}
	onpointerup={end}
	onpointercancel={end}
	onlostpointercapture={end}
	onkeydown={key}
	ondblclick={onreset}
>
	<span
		class="bg-muted-foreground group-focus-visible/resize:bg-foreground group-data-dragging/resize:bg-foreground absolute top-1/2 left-0.5 h-10 w-1 -translate-y-1/2 rounded-full pointer-coarse:left-1.5 opacity-0 transition-[opacity,height] group-hover/resize:opacity-100 group-focus-visible/resize:h-16 group-focus-visible/resize:opacity-100 group-data-dragging/resize:h-16 group-data-dragging/resize:opacity-100 motion-reduce:transition-none pointer-coarse:opacity-60"
		aria-hidden="true"
	></span>
</div>

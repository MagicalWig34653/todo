<script lang="ts">
	import { Button } from '#lib/components/ui/button/index.js';
	import { flushSync, type Snippet } from 'svelte';
	import Minus from '@lucide/svelte/icons/minus';
	import Plus from '@lucide/svelte/icons/plus';
	import { t } from '#lib/i18n/index.js';
	import { clampScale, fitScale, scaleLabel, stepScale, toggleScale } from '#lib/zoom.js';

	/**
	 * The one zoom pane of the file viewer (card 992DDF0D): the content starts fitted to the width, zooms in fixed steps (100 %,
	 * 200 %, plus/minus), with two fingers and with a double tap. Only the content zooms, never the page: the pane scrolls
	 * itself (long pictures vertically, zoomed ones sideways) and holds back the browser's page zoom.
	 * The PDF view uses the same pane (card 98722EC1): it gives the page width at 100 % as `naturalWidth` and draws itself at
	 * the `width` the snippet receives.
	 */
	let {
		naturalWidth,
		children,
		label,
		onclose,
		onnavigate
	}: {
		/** Width of the content at 100 % in CSS px; 0 while unknown (nothing is shown yet). */
		naturalWidth: number;
		/** Draws the content at the given width in CSS px. */
		children: Snippet<[number]>;
		/** Accessible name of the pane (the file). */
		label: string;
		/** Called after a swipe down from the top of the content. */
		onclose?: () => void;
		/** Previous (-1) or next (1) picture: by a swipe sideways or the arrow keys while the content is fitted to the width. */
		onnavigate?: (dir: -1 | 1) => void;
	} = $props();

	let pane = $state<HTMLDivElement | null>(null);
	let paneWidth = $state(0);
	/** null = fit to the width. */
	let chosen = $state<number | null>(null);

	const fit = $derived(fitScale(paneWidth, naturalWidth));
	const scale = $derived(chosen === null ? fit : clampScale(chosen, fit));
	const width = $derived(Math.round(naturalWidth * scale));
	const text = $derived(scaleLabel(scale, fit, t('files.zoom.fit')));
	const isFit = $derived(scale <= fit * 1.005);

	/** Sets the scale and keeps the content point under (`fx`, `fy`) (pane coordinates) where it is. */
	function zoomTo(next: number, fx?: number, fy?: number) {
		if (!pane || !(naturalWidth > 0)) return;
		const target = clampScale(next, fit);
		const w0 = Math.max(1, width);
		const x = fx ?? pane.clientWidth / 2;
		const y = fy ?? pane.clientHeight / 2;
		const rx = (pane.scrollLeft + x) / Math.max(w0, pane.clientWidth);
		const ry = (pane.scrollTop + y) / pane.scrollHeight;
		chosen = target <= fit * 1.005 ? null : target;
		flushSync();
		pane.scrollLeft = rx * pane.scrollWidth - x;
		pane.scrollTop = ry * pane.scrollHeight - y;
	}
	const step = (dir: 1 | -1) => zoomTo(stepScale(scale, fit, dir));

	// Touch: two fingers pinch, a double tap toggles, a swipe down from the top closes. A single finger scrolls natively.
	let pinch: { dist: number; scale: number } | null = null;
	let lastTap = { at: 0, x: 0, y: 0 };
	let handledTapAt = 0;
	let swipe: { x: number; y: number; top: boolean } | null = null;
	const distance = (a: Touch, b: Touch) => Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
	const local = (cx: number, cy: number) => {
		const r = pane!.getBoundingClientRect();
		return { x: cx - r.left, y: cy - r.top };
	};

	function touchstart(e: TouchEvent) {
		if (e.touches.length === 2) {
			e.preventDefault();
			pinch = { dist: distance(e.touches[0], e.touches[1]), scale };
			swipe = null;
		} else if (e.touches.length === 1) {
			const t0 = e.touches[0];
			swipe = { x: t0.clientX, y: t0.clientY, top: (pane?.scrollTop ?? 1) <= 0 };
		}
	}
	function touchmove(e: TouchEvent) {
		if (!pinch && swipe?.top && e.touches.length === 1) {
			// Swipe down from the very top closes (checked while moving: the browser may cancel the touch once it starts to scroll).
			const dx = e.touches[0].clientX - swipe.x;
			const dy = e.touches[0].clientY - swipe.y;
			if ((pane?.scrollTop ?? 1) <= 0 && dy > 110 && Math.abs(dx) < dy / 2) {
				swipe = null;
				onclose?.();
			}
			return;
		}
		if (!pinch || e.touches.length !== 2) return;
		e.preventDefault();
		const mid = local((e.touches[0].clientX + e.touches[1].clientX) / 2, (e.touches[0].clientY + e.touches[1].clientY) / 2);
		zoomTo(pinch.scale * (distance(e.touches[0], e.touches[1]) / Math.max(1, pinch.dist)), mid.x, mid.y);
	}
	function touchend(e: TouchEvent) {
		if (pinch) {
			if (e.touches.length < 2) pinch = null;
			swipe = null;
			return;
		}
		const t0 = e.changedTouches[0];
		if (!swipe || !t0 || e.touches.length > 0) return;
		const dx = t0.clientX - swipe.x;
		const dy = t0.clientY - swipe.y;
		swipe = null;
		if (isFit && onnavigate && Math.abs(dx) > 70 && Math.abs(dy) < Math.abs(dx) / 2) {
			onnavigate(dx < 0 ? 1 : -1);
		} else if (Math.abs(dx) < 12 && Math.abs(dy) < 12) {
			const now = e.timeStamp;
			if (now - lastTap.at < 320 && Math.hypot(t0.clientX - lastTap.x, t0.clientY - lastTap.y) < 40) {
				e.preventDefault();
				handledTapAt = now;
				lastTap = { at: 0, x: 0, y: 0 };
				const p = local(t0.clientX, t0.clientY);
				zoomTo(toggleScale(scale, fit), p.x, p.y);
			} else lastTap = { at: now, x: t0.clientX, y: t0.clientY };
		}
	}
	function touchcancel() {
		pinch = null;
		swipe = null;
	}
	/** Mouse: double click. A touch double tap already did it (the browser may still send a dblclick after it). */
	function dblclick(e: MouseEvent) {
		if (e.timeStamp - handledTapAt < 700) return;
		const p = local(e.clientX, e.clientY);
		zoomTo(toggleScale(scale, fit), p.x, p.y);
	}
	function keydown(e: KeyboardEvent) {
		if (e.ctrlKey || e.metaKey || e.altKey) return;
		if (e.key === '+' || e.key === '=') (e.preventDefault(), step(1));
		else if (e.key === '-' || e.key === '_') (e.preventDefault(), step(-1));
		else if (e.key === '0') (e.preventDefault(), zoomTo(fit));
		// While fitted there is nothing to scroll sideways, so the arrows turn to the previous/next picture.
		else if (onnavigate && isFit && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) (e.preventDefault(), onnavigate(e.key === 'ArrowLeft' ? -1 : 1));
	}
	/** Trackpad pinch and Ctrl+wheel zoom the picture instead of the page. */
	function wheel(e: WheelEvent) {
		if (!e.ctrlKey) return;
		e.preventDefault();
		const p = local(e.clientX, e.clientY);
		zoomTo(scale * Math.exp(-e.deltaY / 100), p.x, p.y);
	}
	$effect(() => {
		const el = pane;
		if (!el) return;
		el.addEventListener('touchstart', touchstart, { passive: false });
		el.addEventListener('touchmove', touchmove, { passive: false });
		el.addEventListener('touchend', touchend, { passive: false });
		el.addEventListener('touchcancel', touchcancel);
		el.addEventListener('wheel', wheel, { passive: false });
		return () => {
			el.removeEventListener('touchstart', touchstart);
			el.removeEventListener('touchmove', touchmove);
			el.removeEventListener('touchend', touchend);
			el.removeEventListener('touchcancel', touchcancel);
			el.removeEventListener('wheel', wheel);
		};
	});

	const stepClass = (on: boolean) =>
		['min-w-[3.25rem] px-2.5', on ? 'surface-key text-foreground shadow-[inset_0_1px_0_var(--key-highlight),0_2px_0_var(--key-rim)]' : 'text-foreground'].join(' ');
	const at = (s: number) => naturalWidth > 0 && Math.abs(scale - s) < 0.005 && !isFit;
	/** "100 %" is the same as "Breite" when the content is not wider than the pane; then the button is left out. */
	const showHundred = $derived(fit < 0.995);
	/** The level text only adds something when no button is pressed (after a pinch: "137 %"). */
	const showLevel = $derived(!isFit && !at(1) && !at(2));

	// The keyboard reaches the zoom at once: focus the pane when the content appears (not the first button of the dialog).
	let focused = false;
	$effect(() => {
		if (!pane || !(naturalWidth > 0)) return;
		// First time, or when the focus fell to the page (the old pane left): take it; never pull it off a button the person is using.
		if (!focused || document.activeElement === document.body || document.activeElement === null) {
			focused = true;
			pane.focus({ preventScroll: true });
		}
	});
</script>

<div class="flex min-h-0 flex-1 flex-col" style="touch-action: pan-x pan-y">
	<!-- A scrolling region must be focusable so that the keyboard can scroll and zoom it. -->
	<!-- svelte-ignore a11y_no_noninteractive_element_interactions, a11y_no_noninteractive_tabindex -->
	<div
		bind:this={pane}
		bind:clientWidth={paneWidth}
		role="region"
		tabindex="0"
		aria-label={t('files.zoom.region', { name: label, level: text })}
		class="bg-well focus-visible:ring-ring min-h-0 flex-1 overflow-auto overscroll-contain outline-none focus-visible:ring-2 focus-visible:ring-inset"
		style="scrollbar-gutter: stable; touch-action: pan-x pan-y"
		data-testid="zoom-pane"
		data-zoom={isFit ? 'fit' : Math.round(scale * 100)}
		onkeydown={keydown}
		ondblclick={dblclick}
	>
		{#if naturalWidth > 0}
			<div class="flex min-h-full min-w-full justify-center" style:width="{Math.max(width, paneWidth)}px">
				<div style:width="{width}px" class="shrink-0">{@render children(width)}</div>
			</div>
		{/if}
	</div>
	<div class="bg-background flex items-center justify-center gap-1 border-t px-2 py-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))]" role="group" aria-label={t('files.zoom.group')} data-testid="zoom-bar">
		<Button variant="ghost" class={stepClass(false)} aria-label={t('files.zoom.out')} data-testid="zoom-out" onclick={() => step(-1)}><Minus class="size-4" aria-hidden="true" /></Button>
		<Button variant="ghost" class={stepClass(isFit)} aria-label={t('files.zoom.fitAria')} aria-pressed={isFit} data-testid="zoom-fit" onclick={() => zoomTo(fit)}>{t('files.zoom.fit')}</Button>
		{#if showHundred}<Button variant="ghost" class={stepClass(at(1))} aria-pressed={at(1)} data-testid="zoom-100" onclick={() => zoomTo(1)}>100 %</Button>{/if}
		<Button variant="ghost" class={stepClass(at(2))} aria-pressed={at(2)} data-testid="zoom-200" onclick={() => zoomTo(2)}>200 %</Button>
		<Button variant="ghost" class={stepClass(false)} aria-label={t('files.zoom.in')} data-testid="zoom-in" onclick={() => step(1)}><Plus class="size-4" aria-hidden="true" /></Button>
		{#if showLevel}<span class="text-muted-foreground ms-2 min-w-14 text-xs tabular-nums" aria-hidden="true" data-testid="zoom-level">{text}</span>{/if}
		<span class="sr-only" role="status">{t('files.zoom.status', { level: text })}</span>
	</div>
</div>

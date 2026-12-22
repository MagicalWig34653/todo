<script lang="ts">
	import { relativeWhen } from '#lib/cardRef.js';
	import { formatTimestamp } from '#lib/planning.js';
	import { placePanel } from '#lib/floating.js';
	import { t, type MessageKey } from '#lib/i18n/index.js';

	/**
	 * Shared audit timestamp. Invalid or absent API fields produce no misleading label or time element.
	 * The exact Berlin time is the tooltip (mouse); on touch screens, where tooltips never show, a long press opens it as a
	 * small bubble. The click that follows the long press is swallowed so the surrounding card does not open.
	 */
	let { value, label, testid }: { value?: string | null; label?: MessageKey; testid?: string } = $props();
	const title = $derived(formatTimestamp(value));
	const datetime = $derived(title && value ? new Date(value).toISOString() : '');

	const LONG_PRESS_MS = 500;
	let el = $state<HTMLTimeElement>();
	let bubble = $state<HTMLSpanElement>();
	let open = $state(false);
	let pos = $state({ top: 0, left: 0 });
	let timer: ReturnType<typeof setTimeout> | null = null;
	let swallowClick = false;

	function cancel() {
		if (timer) clearTimeout(timer);
		timer = null;
	}
	function show() {
		cancel();
		swallowClick = true;
		open = true;
	}
	function down(e: PointerEvent) {
		if (e.pointerType !== 'touch') return;
		swallowClick = false;
		cancel();
		timer = setTimeout(show, LONG_PRESS_MS);
	}
	function click(e: MouseEvent) {
		if (!swallowClick) return;
		swallowClick = false;
		e.preventDefault();
		e.stopPropagation();
	}

	// Place the bubble next to the time, inside the viewport; close it on the next touch elsewhere or on scroll.
	$effect(() => {
		if (!open || !el || !bubble) return;
		// Fixed position relative to the viewport even inside transformed dialogs or clipped (truncate) lines.
		const node = bubble;
		document.body.appendChild(node);
		const a = el.getBoundingClientRect();
		const p = placePanel(a, { width: bubble.offsetWidth, height: bubble.offsetHeight }, { width: innerWidth, height: innerHeight }, { gap: 6, minUsable: 0 });
		// Right of the time on the same line when it fits (finding B7: below sit the card's buttons, above its title);
		// otherwise above, otherwise below.
		const w = bubble.offsetWidth, h = bubble.offsetHeight;
		const above = a.top - h - 6;
		if (a.right + 8 + w <= innerWidth - 8) pos = { top: Math.max(8, a.top + (a.height - h) / 2), left: a.right + 8 };
		else pos = { top: above >= 8 ? above : p.top, left: p.left };
		const close = (e: Event) => {
			if (e.type === 'pointerdown' && el?.contains(e.target as Node)) return;
			open = false;
		};
		const id = setTimeout(() => open = false, 6000);
		addEventListener('pointerdown', close, true);
		addEventListener('scroll', close, true);
		return () => {
			clearTimeout(id);
			removeEventListener('pointerdown', close, true);
			removeEventListener('scroll', close, true);
			node.remove(); // Svelte cannot find it in body when the whole timestamp unmounts while it is open.
		};
	});
</script>

{#if datetime}
	{#if label}{t(label)}{' '}{/if}<time
		bind:this={el}
		class="whitespace-nowrap pointer-coarse:select-none [-webkit-touch-callout:none]"
		{datetime}
		{title}
		data-testid={testid}
		onpointerdown={down}
		onpointerup={cancel}
		onpointercancel={cancel}
		onpointerleave={cancel}
		onclickcapture={click}
		oncontextmenu={(e) => { if (timer || open) e.preventDefault(); }}
	>{relativeWhen(value)}</time>{#if open}<span
			bind:this={bubble}
			role="tooltip"
			data-testid="timestamp-exact"
			class="bg-popover text-popover-foreground fixed z-50 rounded-md border px-2 py-1 text-xs whitespace-nowrap shadow-md"
			style:top="{pos.top}px"
			style:left="{pos.left}px"
			data-tabular>{title}</span
		>{/if}
{/if}

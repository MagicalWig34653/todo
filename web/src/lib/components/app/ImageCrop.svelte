<script lang="ts">
	import { clampCrop, type Crop, type PictureSize } from '#lib/avatarCrop.js';

	/**
	 * Chooses the visible part of a picture: drag with mouse or finger, or arrow keys (Shift for larger steps) and
	 * plus/minus. The circle shows what a round badge will show. The zoom slider belongs to the page (`crop.zoom`).
	 */
	let {
		src,
		crop = $bindable(),
		label,
		image = $bindable(),
		onerror
	}: { src: string; crop: Crop; label: string; image?: HTMLImageElement; onerror?: () => void } = $props();

	let picture = $state<PictureSize | null>(null);
	let drag: { x: number; y: number; pointer: number } | null = null;
	const short = $derived(picture ? Math.min(picture.width, picture.height) : 1);
	const shown = $derived(picture ? clampCrop(crop, picture) : crop);

	const move = (x: number, y: number, zoom = crop.zoom) => {
		if (picture) crop = clampCrop({ zoom, x, y }, picture);
	};

	function down(e: PointerEvent) {
		const frame = e.currentTarget as HTMLElement;
		drag = { x: e.clientX, y: e.clientY, pointer: e.pointerId };
		frame.setPointerCapture(e.pointerId);
	}
	function drift(e: PointerEvent) {
		if (!drag || e.pointerId !== drag.pointer) return;
		const side = (e.currentTarget as HTMLElement).clientWidth;
		move(shown.x + (e.clientX - drag.x) / side, shown.y + (e.clientY - drag.y) / side);
		drag = { ...drag, x: e.clientX, y: e.clientY };
	}
	function key(e: KeyboardEvent) {
		const step = e.shiftKey ? 0.1 : 0.02;
		const moves: Record<string, [number, number, number]> = {
			ArrowLeft: [-step, 0, 0],
			ArrowRight: [step, 0, 0],
			ArrowUp: [0, -step, 0],
			ArrowDown: [0, step, 0],
			'+': [0, 0, 0.1],
			'-': [0, 0, -0.1]
		};
		const by = moves[e.key];
		if (!by) return;
		e.preventDefault();
		move(shown.x + by[0], shown.y + by[1], shown.zoom + by[2]);
	}
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
<div
	class="bg-muted focus-visible:ring-ring relative size-[12.5rem] shrink-0 cursor-grab touch-none overflow-hidden rounded-2xl outline-none select-none focus-visible:ring-3 active:cursor-grabbing"
	role="group"
	tabindex="0"
	aria-label={label}
	data-testid="image-crop"
	data-x={shown.x.toFixed(3)}
	data-y={shown.y.toFixed(3)}
	onpointerdown={down}
	onpointermove={drift}
	onpointerup={() => (drag = null)}
	onpointercancel={() => (drag = null)}
	onkeydown={key}
>
	<img
		bind:this={image}
		{src}
		alt=""
		draggable="false"
		class="absolute max-w-none"
		style:width={picture ? `${(picture.width / short) * 100}%` : '100%'}
		style:height={picture ? `${(picture.height / short) * 100}%` : '100%'}
		style:left={`${50 + shown.x * 100}%`}
		style:top={`${50 + shown.y * 100}%`}
		style:transform={`translate(-50%, -50%) scale(${shown.zoom})`}
		onload={(e) => {
			const loaded = e.currentTarget as HTMLImageElement;
			picture = { width: loaded.naturalWidth, height: loaded.naturalHeight };
		}}
		{onerror}
	/>
	<i class="pointer-events-none absolute inset-1.5 rounded-full shadow-[0_0_0_200px_rgb(20_21_23/50%)]" aria-hidden="true"></i>
</div>

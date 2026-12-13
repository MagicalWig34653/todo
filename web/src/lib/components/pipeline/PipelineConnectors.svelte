<script lang="ts">
	/** `returning`: rework is travelling back right now, so the dashes of the return path run with it. */
	let { diagram, layoutKey, returning = false }: { diagram: HTMLElement | undefined; layoutKey: string; returning?: boolean } = $props();

	type Point = [x: number, y: number];
	type Wire = { from: string; to: string; path: string; back?: boolean };
	let wires = $state<Wire[]>([]);
	const diagramNodes = (track: HTMLElement) => [...track.querySelectorAll<HTMLElement>('[data-pipeline-node]')];

	function curve(from: Point, to: Point, horizontal: boolean) {
		const [x, y] = from;
		const [endX, endY] = to;
		const midX = (x + endX) / 2;
		const midY = (y + endY) / 2;
		return horizontal
			? `M ${x} ${y} C ${midX} ${y}, ${midX} ${endY}, ${endX} ${endY}`
			: `M ${x} ${y} C ${x} ${midY}, ${endX} ${midY}, ${endX} ${endY}`;
	}

	function throughRail([x, y]: Point, [endX, endY]: Point, railY: number) {
		const offset = endX - x;
		const turn = Math.min(7, Math.abs(offset) / 2);
		if (turn < 1) return `M ${x} ${y} L ${endX} ${endY}`;
		const radius = turn * Math.sign(offset);
		return `M ${x} ${y} V ${railY - turn} Q ${x} ${railY}, ${x + radius} ${railY} H ${endX - radius} Q ${endX} ${railY}, ${endX} ${railY + turn} V ${endY}`;
	}

	function draw(track: HTMLElement, elements: HTMLElement[]) {
		const origin = track.getBoundingClientRect();
		const nodes = new Map(elements.map((element) => [element.dataset.pipelineNode!, element.getBoundingClientRect()]));
		const ready = nodes.get('ready');
		const work = nodes.get('work');
		if (!ready || !work) return [];
		const horizontal = ready.right < work.left;
		const branches = [...nodes.keys()].filter((name) => name.startsWith('work:'));
		const destinations = branches.length && (horizontal || branches.length <= 3) ? branches : [nodes.has('work-group') ? 'work-group' : 'work'];
		const centerX = (rect: DOMRect) => rect.left + rect.width / 2 - origin.left;
		const centerY = (rect: DOMRect) => rect.top + rect.height / 2 - origin.top;
		const topY = (rect: DOMRect) => rect.top - origin.top;
		const bottomY = (rect: DOMRect) => rect.bottom - origin.top;
		const newWires: Wire[] = [];

		function connect(from: string, to: string, sideways: boolean) {
			const start = nodes.get(from);
			const end = nodes.get(to);
			if (!start || !end) return;
			const a: Point = sideways ? [start.right - origin.left + 1, centerY(start)] : [centerX(start), start.bottom - origin.top + 1];
			const z: Point = sideways ? [end.left - origin.left - 2, centerY(end)] : [centerX(end), end.top - origin.top - 2];
			newWires.push({ from, to, path: curve(a, z, sideways) });
		}

		const test = nodes.get('test');
		const slots = destinations.map((name) => nodes.get(name)!);
		const topRail = Math.min(...slots.map(topY)) - 10;
		const bottomRail = Math.max(...slots.map(bottomY)) + 11;
		for (const name of destinations) {
			const slot = nodes.get(name);
			if (!horizontal && slot && test && name.startsWith('work:')) {
				const start: Point = [centerX(ready), bottomY(ready) + 1];
				const target: Point = [centerX(test), topY(test) - 2];
				newWires.push({ from: 'ready', to: name, path: throughRail(start, [centerX(slot), topY(slot) - 2], topRail) });
				newWires.push({ from: name, to: 'test', path: throughRail([centerX(slot), bottomY(slot) + 1], target, bottomRail) });
			} else {
				connect('ready', name, horizontal);
				connect(name, 'test', horizontal);
			}
		}
		connect('test', 'review', horizontal);
		connect('review', 'merge', horizontal);
		connect('merge', 'release', false);
		connect('release', 'use', false);
		// The return path: rejected work goes from the gate back to "Bereit", dashed, past the list of what is in rework.
		const review = nodes.get('review');
		const rework = nodes.get('rework');
		if (review && rework) {
			let path: string;
			if (horizontal) {
				const railY = topY(rework) - 14;
				path = `M ${centerX(review)} ${bottomY(review) + 1} V ${railY} H ${centerX(ready)} V ${bottomY(ready) + 3}`;
			} else {
				const railX = 3;
				path = `M ${review.left - origin.left - 1} ${centerY(review)} H ${railX} V ${centerY(ready)} H ${ready.left - origin.left - 3}`;
			}
			newWires.push({ from: 'review', to: 'ready', path, back: true });
		}
		return newWires;
	}

	export function sampleRoute(from: string, to: string) {
		if (!diagram) return null;
		const matches = (node: string, requested: string) => node === requested || (node === 'work-group' && requested.startsWith('work:'));
		const route = draw(diagram, diagramNodes(diagram)).find((wire) => matches(wire.from, from) && matches(wire.to, to));
		if (!route) return null;
		const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
		path.setAttribute('d', route.path);
		const length = path.getTotalLength();
		const origin = diagram.getBoundingClientRect();
		const points: Point[] = [0, 0.25, 0.5, 0.75, 1].map((progress) => {
			const point = path.getPointAtLength(length * progress);
			return [origin.left + point.x, origin.top + point.y];
		});
		return { length, points };
	}

	$effect(() => {
		const track = diagram;
		if (!track || !layoutKey) return;
		let frame = 0;
		const update = () => {
			cancelAnimationFrame(frame);
			frame = requestAnimationFrame(() => (wires = draw(track, elements)));
		};
		const elements = diagramNodes(track);
		const resize = new ResizeObserver(update);
		resize.observe(track);
		for (const element of elements) resize.observe(element);
		update();
		return () => {
			resize.disconnect();
			cancelAnimationFrame(frame);
		};
	});
</script>

<svg class="wires" aria-hidden="true" data-testid="pipeline-wires">
	<defs>
		<marker id="pipeline-arrow" viewBox="0 0 8 8" markerWidth="6" markerHeight="6" refX="7" refY="4" orient="auto-start-reverse">
			<path d="M 0 0 L 8 4 L 0 8 Z" fill="currentColor" />
		</marker>
	</defs>
	{#each wires as wire (`${wire.from}:${wire.to}`)}
		<path data-from={wire.from} data-to={wire.to} d={wire.path} fill="none" stroke="currentColor" stroke-width="1.5" stroke-dasharray={wire.back ? '5 4' : undefined} class={wire.back && returning ? 'march' : undefined} marker-end="url(#pipeline-arrow)" />
	{/each}
</svg>

<style>
	.march { animation: march 0.6s linear infinite; }
	@keyframes march { to { stroke-dashoffset: -18; } }
	@media (prefers-reduced-motion: reduce) {
		.march { animation: none; }
	}
	.wires {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		color: var(--muted-foreground);
		pointer-events: none;
	}
</style>

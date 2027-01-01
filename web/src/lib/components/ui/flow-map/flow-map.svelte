<script lang="ts">
	import { onMount, tick } from 'svelte';
	import CloudIcon from '@lucide/svelte/icons/cloud';
	import CircleCheck from '@lucide/svelte/icons/circle-check';
	import Pencil from '@lucide/svelte/icons/pencil';
	import UserRound from '@lucide/svelte/icons/user-round';
	import CircleHelp from '@lucide/svelte/icons/circle-help';
	import Laptop from '@lucide/svelte/icons/laptop';
	import Server from '@lucide/svelte/icons/server';
	import type { FlowFigure, FlowLink, FlowNode, FlowSide } from './index.js';

	/**
	 * Dark screen with what comes from where: sources on the left, targets on the right, one dotted line per piece of work.
	 * Running lines move towards their target; a waiting line is yellow and stands still (also with its target, when known).
	 * A node is a key: choosing it dims the lines and nodes that have nothing to do with it. Text in every node says what the
	 * lines say, so the picture is never the only carrier.
	 */
	let { figures, sources, targets, links, selected = null, onselect, legend, sourceLabel, targetLabel, sourceEmpty }: {
		figures: FlowFigure[];
		sources: FlowNode[];
		targets: FlowNode[];
		links: FlowLink[];
		selected?: { side: FlowSide; key: string } | null;
		onselect: (side: FlowSide, key: string) => void;
		legend: { running: string; waiting: string };
		sourceLabel: string;
		targetLabel: string;
		/** Said in the left column when it has no node, so the dark half does not look broken. */
		sourceEmpty?: string;
	} = $props();

	const ICONS = { laptop: Laptop, server: Server, cloud: CloudIcon, unknown: CircleHelp, building: Pencil, checking: CircleCheck, needs_you: UserRound };
	const hit = (link: FlowLink) => !selected || (selected.side === 'left' ? link.from === selected.key : link.to === selected.key);
	const lit = (side: FlowSide, key: string) =>
		!selected || (selected.side === side && selected.key === key) || links.some((link) => hit(link) && (side === 'left' ? link.from : link.to) === key);

	let flow = $state<HTMLElement>();
	let paths = $state<{ d: string; waiting: boolean; dim: boolean }[]>([]);

	/** Lines start beside their source and end beside their target, spread so that several of them stay countable. */
	function draw() {
		if (!flow) return;
		const box = flow.getBoundingClientRect();
		const nodes = (side: FlowSide) => new Map([...flow!.querySelectorAll<HTMLElement>(`[data-side="${side}"]`)].map((node) => [node.dataset.key!, node.getBoundingClientRect()]));
		const left = nodes('left');
		const right = nodes('right');
		const seenFrom = new Map<string, number>();
		const seenTo = new Map<string, number>();
		const total = (side: 'from' | 'to', key: string) => links.filter((link) => link[side] === key).length;
		const offset = (seen: Map<string, number>, key: string, count: number, height: number) => {
			const index = seen.get(key) ?? 0;
			seen.set(key, index + 1);
			return (index - (count - 1) / 2) * Math.min(8, (height - 8) / count);
		};
		paths = links.flatMap((link) => {
			const source = left.get(link.from);
			if (!source) return [];
			const x = source.right - box.left;
			const y = source.top - box.top + source.height / 2 + offset(seenFrom, link.from, total('from', link.from), source.height);
			const target = link.to === null ? undefined : right.get(link.to);
			let d: string;
			if (!target) d = `M${x + 6} ${y}H${x + Math.max(20, (box.width - 2 * x) * 0.36)}`;
			else {
				const x2 = target.left - box.left;
				const y2 = target.top - box.top + target.height / 2 + offset(seenTo, link.to!, total('to', link.to!), target.height);
				const bend = (x2 - x) * 0.5;
				d = `M${x + 6} ${y}C${x + bend} ${y} ${x2 - bend} ${y2} ${x2 - 6} ${y2}`;
			}
			return [{ d, waiting: link.waiting, dim: !hit(link) }];
		});
	}

	$effect(() => {
		// Read what the lines depend on, then measure after the nodes are on the page.
		void [links, selected, sources, targets];
		void tick().then(draw);
	});
	onMount(() => {
		const observer = new ResizeObserver(draw);
		if (flow) observer.observe(flow);
		void document.fonts?.ready.then(draw);
		return () => observer.disconnect();
	});
</script>

{#snippet node(side: FlowSide, item: FlowNode)}
	{@const pressed = selected?.side === side && selected.key === item.key}
	{@const Icon = item.icon ? ICONS[item.icon] : null}
	<button
		type="button"
		class={['node', pressed && 'node-pressed', !lit(side, item.key) && 'node-dim', side === 'right' && 'node-target']}
		data-side={side}
		data-key={item.key}
		data-testid={`flow-${side === 'left' ? 'source' : 'target'}`}
		aria-pressed={pressed}
		onclick={() => onselect(side, item.key)}
	>
		{#if Icon}<Icon class="node-icon size-[1.625rem] shrink-0" strokeWidth={1.6} aria-hidden="true" />{/if}
		<span class="min-w-0">
			<span class="block text-sm font-semibold break-words hyphens-auto">{item.label}</span>
			<span class={['node-sub block text-xs', item.warn && 'node-warn']}>{item.sub}{#if item.subWarn}{#if item.sub}{' · '}{/if}<span class="node-warn">{item.subWarn}</span>{/if}</span>
		</span>
	</button>
{/snippet}

<div data-slot="flow-map" class="surface-module rounded-[26px] p-2">
	<div class="surface-screen overflow-hidden rounded-[19px] px-2.5 pt-3.5 pb-3">
		<dl class="figures">
			{#each figures as figure (figure.key)}
				<div data-testid={`figure-${figure.key}`} data-count={figure.value}>
					<dt class="text-screen-ink-2 font-mono text-xs">{figure.label}</dt>
					<dd class={['text-[2.375rem] leading-none font-extralight tracking-tight tabular-nums', figure.warn && 'node-warn']}>{figure.value}</dd>
				</div>
			{/each}
		</dl>
		<div class="flow-frame">
		<div class="flow" bind:this={flow}>
			<svg aria-hidden="true">
				{#each paths as path, index (index)}
					<path class={['line', path.waiting && 'line-waiting', path.dim && 'line-dim']} d={path.d} />
				{/each}
			</svg>
			<ul class="column" aria-label={sourceLabel}>
				<li class="column-title text-screen-ink-2 font-mono text-xs" aria-hidden="true">{sourceLabel}</li>
				{#each sources as item (item.key)}<li>{@render node('left', item)}</li>{/each}
				{#if !sources.length && sourceEmpty}<li class="text-screen-ink-2 px-1 text-xs">{sourceEmpty}</li>{/if}
			</ul>
			<ul class="column column-right" aria-label={targetLabel}>
				<li class="column-title text-screen-ink-2 font-mono text-xs" aria-hidden="true">{targetLabel}</li>
				{#each targets as item (item.key)}<li>{@render node('right', item)}</li>{/each}
			</ul>
		</div>
		</div>
		<p class="legend text-screen-ink-2 text-xs">
			<span><i aria-hidden="true"></i>{legend.running}</span>
			<span><i class="waiting" aria-hidden="true"></i>{legend.waiting}</span>
		</p>
	</div>
</div>

<style>
	.figures { display: grid; grid-template-columns: repeat(auto-fit, minmax(5.5rem, 1fr)); gap: 0.5rem; margin: 0 0.25rem 0.875rem; }
	.figures > div { display: flex; flex-direction: column-reverse; justify-content: flex-end; }
	.flow { position: relative; display: grid; grid-template-columns: minmax(0, 1fr) minmax(3.5rem, 0.72fr) minmax(0, 1fr); }
	.flow svg { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
	.column { display: flex; flex-direction: column; justify-content: space-around; gap: 0.45rem; min-width: 0; }
	.column-right { grid-column: 3; }
	.column-title { display: none; }
	/* Too narrow for two columns (large text on a phone): one list under the other; the nodes' words say what the lines said. */
	.flow-frame { container-type: inline-size; }
	@container (max-width: 16rem) {
		.flow { grid-template-columns: minmax(0, 1fr); gap: 0.75rem; }
		.flow svg { display: none; }
		.column-right { grid-column: 1; }
		.column-title { display: block; }
	}
	.node {
		display: flex; width: 100%; min-height: 3.125rem; min-width: 0; align-items: center; gap: 0.5rem; padding: 0.375rem 0.5625rem;
		border-radius: 0.75rem; text-align: left; line-height: 1.25; cursor: pointer;
		background: color-mix(in srgb, var(--screen-ink) 8%, transparent);
		transition: opacity 0.2s, background 0.2s;
	}
	.node-target { min-height: 4rem; }
	.node:hover { background: color-mix(in srgb, var(--screen-ink) 15%, transparent); }
	.node:active { transform: scale(0.98); }
	.node:focus-visible { outline: 2px solid var(--screen-ink); outline-offset: 2px; }
	.node-pressed, .node-pressed:hover { background: var(--screen-ink); color: var(--screen-bottom); }
	.node-sub { color: var(--screen-ink-2); }
	.node-warn { color: var(--signal); }
	.node-pressed .node-sub { color: var(--screen-bottom); }
	/* Signal yellow is unreadable on the light chosen node (1.4 : 1): dark ink there, the weight keeps the emphasis. */
	.node-pressed .node-warn { color: var(--screen-bottom); font-weight: 600; }
	.node-dim { opacity: 0.35; }
	.line { fill: none; stroke: var(--screen-ink); stroke-width: 3.2; stroke-linecap: round; stroke-dasharray: 0 9; animation: travel 1.1s linear infinite; transition: opacity 0.25s; }
	.line-waiting { stroke: var(--signal); animation: none; }
	.line-dim { opacity: 0.1; }
	@keyframes travel { to { stroke-dashoffset: -9; } }
	.legend { display: flex; flex-wrap: wrap; gap: 0.25rem 1rem; margin: 0.75rem 0.25rem 0; }
	.legend i { display: inline-block; width: 1.375rem; height: 0.25rem; margin-right: 0.375rem; vertical-align: middle; background: radial-gradient(circle, var(--screen-ink) 1.7px, transparent 2px) 0 / 7px 4px; }
	.legend i.waiting { background-image: radial-gradient(circle, var(--signal) 1.7px, transparent 2px); }
	@media (max-width: 430px) {
		.node :global(.node-icon) { display: none; }
	}
	@media (prefers-reduced-motion: reduce) {
		.line, .node { animation: none; transition: none; }
	}
</style>

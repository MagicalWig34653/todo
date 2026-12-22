<script lang="ts">
	import type { MessageKey } from '#lib/i18n/index.js';
	import { t } from '#lib/i18n/index.js';
	import type { NowTileID } from '#lib/now.js';
	import Hourglass from '@lucide/svelte/icons/hourglass';
	import Activity from '@lucide/svelte/icons/activity';
	import CircleCheck from '@lucide/svelte/icons/circle-check';
	import Moon from '@lucide/svelte/icons/moon';
	import { Card } from '#lib/components/ui/card/index.js';

	/** Four numbers on top; a tile with a number leads to its section, a tile with zero is calm and not clickable. */
	let { tiles, onpick }: { tiles: { id: NowTileID; count: number }[]; onpick: (id: NowTileID) => void } = $props();

	/* The number is the figure of the device; a waiting one sits on the signal yellow, the only colour that shouts. */
	const look = {
		waiting: { label: 'now.block.waiting', icon: Hourglass, ink: 'bg-signal text-signal-ink rounded-lg px-1.5' },
		running: { label: 'now.block.running', icon: Activity, ink: 'text-foreground' },
		done: { label: 'now.block.done', icon: CircleCheck, ink: 'text-success' },
		silent: { label: 'now.tile.silent', icon: Moon, ink: 'text-muted-foreground' }
	} as const satisfies Record<NowTileID, { label: MessageKey; icon: unknown; ink: string }>;
	const base = 'flex h-full w-full flex-col items-start gap-1 rounded-2xl px-3.5 py-3 text-left';
</script>

{#snippet inner(id: NowTileID, count: number)}
	{@const l = look[id]}
	{@const Icon = l.icon}
	<span class="flex w-full items-center justify-between gap-2">
		<span class={['text-4xl leading-none font-extralight tabular-nums', count > 0 ? l.ink : 'text-muted-foreground']} data-testid="now-tile-count">{count}</span>
		<span class="text-muted-foreground flex items-center gap-1.5">
			{#if id === 'running' && count > 0}<span class="bg-ui-accent size-2 rounded-full motion-safe:animate-pulse" aria-hidden="true" data-testid="now-tile-pulse"></span>{/if}
			<Icon class="size-4" aria-hidden="true" />
		</span>
	</span>
	<span class={['label-mono leading-tight [overflow-wrap:anywhere] hyphens-auto', count > 0 && 'text-foreground']}>{t(l.label)}</span>
{/snippet}

<ul class="grid grid-cols-2 gap-2 @md:grid-cols-4 @xl:gap-3" aria-label={t('now.tiles')} data-testid="now-tiles">
	{#each tiles as tile (tile.id)}
		<li data-testid="now-tile" data-tile={tile.id}>
			{#if tile.count > 0}
				<Card
					class={[base, 'cursor-pointer']}
					aria-label={t('now.tile.label', { label: t(look[tile.id].label), count: tile.count })}
					onclick={() => onpick(tile.id)}>{@render inner(tile.id, tile.count)}</Card>
			{:else}
				<div class={[base, 'surface-well']}>{@render inner(tile.id, tile.count)}</div>
			{/if}
		</li>
	{/each}
</ul>

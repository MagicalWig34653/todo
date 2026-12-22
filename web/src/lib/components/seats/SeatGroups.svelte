<script lang="ts">
	import type { SeatInstant } from '#lib/api.js';
	import { groupTitle, type AnySeat, type OwnSeat, type SeatGroup } from '#lib/seats.js';
	import InstantSeatTile from './InstantSeatTile.svelte';
	import SeatTile from './SeatTile.svelte';

	/**
	 * Claude, Codex and instant seats as named lists. `level`: heading level of the group titles (3 on the page, 4 inside a shared section).
	 * `idPrefix` keeps the heading IDs unique when several blocks are on the page; `owner` names who can share a hidden project.
	 */
	let {
		groups,
		ref,
		level = 3,
		idPrefix = 'seats-group',
		owner = '',
		capacity = false,
		instant,
		me = null
	}: {
		groups: SeatGroup<AnySeat>[];
		ref: Date;
		level?: 3 | 4;
		idPrefix?: string;
		owner?: string;
		capacity?: boolean;
		/** Own seats only: the card waiting on the instant seat and what to do when it changes. */
		me?: string | null;
		instant?: { assignment: SeatInstant | null; onchange: (next: SeatInstant | null) => void; offer: boolean };
	} = $props();

	/** The instant seat is handled by hand while it is free (and nothing from the queue is promised to it) or while a card waits on it. */
	const byHand = (s: AnySeat): s is OwnSeat => s.kind === 'instant' && ((s as OwnSeat).assigned === true || (s.state === 'free' && instant?.offer === true));
</script>

<div class="flex flex-col gap-6" data-testid="seats-groups">
	{#each groups as g (g.kind)}
		<section aria-labelledby="{idPrefix}-{g.kind}" data-testid="seats-group" data-kind={g.kind}>
			<svelte:element this={`h${level}`} id="{idPrefix}-{g.kind}" class="mb-2 text-base font-semibold"
				>{groupTitle(g.kind, g.seats.length)}<span class="text-muted-foreground ml-2 text-sm font-normal">({g.seats.length})</span></svelte:element
			>
			<ul class="grid grid-cols-1 gap-3 @lg:grid-cols-2" aria-labelledby="{idPrefix}-{g.kind}">
				{#each g.seats as seat (seat.id)}
						{#if instant && byHand(seat)}
							<InstantSeatTile {seat} {ref} assignment={seat.assigned ? instant.assignment : null} onchange={instant.onchange} level={level === 3 ? 4 : 5} />
						{:else}
							<SeatTile {seat} {ref} {owner} {me} {capacity} level={level === 3 ? 4 : 5} />
						{/if}
					{/each}
			</ul>
		</section>
	{/each}
</div>

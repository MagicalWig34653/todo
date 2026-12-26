// Card 811C8548: "Jetzt" without the two explaining sentences, Claude and Codex seats in one grid, the free count not in the quota box.
import { render } from 'svelte/server';
import { describe, expect, it } from 'vitest';
import SeatGroups from '#lib/components/seats/SeatGroups.svelte';
import SeatsHeader from '#lib/components/seats/SeatsHeader.svelte';
import { deNow } from '#lib/i18n/de-now.js';
import { deSeats } from '#lib/i18n/de-seats.js';
import { groupSeats } from '#lib/seats.js';

const ref = new Date('2026-12-25T12:00:00Z');
const seats = (['claude-1', 'claude-2', 'claude-3', 'codex-1', 'sofort'] as const).map((id) => ({
	id,
	kind: id === 'sofort' ? ('instant' as const) : id.startsWith('codex') ? ('codex' as const) : ('claude' as const),
	state: 'free' as const
}));

describe('"Jetzt" seats layout', () => {
	const html = render(SeatGroups, { props: { groups: groupSeats(seats), ref } }).body;
	it('puts the counted seats into one list and keeps the instant seat apart', () => {
		expect(html.match(/<ul/g)).toHaveLength(2);
		expect(html).toContain('Sofort-Platz');
	});
	it('the quota box no longer carries the free count', () => {
		expect(render(SeatsHeader, { props: { header: {}, ref } }).body).not.toContain('seats-summary');
	});
	it('has no explaining sentence under "Jetzt" or "Plätze"', () => {
		expect(Object.keys(deNow)).not.toContain('now.hint');
		expect(Object.keys(deSeats)).not.toContain('seats.hint');
	});
});

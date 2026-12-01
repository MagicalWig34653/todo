<script lang="ts">
	import type { Channel } from '#lib/api.js';
	import { viaLabel } from '#lib/via.js';
	import Bot from '@lucide/svelte/icons/bot';

	/**
	 * Small agent symbol on a card or an activity entry that came through MCP (ADR 0046). The person stays the actor, so
	 * this is the only visible difference. Nothing for app and web, and nothing when the channel is unknown (older data).
	 * `kind`: `created` on a card, `event` on an activity entry.
	 */
	let { via, name = null, kind = 'created' }: { via?: Channel | null; name?: string | null; kind?: 'created' | 'event' } = $props();
	const label = $derived(viaLabel(via, name, kind));
</script>

{#if label}
	<span class="bg-ui-accent-soft text-ui-accent-ink inline-flex size-5 shrink-0 items-center justify-center rounded-full align-middle" role="img" aria-label={label} title={label} data-testid="via-agent">
		<Bot class="size-3.5" aria-hidden="true" />
	</span>
{/if}

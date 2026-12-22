<script lang="ts">
	import { onMount } from 'svelte';
	import { api, type NowBlock } from '#lib/api.js';
	import { t } from '#lib/i18n/index.js';
	import { startLiveRefresh } from '#lib/liveRefresh.js';
	import { rememberView, seenView, viewStamp } from '#lib/viewCache.js';
	import { nowEntry, nowEntryLabel, nowEntryWaitingLabel } from '#lib/now.js';
	import { workspace } from '#lib/workspace.svelte.js';
	import Radio from '@lucide/svelte/icons/radio';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';

	/** Slim shortcut from the start page to "Jetzt". One small request (compact, one entry per list) on load and on live hints. */
	let { onopen }: { onopen: () => void } = $props();

	let block = $state<NowBlock | null>(seenView<NowBlock>('now:entry') ?? null);
	const entry = $derived(nowEntry(block, workspace.attention));
	const label = $derived(nowEntryLabel(entry));
	const waitingLabel = $derived(nowEntryWaitingLabel(entry));

	async function load() {
		try {
			const stamp = viewStamp();
			block = (await api.overviewNow({ compact: true, limit: 1 })).now ?? null;
			if (block) rememberView('now:entry', block, stamp);
		} catch {
			/* the shortcut stays usable without counters */
		}
	}
	onMount(() => {
		void load();
		return startLiveRefresh(load);
	});

	function open(e: MouseEvent) {
		if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
		e.preventDefault();
		onopen();
	}
</script>

<a
	href="/now"
	class="bg-card hover:bg-accent focus-visible:ring-ring/50 flex min-h-11 min-w-0 items-center gap-x-2.5 rounded-xl border px-3.5 py-2 text-sm shadow-card transition-colors outline-none focus-visible:ring-2"
	data-testid="now-entry"
	onclick={open}
>
	<Radio class="text-ui-accent size-4 shrink-0" aria-hidden="true" />
	<!-- Card 5F92BD16: on phones one sentence per line (no dot at a line start), the arrow stays at the end. -->
	<span class="flex min-w-0 flex-1 flex-wrap items-center gap-x-1.5 gap-y-0.5 max-sm:flex-col max-sm:items-start">
		<span class={label ? 'sr-only' : 'font-semibold'}>{t('now.entry.title')}</span>
		{#if label}<span class="text-muted-foreground" data-testid="now-entry-running">{label}</span>{/if}
		{#if waitingLabel}<span class="text-muted-foreground" data-testid="now-entry-waiting"><span class="max-sm:hidden" aria-hidden="true">·</span> {waitingLabel}</span>{/if}
	</span>
	<ChevronRight class="text-muted-foreground size-4 shrink-0" aria-hidden="true" />
</a>

<script lang="ts">
	import { api } from '#lib/api.js';
	import { t, type MessageKey } from '#lib/i18n/index.js';
	import { FOR_YOU_MORE } from '#lib/areas.js';
	import { buildPath, type RouteView } from '#lib/routing.js';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';

	/**
	 * Until step 4 merges them into "Für dich", the pages Überblick, Aktivität, Brain, Pipeline, Plätze and Kosteneffizienz are
	 * reached from here (UX concept §4 "nichts verschwindet ohne Ziel"). A list of links below the content, not a row of
	 * filter-like chips above "Braucht dich" (B5). "Brain" only with a brain connection (§2): a mandate or channel messages.
	 */
	let { onview }: { onview: (v: RouteView) => void } = $props();
	let brain = $state(false);
	$effect(() => {
		let alive = true;
		Promise.all([api.listBrainMandates().catch(() => []), api.brainMessages().catch(() => ({ items: [] }))]).then(([m, page]) => {
			if (alive) brain = m.length > 0 || page.items.length > 0;
		});
		return () => (alive = false);
	});
	const views = $derived(FOR_YOU_MORE.filter((v) => v !== 'brain' || brain));

	function open(e: MouseEvent, v: RouteView) {
		if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
		e.preventDefault();
		onview(v);
	}
</script>

<nav aria-labelledby="for-you-more-heading" data-testid="for-you-more">
	<h3 id="for-you-more-heading" class="text-muted-foreground px-2.5 pb-1 text-xs font-semibold tracking-wide uppercase">{t('forYou.more')}</h3>
	<ul class="bg-card divide-y rounded-xl border shadow-card">
		{#each views as v (v)}
			<li>
				<a class="hover:bg-muted text-foreground/85 flex min-h-11 items-center gap-2 px-3 text-sm font-medium transition-colors first:rounded-t-xl last:rounded-b-xl" href={buildPath({ view: v })} onclick={(e) => open(e, v)}>
					<span class="min-w-0 flex-1 truncate">{t(`nav.${v}` as MessageKey)}</span>
					<ChevronRight class="text-muted-foreground size-4 shrink-0" aria-hidden="true" />
				</a>
			</li>
		{/each}
	</ul>
</nav>

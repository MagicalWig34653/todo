<script lang="ts">
	import { t, type MessageKey } from '#lib/i18n/index.js';
	import { FOR_YOU_MORE } from '#lib/areas.js';
	import { buildPath, type RouteView } from '#lib/routing.js';

	/**
	 * Until step 4 merges them into "Für dich", the pages Überblick, Jetzt, Aktivität, Brain, Plätze and Kosteneffizienz are
	 * reached from here (they left the sidebar with step 3, UX concept §4 "nichts verschwindet ohne Ziel").
	 */
	let { onview }: { onview: (v: RouteView) => void } = $props();

	function open(e: MouseEvent, v: RouteView) {
		if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
		e.preventDefault();
		onview(v);
	}
</script>

<nav aria-label={t('forYou.more')} data-testid="for-you-more">
	<ul class="flex flex-wrap gap-1.5">
		{#each FOR_YOU_MORE as v (v)}
			<li>
				<a
					class="bg-card hover:bg-muted text-foreground/85 inline-flex min-h-9 items-center rounded-full border px-3 text-sm font-medium shadow-card transition-colors"
					href={buildPath({ view: v })}
					onclick={(e) => open(e, v)}
				>{t(`nav.${v}` as MessageKey)}</a>
			</li>
		{/each}
	</ul>
</nav>

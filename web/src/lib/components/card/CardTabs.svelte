<script lang="ts">
	import { Button } from '#lib/components/ui/button/index.js';
	import { CARD_TABS, tabAfterKey, type CardTab } from '#lib/cardTabs.js';
	import { type MessageKey, t } from '#lib/i18n/index.js';
	import Hourglass from '@lucide/svelte/icons/hourglass';

	/**
	 * Tab bar of the card window (ARIA tabs pattern): roving tabindex, arrows/Home/End move and activate, the bar scrolls
	 * sideways on narrow screens and keeps the selected tab in view. The panel is rendered by the parent (id `card-tabpanel`).
	 */
	interface Props {
		value: CardTab;
		/** The tabs to show, in order (default all). */
		tabs?: readonly CardTab[];
		onchange: (tab: CardTab) => void;
		/** A tab that waits for the person: shows a marker and appends the text to the tab's spoken name. */
		hints?: Partial<Record<CardTab, string>>;
	}
	let { value, tabs = CARD_TABS, onchange, hints = {} }: Props = $props();

	let list = $state<HTMLDivElement | null>(null);

	function onkeydown(e: KeyboardEvent) {
		if (e.altKey || e.ctrlKey || e.metaKey) return;
		const next = tabAfterKey(value, e.key, tabs);
		if (!next) return;
		e.preventDefault();
		onchange(next);
		list?.querySelector<HTMLElement>(`#card-tab-${next}`)?.focus();
	}

	// Keep the selected tab fully inside the scrollable bar (deep link to a tab at the far end, arrow keys, clicks).
	$effect(() => {
		const el = list?.querySelector<HTMLElement>(`#card-tab-${value}`);
		if (!list || !el) return;
		const left = el.offsetLeft;
		const right = left + el.offsetWidth;
		if (left < list.scrollLeft) list.scrollLeft = left;
		else if (right > list.scrollLeft + list.clientWidth) list.scrollLeft = right - list.clientWidth;
	});
</script>

<!-- Sticky so the tab bar stays reachable while a long panel scrolls; full width of the column through negative margins.
     Sticky offsets count from inside the scroll container's padding: on desktop the column scrolls with `md:py-6`, so the
     negative top pins the bar to its upper edge and nothing shows through above it. On phones the scroller has no padding. -->
<div class="bg-background sticky -top-5 z-10 -mx-4 px-4 py-1.5 md:-top-6 md:-mx-8 md:px-8" data-testid="card-tabs">
	<div
		bind:this={list}
		role="tablist"
		aria-label={t('card.tabs.label')}
		aria-orientation="horizontal"
		tabindex="-1"
		class="surface-well inline-flex max-w-full gap-1 overflow-x-auto overscroll-x-contain rounded-2xl p-[5px] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
		{onkeydown}
	>
		{#each tabs as tab (tab)}
			{@const selected = tab === value}
			<Button
				variant="ghost"
				role="tab"
				id="card-tab-{tab}"
				aria-selected={selected}
				aria-controls="card-tabpanel"
				aria-label={hints[tab] ? t(`card.tab.${tab}` as MessageKey) + hints[tab] : undefined}
				tabindex={selected ? 0 : -1}
				data-testid="card-tab-{tab}"
				class={[
					'h-10 px-4 focus-visible:ring-inset',
					selected
						? 'surface-key text-foreground shadow-[inset_0_1px_0_var(--key-highlight),0_3px_0_var(--key-rim),0_6px_10px_-2px_var(--drop)]'
						: 'text-text-2 font-medium'
				].join(' ')}
				onclick={() => onchange(tab)}
			>
				{t(`card.tab.${tab}` as MessageKey)}
				{#if hints[tab]}<span class="bg-signal text-signal-ink ml-1.5 inline-flex rounded-full p-0.5" data-testid="card-tab-hint-{tab}"><Hourglass class="size-3.5" aria-hidden="true" /></span>{/if}
			</Button>
		{/each}
	</div>
</div>

<script lang="ts">
	import { Segmented } from '#lib/components/ui/segmented/index.js';
	import { CARD_TABS, type CardTab } from '#lib/cardTabs.js';
	import { type MessageKey, t } from '#lib/i18n/index.js';
	import Hourglass from '@lucide/svelte/icons/hourglass';

	/**
	 * Tab bar of the card window: the slider as a tab list. The panel is rendered by the parent (id `card-tabpanel`).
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
</script>

<!-- Sticky so the tab bar stays reachable while a long panel scrolls; full width of the column through negative margins.
     Sticky offsets count from inside the scroll container's padding: on desktop the column scrolls with `md:py-6`, so the
     negative top pins the bar to its upper edge and nothing shows through above it. On phones the scroller has no padding. -->
<div class="bg-background sticky -top-5 z-10 -mx-4 px-4 py-1.5 md:-top-6 md:-mx-8 md:px-8" data-testid="card-tabs">
	<Segmented
		label={t('card.tabs.label')}
		{value}
		options={tabs.map((tab) => ({ value: tab, label: t(`card.tab.${tab}` as MessageKey), name: hints[tab] ? t(`card.tab.${tab}` as MessageKey) + hints[tab] : undefined, testid: `card-tab-${tab}` }))}
		tabs={{ idPrefix: 'card-tab', controls: 'card-tabpanel' }}
		{onchange}
	>
		{#snippet extra(tab)}
			{#if hints[tab]}<span class="bg-signal text-signal-ink ml-1.5 inline-flex rounded-full p-0.5 align-middle" data-testid="card-tab-hint-{tab}"><Hourglass class="size-3.5" aria-hidden="true" /></span>{/if}
		{/snippet}
	</Segmented>
</div>

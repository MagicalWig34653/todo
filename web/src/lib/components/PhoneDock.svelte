<script lang="ts">
	import { onMount } from 'svelte';
	import { api } from '#lib/api.js';
	import { AREA_START, PHONE_AREAS, areaOf, type Area } from '#lib/areas.js';
	import { primeArea } from '#lib/areaPrime.js';
	import { dockFolded } from '#lib/dock.js';
	import { t } from '#lib/i18n/index.js';
	import type { RouteView } from '#lib/routing.js';
	import { workspace } from '#lib/workspace.svelte.js';
	import AttentionMark from './AttentionMark.svelte';
	import DockGlyph from './DockGlyph.svelte';
	import NewMark from './chat/NewMark.svelte';
	import DayMeter from './DayMeter.svelte';
	import PhoneEntryButton from './PhoneEntryButton.svelte';
	import CloudOff from '@lucide/svelte/icons/cloud-off';

	/**
	 * The floating bar of the phone (draft "iPhone App"): a glass strip with today's gauge and the talk key, below it the tabs
	 * and the search as a round key. While the page scrolls down it folds into one row: the current tab, the gauge with the
	 * talk key, the search. The key of the current tab opens the tabs again. A low screen (landscape) starts folded.
	 */
	let { view, onview }: { view: RouteView | 'notfound'; onview: (v: RouteView) => void } = $props();

	let folded = $state(false);
	let low = $state(false);
	let opened = $state(false);
	const mini = $derived(!opened && (low || folded) && !workspace.attentionStale);
	const current = $derived(areaOf(view));
	/** Pages outside the tabs (search, settings) fold to "Für dich". */
	const tab = $derived(PHONE_AREAS.find((a) => a === (current === 'now' ? 'forYou' : current)) ?? 'forYou');

	onMount(() => {
		const query = window.matchMedia('(max-height: 560px)');
		const fit = () => (low = query.matches);
		fit();
		query.addEventListener('change', fit);
		let from = window.scrollY;
		const scroll = () => {
			const to = window.scrollY;
			folded = dockFolded(folded, from, to, document.documentElement.scrollHeight - window.innerHeight);
			// Slow scrolling adds up until it counts as a movement.
			if (Math.abs(to - from) <= 8 && to > 24) return;
			from = to;
			opened = false;
		};
		window.addEventListener('scroll', scroll, { passive: true });
		return () => {
			query.removeEventListener('change', fit);
			window.removeEventListener('scroll', scroll);
		};
	});
	// Another page starts at its top with the whole bar.
	$effect(() => {
		void view;
		folded = false;
		opened = false;
	});
	const go = (a: Area) => onview(AREA_START[a]);
	const glass = 'dock-glass backdrop-blur-[14px]';
	const round = [glass, 'aria-[current=page]:text-foreground text-foreground flex shrink-0 items-center justify-center rounded-full active:scale-95'];
</script>

{#snippet marks(a: Area)}
	{#if a === 'forYou'}
		{@const mark = { count: workspace.forYouCount, blocking: workspace.blockingCount, reviews: 0 }}
		<!-- Numbers not current: the icon goes left of the tab icon, where there is room; on the right it would run into the next tab. -->
		{#if workspace.attentionStale}<CloudOff class="text-muted-foreground absolute top-0 right-[calc(100%+3px)] size-3.5" aria-hidden="true" data-icon="stale" />{/if}
		<AttentionMark class="absolute -top-2 left-[calc(100%+2px)]" {mark} testid="tab-attention" all small />
	{:else if a === 'projects'}
		<!-- "Projekte": the sum of the new chat messages over all projects (concept 10.10). -->
		<NewMark class="absolute -top-2 left-[calc(100%+2px)]" count={workspace.chatUnread?.total ?? 0} testid="tab-chat-new" compact />
	{/if}
{/snippet}

{#snippet search(size: string)}
	<button
		type="button"
		class={[round, size]}
		aria-label={t('area.search')}
		aria-current={current === 'search' ? 'page' : undefined}
		data-testid="tab-search"
		onpointerdown={() => primeArea('search', api)}
		onclick={() => go('search')}
	>
		<DockGlyph area="search" class="size-[21px]" />
	</button>
{/snippet}

{#snippet day(count: number)}
	<div class={[glass, 'flex h-[54px] min-w-0 flex-1 items-center gap-3 rounded-full pr-[5px] pl-[18px]']} data-testid="phone-dock-day">
		<DayMeter strip {count} />
		<PhoneEntryButton variant="bar" />
	</div>
{/snippet}

<nav
	class="phone-dock fixed inset-x-[18px] bottom-[calc(0.75rem+var(--safe-bottom))] z-30 flex flex-col gap-[9px] menu:hidden"
	aria-label={t('nav.main')}
	data-testid="phone-dock"
	data-folded={mini ? '' : undefined}
>
	{#if mini}
		<div class="flex items-center gap-[9px]">
			<button type="button" class={[round, 'size-[54px]']} aria-label={t('nav.showTabs')} aria-expanded="false" data-testid="tabs-open" onclick={() => (opened = true)}>
				<span class="relative"><DockGlyph area={tab} class="size-[22px]" />{@render marks(tab)}</span>
			</button>
			{@render day(20)}
			{@render search('size-[54px]')}
		</div>
	{:else}
		<div class="flex">{@render day(36)}</div>
		{#if workspace.attentionStale}
			<!-- What is wrong and "Neu laden" right above the tabs, without opening the menu (acceptance round 3). -->
			<div class={[glass, 'text-foreground flex h-11 items-center justify-center gap-1.5 rounded-full px-4 text-xs']} data-testid="attention-stale-tab">
				<CloudOff class="size-3.5 shrink-0" aria-hidden="true" />
				<span role="status" title={t('sidebar.attention.staleTitle')}>{t('sidebar.attention.stale')}</span>
				<button type="button" class="min-h-11 min-w-11 px-2 font-semibold underline underline-offset-2" onclick={() => workspace.reloadAttention()}>{t('sidebar.attention.reload')}</button>
			</div>
		{/if}
		<div class="flex gap-[9px]">
			<div class={[glass, 'grid h-[62px] min-w-0 flex-1 auto-cols-fr grid-flow-col rounded-full p-1']}>
				{#each PHONE_AREAS as a (a)}
					<button
						type="button"
						class="text-text-2 aria-[current=page]:bg-dot-off aria-[current=page]:text-foreground flex min-w-0 flex-col items-center justify-center gap-[3px] rounded-full text-[11px] leading-none font-medium active:scale-95 aria-[current=page]:font-semibold"
						aria-current={current === a ? 'page' : undefined}
						data-testid="tab-{a}"
						onpointerdown={() => primeArea(a, api)}
						onclick={() => go(a)}
					>
						<!-- The number stands beside the symbol with a small gap, not on it (acceptance rounds 1 and 2). -->
						<span class="relative"><DockGlyph area={a} class="size-[22px]" />{@render marks(a)}</span>
						<span>{t(`area.${a}`)}</span>
					</button>
				{/each}
			</div>
			{@render search('size-[62px]')}
		</div>
	{/if}
</nav>

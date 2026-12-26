<script lang="ts">
	import LoadFailed from './app/LoadFailed.svelte';
	import { Segmented } from '#lib/components/ui/segmented/index.js';
	import { Card } from '#lib/components/ui/card/index.js';
	import { onMount, tick } from 'svelte';
	import { rememberView, seenView, viewStamp } from '#lib/viewCache.js';
	import { api } from '#lib/api.js';
	import { navigate } from '#lib/navigate.js';
	import { settingsPath } from '#lib/settingsNav.js';
	import { t } from '#lib/i18n/index.js';
	import { localDate, pageState, partialHint, type UsageDays, type UsageSettings, type UsageSummary } from '#lib/usage.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import PageHeader from './app/PageHeader.svelte';
	import EmptyState from './app/EmptyState.svelte';
	import Verdict from './costs/Verdict.svelte';
	import Tiles from './costs/Tiles.svelte';
	import DayChart from './costs/DayChart.svelte';
	import Breakdown from './costs/Breakdown.svelte';
	import Settings from './costs/Settings.svelte';
	import ChartColumn from '@lucide/svelte/icons/chart-column';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';

	const RANGES: UsageDays[] = [1, 7, 30];

	let days = $state<UsageDays>(7);
	// Last answer of the range the page opens with (`viewCache`): on screen at once, replaced by the fresh one.
	const seen = seenView<UsageSummary>('costs:7');
	let data = $state<UsageSummary | null>(seen ?? null);
	let loading = $state(!seen);
	let settings = $state<UsageSettings | null>(seenView<UsageSettings>('costs:settings') ?? null);
	let settingsFailed = $state(false);
	let settingsPanel = $state<ReturnType<typeof Settings>>();
	/** Only the answer to the latest request counts (quick range switches). */
	let sequence = 0;

	const status = $derived(data ? pageState(data) : null);
	const partial = $derived(data ? partialHint(data) : null);

	async function load() {
		const mine = ++sequence;
		const range = days;
		const stamp = viewStamp();
		loading = data?.days !== range;
		try {
			const next = await api.usageSummary(range, localDate(new Date()));
			rememberView(`costs:${range}`, next, stamp);
			if (mine === sequence) data = next;
		} catch {
			// Never show the numbers of another range under the selected button.
			if (mine === sequence) data = null;
		} finally {
			if (mine === sequence) loading = false;
		}
	}
	async function loadSettings() {
		settingsFailed = false;
		const stamp = viewStamp();
		try {
			settings = await api.usageSettings();
			rememberView('costs:settings', settings, stamp);
		} catch {
			settingsFailed = true;
		}
	}
	function select(range: UsageDays) {
		if (range === days) return;
		days = range;
		void load();
	}
	function openSetup(e: MouseEvent) {
		if (e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
		e.preventDefault();
		navigate({ view: 'account', area: 'mcp' });
	}
	function saved(next: UsageSettings) {
		settings = next;
		void load();
	}
	async function addPrice(model: string) {
		await tick();
		settingsPanel?.addModel(model);
	}

	onMount(() => {
		void load();
		void loadSettings();
	});
</script>

<div class="min-w-0 sm:max-lg:[&_header]:flex-col sm:max-lg:[&_header]:items-start" data-testid="costs-view">
	<PageHeader title={t('usage.title')} description={t('usage.hint')} testid="view-heading">
		{#snippet actions()}
			<div data-testid="costs-range">
				<Segmented
					label={t('usage.range')}
					value={String(days)}
					options={RANGES.map((range) => ({ value: String(range), label: t(`usage.range.${range}`) }))}
					onchange={(range) => select(Number(range) as (typeof RANGES)[number])}
				/>
			</div>
		{/snippet}
	</PageHeader>

	<div class="flex flex-col gap-6">
		{#if !data}
			{#if loading}
				<div class="flex flex-col gap-4" data-testid="costs-loading"><Card loading /><Card loading /><Card loading /></div>
			{:else}
				<LoadFailed text={t('usage.error')} onretry={() => load()} testid="costs-error" />
			{/if}
		{:else}
			<div class={['flex flex-col gap-6 transition-opacity', loading && 'opacity-60']} aria-busy={loading}>
				{#if status === 'setup'}
					<div data-testid="costs-setup">
						<EmptyState title={t('usage.setup.title')} icon={ChartColumn}>
							<p class="max-w-md">{t('usage.setup.hint')}</p>
							<Button href={settingsPath('mcp')} class="max-menu:h-11" onclick={openSetup}>{t('usage.setup.action')}</Button>
						</EmptyState>
					</div>
				{:else if status === 'quiet'}
					<div data-testid="costs-quiet">
						<EmptyState title={t('usage.quiet.title')} icon={ChartColumn}>
							<p class="max-w-md">{t('usage.quiet.hint')}</p>
							<Button href={settingsPath('mcp')} class="max-menu:h-11" onclick={openSetup}>{t('usage.setup.action')}</Button>
						</EmptyState>
					</div>
				{:else}
					<div class="flex flex-col gap-3">
						{#if partial}<p class="text-muted-foreground text-[0.8125rem]" data-testid="costs-partial">{partial}</p>{/if}
						<Verdict summary={data} />
						{#if data.unpricedModels.length > 0}
							<Card class="bg-warning-soft flex flex-col gap-2 text-sm" data-testid="costs-unpriced">
								<p class="flex items-start gap-2 font-medium">
									<TriangleAlert class="text-warning mt-0.5 size-4 shrink-0" aria-hidden="true" />{t('usage.unpriced.title')}
								</p>
								<ul class="flex flex-wrap gap-2">
									{#each data.unpricedModels as model (model)}
										<li class="max-w-full">
											<Button variant="outline" class="max-menu:h-10 h-auto min-h-8 max-w-full py-1 text-left whitespace-normal [overflow-wrap:anywhere]" onclick={() => addPrice(model)}>
												{t('usage.unpriced.add', { model })}
											</Button>
										</li>
									{/each}
								</ul>
							</Card>
						{/if}
					</div>
					<Tiles metrics={data.metrics} thresholds={settings?.thresholds ?? {}} />
					<DayChart summary={data} />
					<Breakdown summary={data} />
				{/if}
			</div>
		{/if}
		<!-- Outside the summary branch: a failed load must not discard an unsaved draft. -->
		<Settings bind:this={settingsPanel} {settings} failed={settingsFailed} onretry={loadSettings} onsaved={saved} />
	</div>
</div>

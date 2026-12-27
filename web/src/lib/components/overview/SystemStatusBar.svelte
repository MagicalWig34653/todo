<script lang="ts">
	import { onMount } from 'svelte';
	import { api } from '#lib/api.js';
	import { t } from '#lib/i18n/index.js';
	import { startLiveRefresh } from '#lib/liveRefresh.js';
	import { rememberView, seenView, viewStamp } from '#lib/viewCache.js';
	import { navigate } from '#lib/navigate.js';
	import { ageMinutes, summarize, toneOf, type Ampel, panelState, type SystemStatusResponse } from '#lib/systemStatus.js';
	import { Explainer } from '#lib/components/ui/explainer/index.js';
	import { Badge } from '#lib/components/ui/badge/index.js';

	/** Situation lights of the watcher (Claude quota, Codex, disk). Live via the live token, plus a 60 s poll as fallback. */
	// The last answer paints at once on the next visit, like the rest of the start page.
	const cached = seenView<{ data: SystemStatusResponse; at: number }>('dashboard:system');
	let data = $state<SystemStatusResponse | null>(cached?.data ?? null);
	let failed = $state(false);
	let fetchedAt = $state(cached?.at ?? Date.now());
	let tick = $state(Date.now());

	/** Also called by the retry button of the tile around this bar. */
	export async function reload() {
		const stamp = viewStamp();
		try {
			const res = await api.systemStatus();
			data = res;
			failed = false;
			fetchedAt = Date.now();
			tick = fetchedAt;
			rememberView('dashboard:system', { data: res, at: fetchedAt }, stamp);
		} catch {
			// Background widget: a failed load keeps the last answer (it turns grey by age); a lost session is handled by the page.
			failed = true;
		}
	}

	onMount(() => {
		void reload();
		const stopLive = startLiveRefresh(reload);
		const poll = setInterval(reload, 60_000);
		const clock = setInterval(() => (tick = Date.now()), 15_000);
		return () => {
			stopLive();
			clearInterval(poll);
			clearInterval(clock);
		};
	});

	const rows = $derived(
		(data?.items ?? []).map((item) => ({ item, s: summarize(item, ageMinutes(item, data!.now, fetchedAt, tick)) }))
	);
	const panel = $derived(panelState(data, failed));
	const ampelText = (a: Ampel | null) => (a ? t(`lage.ampel.${a}` as 'lage.ampel.rot') : '');
	const ago = (min: number) => (min < 1 ? t('lage.agoNow') : t('lage.ago', { min }));
	const num = (n: number) => String(Math.round(n * 10) / 10).replace('.', ',');
</script>

{#if panel === 'loading'}
	<!-- One report as it usually looks: the same pieces wrap the same way, so the values arrive without a jump. The minimum
	     height covers the longer "no report yet" hint too, so the tile does not grow for a new account. -->
	<div class="flex min-h-28 flex-wrap content-start items-center gap-x-3 gap-y-1" aria-hidden="true" data-testid="system-status-loading">
		{#each ['w-36', 'w-52', 'w-36', 'w-28'] as width, i (i)}
			<span class={['flex h-5 max-w-full items-center', width]} data-placeholder><span class="bg-muted busy-pending h-3 w-full rounded" style:--i={i + 2}></span></span>
		{/each}
	</div>
{:else}
	<div class="flex min-h-28 flex-col gap-1" role="status" aria-label={t('lage.label')} data-testid="system-status">
		{#each rows as { item, s } (item.source)}
			<div class={['flex flex-wrap items-center gap-x-3 gap-y-1 text-xs', s.stale && 'opacity-60']} data-testid="system-status-row" data-stale={s.stale}>
				{#if s.claude}
					<span class="inline-flex items-center gap-1.5" data-testid="lage-claude">
						<span class="text-muted-foreground">{t('lage.claude')}</span>
						<Badge variant={s.stale ? 'default' : toneOf(s.claude.ampel)}>{ampelText(s.claude.ampel) || '–'}</Badge>
						<span class="text-muted-foreground">{s.claude.accounts.length ? t('lage.accounts', { list: s.claude.accounts.join(', ') }) : t('lage.noAccounts')}</span>
					</span>
				{/if}
				{#if s.codex}
					<span class="inline-flex items-center gap-1.5" data-testid="lage-codex">
						<span class="text-muted-foreground">{t('lage.codex')}</span>
						<Badge variant={s.stale ? 'default' : s.codex.tone}>
							{s.codex.allowed !== null ? t('lage.codexUsed', { used: num(s.codex.used), allowed: num(s.codex.allowed) }) : t('lage.codexUsedOnly', { used: num(s.codex.used) })}
						</Badge>
					</span>
				{/if}
				{#if s.disk}
					<span class="inline-flex items-center gap-1.5" data-testid="lage-disk">
						<span class="text-muted-foreground">{t('lage.disk')}</span>
						<Badge variant={s.stale ? 'default' : toneOf(s.disk.ampel)}>{s.disk.freeGb !== null ? t('lage.diskFree', { gb: num(s.disk.freeGb) }) : ampelText(s.disk.ampel)}</Badge>
					</span>
				{/if}
				<span class="text-muted-foreground" data-testid="lage-age">{ago(s.ageMin)}{#if s.stale}<Badge class="ml-1.5" data-testid="lage-stale">{t('lage.stale')}</Badge>{/if}</span>
			</div>
		{/each}
		{#if panel === 'empty'}
			<div class="text-muted-foreground text-xs" data-testid="system-status-empty">
				<p>{t('lage.none')}</p>
				<!-- The device name stays behind "Mehr erfahren": the start page shows no system names. -->
				<Explainer class="text-xs" text="{t('lage.setup')} {t('lage.setupName')}" />
				<button type="button" class="text-ui-accent-ink min-h-9 underline underline-offset-2" data-testid="system-status-setup" onclick={() => navigate({ view: 'account', area: 'agenten' })}>{t('lage.setupLink')}</button>
			</div>
		{:else if panel === 'error'}
			<p class="text-muted-foreground text-xs" data-testid="system-status-error">{t('lage.error')}</p>
		{/if}
	</div>
{/if}

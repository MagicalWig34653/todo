<script lang="ts">
	import { t } from '#lib/i18n/index.js';
	import { api } from '#lib/api.js';
	import { attempt } from '#lib/notice.svelte.js';
	import { usageView, type AssistantStatus } from '#lib/assistantUsage.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import Panel from '../app/Panel.svelte';

	/** Monthly usage of the server's Claude API connection with the 80 % warning (ADR 0049). Above the generated form. */
	let status = $state<AssistantStatus | null>(null);
	let failed = $state(false);

	async function load() {
		failed = false;
		try {
			status = await api.assistantStatus();
		} catch {
			status = null;
			failed = true;
		}
	}
	$effect(() => {
		attempt(load);
	});
	const view = $derived(status ? usageView(status) : null);
	const barClass = $derived(
		view?.tone === 'over' ? 'bg-destructive' : view?.tone === 'warning' ? 'bg-warning' : view?.tone === 'off' ? 'bg-muted-foreground' : 'bg-primary'
	);
</script>

<Panel title={t('assistant.title')} description={t('assistant.hint')}>
	<div data-testid="assistant-usage" data-tone={view?.tone ?? ''} class="flex flex-col gap-3">
		{#if status && view}
			<p class="text-sm" data-testid="assistant-state">
				<span class="font-medium">{view.month}:</span>
				{t(view.statusKey)}
			</p>
			<div class="flex flex-col gap-1.5">
				<div class="flex flex-wrap items-baseline justify-between gap-2">
					<span class="text-lg font-semibold tabular-nums" data-testid="assistant-cost">{t('assistant.cost', { cost: view.cost, limit: view.limit })}</span>
					<span class="text-muted-foreground text-sm tabular-nums">{Math.round(status.percent)} %</span>
				</div>
				<div
					class="bg-muted h-2 w-full overflow-hidden rounded-full"
					role="progressbar"
					aria-valuemin={0}
					aria-valuemax={100}
					aria-valuenow={view.bar}
					aria-label={t('assistant.bar', { percent: view.bar })}
				>
					<div class="h-full rounded-full {barClass}" style="width: {view.bar}%"></div>
				</div>
			</div>
			{#if view.warningKey}
				<p
					role="status"
					data-testid="assistant-warning"
					class="rounded-lg border px-3 py-2 text-sm {view.tone === 'over'
						? 'border-destructive/40 bg-destructive/10 text-destructive'
						: 'border-warning/40 bg-warning-soft text-warning'}"
				>
					{t(view.warningKey, { percent: status.warnPercent })}
				</p>
			{/if}
			<dl class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
				<dt class="text-muted-foreground">{t('assistant.answered')}</dt>
				<dd class="tabular-nums" data-testid="assistant-answered">{status.answered}</dd>
				<dt class="text-muted-foreground">{t('assistant.forwarded')}</dt>
				<dd class="tabular-nums" data-testid="assistant-forwarded">{status.forwarded}</dd>
				<dt class="text-muted-foreground">{t('assistant.projects')}</dt>
				<dd class="tabular-nums">{status.projectIDs.length}</dd>
				{#if status.models.length}
					<dt class="text-muted-foreground">{t('assistant.models')}</dt>
					<dd class="[overflow-wrap:anywhere]">{status.models.join(', ')}</dd>
				{/if}
			</dl>
		{:else if failed}
			<p class="text-destructive text-sm">{t('assistant.error')}</p>
			<div><Button size="sm" variant="outline" onclick={() => attempt(load)}>{t('assistant.retry')}</Button></div>
		{:else}
			<p class="text-muted-foreground text-sm">{t('assistant.loading')}</p>
		{/if}
	</div>
</Panel>

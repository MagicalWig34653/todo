<script lang="ts">
	import { t } from '#lib/i18n/index.js';
	import { api } from '#lib/api.js';
	import { attempt } from '#lib/notice.svelte.js';
	import { forwardedReasonKey, modelName, releaseValue, releaseView, usageView, type AssistantStatus } from '#lib/assistantUsage.js';
	import { formatUploadTime } from '#lib/attachments.js';
	import { adminSettings, type ServerSetting } from '#lib/adminSettings.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Checkbox } from '#lib/components/ui/checkbox/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import Panel from '../app/Panel.svelte';

	/**
	 * Monthly usage of the server's Claude API connection with the 80 % warning, and the release of projects by name plus
	 * the monthly limit (ADR 0049, f-b9ea9a80 B1: no IDs to type). Saves the two settings assistant.projects and
	 * assistant.monthlyLimitUSD with their versions, like the generated server settings form.
	 */
	let status = $state<AssistantStatus | null>(null);
	let failed = $state(false);
	let settings = $state<Record<string, ServerSetting>>({});
	let chosen = $state(new Set<string>());
	let limit = $state('');
	let busy = $state(false);
	let message = $state<{ ok: boolean; text: string } | null>(null);

	async function load() {
		failed = false;
		try {
			const [s, overview] = await Promise.all([api.assistantStatus(), adminSettings.overview()]);
			status = s;
			settings = Object.fromEntries(overview.settings.filter((x) => x.category === 'assistant').map((x) => [x.key, x]));
			chosen = new Set(s.projects.filter((p) => p.released).map((p) => p.id));
			limit = String(settings['assistant.monthlyLimitUSD']?.value ?? s.limitUSD);
		} catch {
			status = null;
			failed = true;
		}
	}

	function flip(id: string) {
		const next = new Set(chosen);
		if (next.has(id)) next.delete(id);
		else next.add(id);
		chosen = next;
		message = null;
	}

	async function save(event: SubmitEvent) {
		event.preventDefault();
		const projects = settings['assistant.projects'];
		const monthly = settings['assistant.monthlyLimitUSD'];
		if (!projects || !monthly) return;
		busy = true;
		message = null;
		try {
			const value = releaseValue(chosen);
			if (value !== String(projects.value ?? '')) {
				if (value === '') await adminSettings.reset(projects.key, projects.version);
				else await adminSettings.put(projects.key, value, projects.version);
			}
			const n = Number(limit.trim());
			if (limit.trim() !== String(monthly.value ?? '')) await adminSettings.put(monthly.key, n, monthly.version);
			await load();
			message = { ok: true, text: t('assistant.release.saved') };
		} catch (e) {
			const text = (e as { serverMessage?: string }).serverMessage;
			message = { ok: false, text: text ?? t('assistant.release.error') };
		} finally {
			busy = false;
		}
	}
	$effect(() => {
		attempt(load);
	});
	const view = $derived(status ? usageView(status) : null);
	const release = $derived(status ? releaseView(status.projects, t('assistant.project.gone')) : null);
	const locked = $derived(!!settings['assistant.projects']?.locked || !!settings['assistant.monthlyLimitUSD']?.locked);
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
						? 'border-destructive/60 bg-destructive/10 text-foreground'
						: 'border-warning/60 bg-warning-soft text-foreground'}"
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
				<dd class="[overflow-wrap:anywhere]" data-testid="assistant-projects">{release?.released.join(', ') || t('assistant.projects.none')}</dd>
				{#if status.models.length}
					<dt class="text-muted-foreground">{t('assistant.models')}</dt>
					<dd class="[overflow-wrap:anywhere]" data-testid="assistant-models">{status.models.map(modelName).join(', ')}</dd>
				{/if}
			</dl>
			{#if status.recentForwarded?.length}
				<div class="flex flex-col gap-2" data-testid="assistant-recent">
					<h3 class="text-sm font-medium">{t('assistant.recent.title')}</h3>
					<ul class="flex flex-col divide-y rounded-lg border text-sm">
						{#each status.recentForwarded as item (item)}
							<li class="flex flex-col gap-0.5 px-3 py-2 [overflow-wrap:anywhere]">
								<span class="text-muted-foreground text-xs tabular-nums">{formatUploadTime(item.at)} · {item.project ?? t('assistant.project.gone')}</span>
								<span>{t(forwardedReasonKey(item.reason))}</span>
							</li>
						{/each}
					</ul>
				</div>
			{/if}
		{:else if failed}
			<p class="text-destructive text-sm">{t('assistant.error')}</p>
			<div><Button size="sm" variant="outline" onclick={() => attempt(load)}>{t('assistant.retry')}</Button></div>
		{:else}
			<p class="text-muted-foreground text-sm">{t('assistant.loading')}</p>
		{/if}
	</div>
</Panel>

{#if status && release}
	<Panel title={t('assistant.release.title')} description={t('assistant.release.hint')}>
		<form class="flex flex-col gap-4" onsubmit={save} data-testid="assistant-release">
			<p class="text-sm font-medium [overflow-wrap:anywhere]" data-testid="assistant-released" aria-live="polite">
				{release.released.length ? t('assistant.release.current', { projects: release.released.join(', ') }) : t('assistant.release.none')}
			</p>
			{#if locked}<p class="text-muted-foreground text-sm">{t('assistant.release.locked')}</p>{/if}
			{#if release.rows.length}
				<ul class="flex flex-col divide-y rounded-lg border">
					{#each release.rows as row (row.id)}
						<li>
							<label class="flex min-h-11 cursor-pointer items-center gap-3 px-3 py-2" data-testid="assistant-project" data-name={row.label}>
								<Checkbox checked={chosen.has(row.id)} disabled={locked || busy} onchange={() => flip(row.id)} />
								<span class="flex min-w-0 flex-col">
									<span class="text-sm [overflow-wrap:anywhere]">{row.label}</span>
									{#if row.owner}<span class="text-muted-foreground text-xs">{t('assistant.release.owner', { owner: row.owner })}</span>{/if}
								</span>
							</label>
						</li>
					{/each}
				</ul>
			{:else}
				<p class="text-muted-foreground text-sm">{t('assistant.release.empty')}</p>
			{/if}
			<div class="flex flex-col gap-1.5">
				<label for="assistant-limit" class="text-sm font-medium">{t('assistant.release.limit')}</label>
				<Input
					id="assistant-limit"
					class="max-w-40"
					inputmode="numeric"
					bind:value={limit}
					disabled={locked || busy}
					aria-describedby="assistant-limit-hint"
					data-testid="assistant-limit"
				/>
				<p id="assistant-limit-hint" class="text-muted-foreground text-xs">{t('assistant.release.limit_hint')}</p>
			</div>
			<div class="flex flex-wrap items-center gap-3">
				<Button type="submit" size="lg" disabled={locked || busy} data-testid="assistant-save">{t('assistant.release.save')}</Button>
				{#if message}
					<p class="text-sm {message.ok ? 'text-muted-foreground' : 'text-destructive'}" role={message.ok ? 'status' : 'alert'} data-testid="assistant-saved">
						{message.text}
					</p>
				{/if}
			</div>
		</form>
	</Panel>
{/if}

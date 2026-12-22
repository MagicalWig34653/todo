<script lang="ts">
	import { onMount } from 'svelte';
	import { adminSettings, SettingsApiError, type ServerSetting } from '#lib/adminSettings.js';
	import { describeError } from '#lib/errors.js';
	import { t } from '#lib/i18n/index.js';
	import { checklistRows, storedValue, type LocalOnlyOverview } from '#lib/voiceLocalOnly.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import CardSkeleton from '../app/CardSkeleton.svelte';
	import Panel from '../app/Panel.svelte';
	import ProjectChecklist from './ProjectChecklist.svelte';

	/** Verwaltung › OpenAI-Stimme: the projects that are never spoken about through OpenAI, chosen by name (card 1645237C). */
	const KEY = 'voice.localOnlyProjects';
	let overview = $state<LocalOnlyOverview | null>(null);
	let setting = $state<ServerSetting | null>(null);
	let chosen = $state(new Set<string>());
	let saved = $state('');
	let busy = $state(false);
	let failed = $state(false);
	let message = $state<{ ok: boolean; text: string } | null>(null);

	async function load() {
		failed = false;
		try {
			const [list, settings] = await Promise.all([adminSettings.localOnlyProjects(), adminSettings.overview()]);
			overview = list;
			setting = settings.settings.find((s) => s.key === KEY) ?? null;
			chosen = new Set(list.projects.filter((p) => p.selected).map((p) => p.id));
			saved = storedValue(chosen);
		} catch {
			failed = true;
		}
	}
	onMount(() => void load());

	const rows = $derived(
		checklistRows(overview?.projects ?? [], chosen, overview?.locked ?? false).map((r) => ({
			...r,
			label: r.label ?? t('assistant.project.gone'),
			detail: [
				r.owner ? t('assistant.release.owner', { owner: r.owner }) : null,
				r.reason === 'always' ? t('voiceLocalOnly.reason.always') : r.reason === 'parent' ? t('voiceLocalOnly.reason.parent') : null
			]
				.filter(Boolean)
				.join(' · ')
		}))
	);
	const covered = $derived(rows.filter((r) => r.checked).map((r) => r.label));

	function flip(id: string) {
		const next = new Set(chosen);
		if (next.has(id)) next.delete(id);
		else next.add(id);
		chosen = next;
		message = null;
	}

	async function save(event: SubmitEvent) {
		event.preventDefault();
		if (!setting) return;
		busy = true;
		message = null;
		const value = storedValue(chosen);
		try {
			if (value === '') await adminSettings.reset(KEY, setting.version);
			else await adminSettings.put(KEY, value, setting.version);
			await load();
			message = { ok: true, text: t('admin.server.saved') };
		} catch (e) {
			const conflict = e instanceof SettingsApiError && e.isVersionConflict;
			if (conflict) await load();
			message = { ok: false, text: conflict ? t('admin.server.conflict') : e instanceof SettingsApiError && e.serverMessage ? e.serverMessage : describeError(e) };
		} finally {
			busy = false;
		}
	}
</script>

<Panel title={t('voiceLocalOnly.title')} description={t('voiceLocalOnly.hint')}>
	<div class="flex flex-col gap-3" data-testid="voice-local-only">
		{#if overview && setting}
			<form class="flex flex-col gap-3" onsubmit={save}>
				<p class="text-sm font-medium [overflow-wrap:anywhere]" data-testid="voice-local-only-current" aria-live="polite">
					{covered.length ? t('voiceLocalOnly.current', { projects: covered.join(', ') }) : t('voiceLocalOnly.none')}
				</p>
				{#if overview.locked}<p class="bg-warning-soft text-warning rounded-lg px-3 py-2 text-sm" data-testid="voice-local-only-locked">{t('voiceLocalOnly.locked', { env: setting.env })}</p>{/if}
				{#if rows.length}
					<ProjectChecklist {rows} {busy} onflip={flip} testid="voice-local-only-project" />
				{:else}
					<p class="text-muted-foreground text-sm">{t('assistant.release.empty')}</p>
				{/if}
				{#if !overview.locked}
					<div class="flex flex-wrap items-center gap-3">
						<Button type="submit" size="lg" disabled={busy || storedValue(chosen) === saved} data-testid="voice-local-only-save">{t('admin.server.save')}</Button>
						{#if message}
							<p class={['text-sm', message.ok ? 'text-success' : 'text-destructive']} role={message.ok ? 'status' : 'alert'} data-testid="voice-local-only-message">{message.text}</p>
						{/if}
					</div>
				{/if}
			</form>
		{:else if failed}
			<p class="text-destructive text-sm" role="alert">{t('voiceLocalOnly.failed')}</p>
			<div><Button size="sm" variant="outline" onclick={() => load()}>{t('assistant.retry')}</Button></div>
		{:else}
			<CardSkeleton />
		{/if}
	</div>
</Panel>

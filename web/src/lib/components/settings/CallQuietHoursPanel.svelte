<script lang="ts">
	import { onMount } from 'svelte';
	import { fetchCallSettings, quietSavedText, quietWindowProblem, saveCallSettings, type CallSettings } from '#lib/callSettings.js';
	import { t } from '#lib/i18n/index.js';
	import { describeError } from '#lib/errors.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import Panel from '../app/Panel.svelte';

	/** The person's night's rest for calls (card A9A5A6F2). Only shows and requests; the backend checks and applies the window. */
	let start = $state('');
	let end = $state('');
	let loaded = $state(false);
	let loadFailed = $state(false);
	let busy = $state(false);
	let status = $state('');
	// Said next to the form, not in the page banner: on a phone the banner is out of view here.
	let saveError = $state('');

	const problem = $derived(quietWindowProblem(start, end));

	function show(saved: CallSettings) {
		start = saved.quietStart;
		end = saved.quietEnd;
	}
	async function load() {
		loadFailed = false;
		try {
			show(await fetchCallSettings());
			loaded = true;
		} catch {
			loadFailed = true;
		}
	}
	onMount(() => {
		void load();
	});

	async function save(e: SubmitEvent) {
		e.preventDefault();
		if (!loaded || busy || problem) return;
		busy = true;
		edited();
		// A failed save leaves the typed values in the fields.
		try {
			const saved = await saveCallSettings({ quietStart: start, quietEnd: end });
			show(saved);
			status = quietSavedText(saved);
		} catch (error) {
			saveError = t('settings.data.quiet.saveFailed', { error: describeError(error) });
		} finally {
			busy = false;
		}
	}
	function edited() {
		status = '';
		saveError = '';
	}
</script>

<Panel title={t('settings.data.quiet.title')} description={t('settings.data.quiet.text')} class="min-w-0">
	<div class="flex min-w-0 flex-col gap-3 text-sm" data-testid="call-quiet">
		{#if loadFailed}
			<div class="flex flex-col items-start gap-2" data-testid="call-quiet-load-error">
				<p class="text-destructive" role="alert">{t('settings.data.quiet.loadFailed')}</p>
				<Button variant="outline" class="h-auto min-h-9 max-w-full py-1.5 whitespace-normal" onclick={load} data-testid="call-quiet-retry">{t('settings.data.quiet.retry')}</Button>
			</div>
		{:else}
			<!-- The form is there from the start (disabled until the values arrive), so nothing jumps. -->
			<form class="flex flex-wrap items-end gap-3" aria-busy={!loaded} onsubmit={save}>
				<label class="flex flex-col gap-1.5 font-medium">
					<span>{t('settings.data.quiet.start')}</span>
					<Input type="time" class="w-32" bind:value={start} oninput={edited} disabled={!loaded || busy} aria-invalid={problem === 'equal'} data-testid="call-quiet-start" />
				</label>
				<label class="flex flex-col gap-1.5 font-medium">
					<span>{t('settings.data.quiet.end')}</span>
					<Input type="time" class="w-32" bind:value={end} oninput={edited} disabled={!loaded || busy} aria-invalid={problem === 'equal'} aria-describedby={problem === 'equal' ? 'call-quiet-equal' : undefined} data-testid="call-quiet-end" />
				</label>
				<Button type="submit" disabled={!loaded || busy || problem !== null} data-testid="call-quiet-save">{t('settings.data.quiet.save')}</Button>
			</form>
			{#if saveError}
				<p class="text-destructive [overflow-wrap:anywhere]" role="alert" data-testid="call-quiet-save-error">{saveError}</p>
			{/if}
			{#if loaded && problem === 'equal'}
				<p id="call-quiet-equal" class="text-destructive" role="alert" data-testid="call-quiet-equal">{t('error.invalid_quiet_hours')}</p>
			{/if}
		{/if}
		<p role="status" aria-live="polite" class={['min-h-5', status && 'bg-success-soft text-success rounded-lg px-3 py-2']} data-testid="call-quiet-status">{status}</p>
	</div>
</Panel>

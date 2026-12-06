<script lang="ts">
	import { onMount } from 'svelte';
	import { api } from '#lib/api.js';
	import { t } from '#lib/i18n/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import Panel from './app/Panel.svelte';

	// Account switch for the guard's automatic starts (ADR 0033), shown under Settings › Agenten & Runner.
	let allowed = $state<boolean | null>(null);
	let saving = $state(false);
	let error = $state('');
	let loadFailed = $state(false);

	async function load() {
		try {
			allowed = (await api.autoStartSetting()).allowed;
			loadFailed = false;
		} catch {
			loadFailed = true;
		}
	}
	async function save(box: HTMLInputElement) {
		saving = true;
		error = '';
		try {
			allowed = (await api.setAutoStartSetting(box.checked)).allowed;
		} catch {
			error = t('autostart.account.saveFailed');
			await load();
		} finally {
			// Show what the server holds, not what was clicked.
			box.checked = allowed === true;
			saving = false;
		}
	}
	onMount(() => void load());
</script>

<Panel title={t('autostart.account.title')}>
	<label class="flex items-start gap-2 text-sm" for="account-autostart">
		<input
			id="account-autostart"
			type="checkbox"
			role="switch"
			class="focus-visible:ring-ring mt-0.5 size-4 shrink-0 rounded focus-visible:ring-2 focus-visible:outline-none"
			checked={allowed === true}
			disabled={allowed === null || saving}
			aria-describedby="account-autostart-hint"
			onchange={(ev) => save(ev.currentTarget)}
		/>
		<span class="font-medium">{t('autostart.account.label')}</span>
	</label>
	<p id="account-autostart-hint" class="text-muted-foreground text-xs">{t('autostart.account.hint')}</p>
	<p class="text-xs" role="status" aria-live="polite" data-testid="account-autostart-state">{allowed === null ? '' : allowed ? t('autostart.account.on') : t('autostart.account.off')}</p>
	{#if error || loadFailed}<p class="text-destructive text-xs" role="alert" data-testid="account-autostart-error">{loadFailed ? t('autostart.account.loadFailed') : error}</p>{/if}
	{#if loadFailed}<div><Button variant="outline" size="sm" onclick={load}>{t('autostart.account.retry')}</Button></div>{/if}
</Panel>

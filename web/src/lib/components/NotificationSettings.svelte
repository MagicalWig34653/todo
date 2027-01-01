<script lang="ts">
	import { Switch } from '#lib/components/ui/switch/index.js';
	import { getContext } from 'svelte';
	import { api, type PushDevice, type PushPrefs, type PushTestResult } from '#lib/api.js';
	import { t, type MessageKey } from '#lib/i18n/index.js';
	import { instant } from '#lib/instant.svelte.js';
	import { attempt } from '#lib/notice.svelte.js';
	import { PUSH_CATEGORIES, PUSH_DEFAULTS, summarizeTest } from '#lib/notify.js';
	import { formatWhen } from '#lib/planning.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import ProjectNotifyList from './ProjectNotifyList.svelte';
	import { Checkbox } from '#lib/components/ui/checkbox/index.js';

	// A settings page already heads the section: the card with the same title does not say it again.
	const headed = getContext<(() => string[]) | undefined>('settings.sectionTitles');

	let serverEnabled = $state<boolean | null>(null);
	let devices = $state<PushDevice[]>([]);
	/** As stored on the server; `prefs` shows the changes of this tab over it. */
	let stored = $state.raw<PushPrefs>({ categories: { ...PUSH_DEFAULTS }, showContent: false, badge: true });
	const prefs = $derived(instant.show('push-prefs', stored));
	let revokingID = $state<string | null>(null);
	let info = $state<string | null>(null);
	let testing = $state(false);
	let result = $state<PushTestResult | null>(null);

	async function load() {
		[serverEnabled, devices, stored] = await Promise.all([api.pushServerEnabled(), api.listPushDevices(), api.getPushPrefs()]);
	}
	$effect(() => {
		attempt(load);
	});

	const change = (what: string, patch: (shown: PushPrefs) => PushPrefs, body: Parameters<typeof api.setPushPrefs>[0]) =>
		void instant.run<PushPrefs, PushPrefs>('push-prefs', { what, patch, send: () => api.setPushPrefs(body), adopt: (saved) => (stored = saved) });
	const setCategory = (key: string, value: boolean) =>
		change(t(`notify.prefs.${key}` as MessageKey), (p) => ({ ...p, categories: { ...p.categories, [key]: value } }), { categories: { [key]: value } });
	const setFlag = (flag: 'showContent' | 'badge', value: boolean) => change(t(`notify.prefs.${flag}`), (p) => ({ ...p, [flag]: value }), { [flag]: value });
	async function revoke(d: PushDevice) {
		info = null;
		if (await attempt(async () => { await api.revokePushDevice(d.id); await load(); }, load)) {
			revokingID = null;
			info = t('notify.devices.revoked');
		}
	}
	async function sendTest() {
		testing = true;
		result = null;
		info = null;
		try {
			await attempt(async () => {
				result = await api.sendPushTest();
				devices = await api.listPushDevices();
			});
		} finally {
			testing = false;
		}
	}
	const deviceName = (d: PushDevice) => t(`notify.devices.platform.${d.platform}` as MessageKey);
	const summary = $derived(result ? summarizeTest(result) : null);
</script>

<div class="surface-module flex flex-col gap-4 rounded-2xl p-4 sm:p-5" data-testid="notify-settings">
	<div>
		{#if !headed?.().includes(t('notify.title'))}<h3 class="label-mono">{t('notify.title')}</h3>{/if}
		<p class="text-muted-foreground text-xs not-first:mt-1">{t('notify.intro')}</p>
	</div>

	{#if serverEnabled !== null}
		<p class={['rounded-lg px-3 py-2 text-sm', serverEnabled ? 'bg-success-soft text-success' : 'bg-muted text-muted-foreground']} role="status" data-testid="notify-server" data-enabled={serverEnabled}>
			{serverEnabled ? t('notify.server.on') : t('notify.server.off')}
		</p>
	{/if}
	{#if info}<p class="text-sm" role="status" data-testid="notify-info">{info}</p>{/if}

	<section class="flex flex-col gap-2" aria-labelledby="notify-devices-h">
		<h4 id="notify-devices-h" class="label-mono">{t('notify.devices')}</h4>
		{#if devices.length === 0}
			<p class="text-muted-foreground text-sm" data-testid="notify-no-devices">{t('notify.devices.empty')}</p>
		{/if}
		<ul class="flex flex-col gap-2">
			{#each devices as d (d.id)}
				<li class="surface-well rounded-xl p-3 text-sm" data-testid="notify-device">
					<div class="flex flex-wrap items-center gap-2">
						<span class="flex-1">
							<strong>{deviceName(d)}</strong>
							<span class="text-muted-foreground text-xs">· {t(`notify.devices.env.${d.environment}` as MessageKey)}{d.appVersion ? ` · ${d.appVersion}` : ''}</span>
							<span class="text-muted-foreground block text-xs">{t('notify.devices.lastSeen', { when: formatWhen(d.lastSeenAt) })}</span>
						</span>
						<Button size="xs" variant="destructive" aria-label={t('notify.devices.revokeLabel', { name: deviceName(d) })} onclick={() => (revokingID = d.id)}>{t('notify.devices.revoke')}</Button>
					</div>
					{#if revokingID === d.id}
						<div class="mt-2 flex flex-wrap items-center gap-2">
							<span>{t('notify.devices.revokeConfirm')}</span>
							<Button size="sm" variant="destructive" waits onclick={() => revoke(d)}>{t('notify.devices.revoke')}</Button>
							<Button size="sm" variant="ghost" onclick={() => (revokingID = null)}>{t('common.cancel')}</Button>
						</div>
					{/if}
				</li>
			{/each}
		</ul>
	</section>

	<fieldset class="flex min-w-0 flex-col gap-2 [overflow-wrap:break-word]">
		<legend class="label-mono mb-1">{t('notify.prefs')}</legend>
		{#each PUSH_CATEGORIES as key (key)}
			{@const hint = key === 'deploy_reminder'}
			<!-- The reminder only comes with the notices about approvals: indented under them, with a line that says so. -->
			<label class={['flex min-h-9 flex-wrap gap-2.5 text-sm', hint ? 'ml-7 items-start' : 'items-center']}>
				<Checkbox class={hint ? 'mt-0.5' : ''} checked={prefs.categories[key] ?? PUSH_DEFAULTS[key]} onchange={(e) => setCategory(key, e.currentTarget.checked)} data-testid="pref-{key}" aria-describedby={hint ? 'pref-deploy_reminder-hint' : undefined} />
				<span class="min-w-0 flex-1 basis-32">{t(`notify.prefs.${key}` as MessageKey)}{#if hint}<span id="pref-deploy_reminder-hint" class="text-muted-foreground block text-xs">{t('notify.prefs.deploy_reminder.hint')}</span>{/if}</span>
			</label>
		{/each}
		<label class="flex min-h-9 flex-wrap items-start gap-2.5 text-sm">
			<Switch class="mt-0.5" checked={prefs.showContent} onchange={(e) => setFlag('showContent', e.currentTarget.checked)} data-testid="pref-showContent" aria-describedby="pref-showContent-hint" />
			<span class="min-w-0 flex-1 basis-32">{t('notify.prefs.showContent')}<span id="pref-showContent-hint" class="text-muted-foreground block text-xs">{t('notify.prefs.showContent.hint')}</span></span>
		</label>
		<label class="flex min-h-9 flex-wrap items-center gap-2.5 text-sm">
			<Switch checked={prefs.badge} onchange={(e) => setFlag('badge', e.currentTarget.checked)} data-testid="pref-badge" />
			<span class="min-w-0 flex-1 basis-32">{t('notify.prefs.badge')}</span>
		</label>
	</fieldset>

	<div class="flex flex-col gap-2">
		<div class="flex flex-wrap items-center gap-3">
			<Button size="lg" variant="outline" class="h-auto min-h-11 max-w-full whitespace-normal" disabled={testing || serverEnabled === false} onclick={sendTest} data-testid="push-test">
				{testing ? t('notify.test.busy') : t('notify.test')}
			</Button>
			<span class="text-muted-foreground text-xs">{t('notify.test.hint')}</span>
		</div>
		<div aria-live="polite" data-testid="push-test-result">
			{#if result && summary}
				{#if summary.none}
					<p class="text-sm">{t('notify.test.none')}</p>
				{:else}
					<p class="text-sm font-medium">{t('notify.test.summary', { sent: summary.sent, total: summary.total })}</p>
					<ul class="mt-1 flex flex-col gap-1">
						{#each result.devices as d (d.id)}
							<li class="text-sm" data-testid="push-test-device" data-result={d.result}>
								{t(`notify.devices.platform.${d.platform}` as MessageKey)} ·
								{d.result === 'sent' ? t('notify.test.sent') : d.result === 'revoked' ? t('notify.test.revoked') : t('notify.test.failed')}{d.detail ? ` (${d.detail})` : ''}
							</li>
						{/each}
					</ul>
				{/if}
			{/if}
		</div>
	</div>

	<ProjectNotifyList />
</div>

<script lang="ts">
	import { api, type Device, type DeviceChoice, type DeviceCode, type DeviceLimits, type DeviceProject } from '#lib/api.js';
	import type { Work } from '#lib/devices.js';
	import { t } from '#lib/i18n/index.js';
	import { attempt } from '#lib/notice.svelte.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Message } from '#lib/components/ui/message/index.js';
	import Dialog from '../app/Dialog.svelte';
	import CopyBox from '../settings/CopyBox.svelte';
	import DeviceLimitsForm from './DeviceLimitsForm.svelte';
	import DeviceMatrix from './DeviceMatrix.svelte';

	/** First limits and projects, then the one command and the code it asks for; closes over to "Verbunden" once the device answers. */
	let {
		open = $bindable(false),
		projects,
		devices,
		onchanged
	}: { open?: boolean; projects: DeviceProject[]; devices: Device[]; onchanged: () => unknown } = $props();

	let name = $state('');
	let limits = $state<DeviceLimits>({ cpu: 50, ram: 50, disk: 100, when: 'always' });
	let chosen = $state<Record<string, { tests: boolean; builds: boolean }>>({});
	let newTests = $state(false);
	let newBuilds = $state(false);
	let code = $state<DeviceCode | null>(null);
	let busy = $state(false);
	let now = $state(Date.now());

	const rows = $derived(projects.map((project) => ({ ...project, ...chosen[project.projectID] })));
	const connected = $derived(!!code && devices.some((device) => device.id === code?.deviceID && !['waiting', 'expired'].includes(device.state)));
	const seconds = $derived(code ? Math.min(600, Math.max(0, Math.round((Date.parse(code.expiresAt) - now) / 1000))) : 0);

	function choose(choices: DeviceChoice[]) {
		const next = { ...chosen };
		for (const choice of choices) {
			const old = next[choice.projectID] ?? { tests: false, builds: false };
			next[choice.projectID] = { tests: choice.tests ?? old.tests, builds: choice.builds ?? old.builds };
		}
		chosen = next;
	}
	const chooseNew = (work: Work, value: boolean) => (work === 'tests' ? (newTests = value) : (newBuilds = value));

	async function showCommand() {
		busy = true;
		await attempt(async () => {
			code = await api.addDevice({
				name: name.trim(), limits, newTests, newBuilds,
				projects: Object.entries(chosen).map(([projectID, choice]) => ({ projectID, ...choice }))
			});
		}, async () => onchanged());
		busy = false;
	}

	// While the command waits to be typed: count the ten minutes down and look for the device.
	$effect(() => {
		if (!open || !code || connected) return;
		const tick = setInterval(() => (now = Date.now()), 1000);
		const look = setInterval(() => void onchanged(), 3000);
		return () => {
			clearInterval(tick);
			clearInterval(look);
		};
	});
	$effect(() => {
		if (open) return;
		code = null;
		name = '';
		chosen = {};
		newTests = newBuilds = false;
	});
</script>

<Dialog bind:open title={code ? t('devices.commandTitle') : t('devices.add')} sheet class="max-h-none" testid="device-add">
	{#if !code}
		<form
			class="grid grid-cols-1 gap-4"
			onsubmit={(event) => {
				event.preventDefault();
				void showCommand();
			}}
		>
			<label class="grid gap-1"><span>{t('devices.name')}</span><Input class="h-11 text-base" maxlength={60} placeholder={t('devices.namePlaceholder')} bind:value={name} /></label>
			<section>
				<h3 class="font-semibold">{t('devices.limits')}</h3>
				<p class="text-muted-foreground mb-2 text-sm">{t('devices.limitsHint')}</p>
				<DeviceLimitsForm bind:value={limits} />
			</section>
			<section>
				<h3 class="font-semibold">{t('devices.projects')}</h3>
				<p class="text-muted-foreground mb-2 text-sm">{t('devices.projectsHint')}</p>
				<DeviceMatrix projects={rows} {newTests} {newBuilds} onchoose={choose} onnew={chooseNew} />
			</section>
			<section data-testid="device-trust">
				<h3 class="font-semibold">{t('devices.trustTitle')}</h3>
				<p class="text-muted-foreground text-sm">{t('devices.trust')}</p>
			</section>
			<Button type="submit" class="min-h-11 justify-self-end" loading={busy} data-testid="device-show-command">{t('devices.showCommand')}</Button>
		</form>
	{:else}
		<div class="grid grid-cols-1 gap-3">
			{#if connected}
				<Message title={t('devices.connected')} data-testid="device-connected">{t('devices.asksFirst')}</Message>
			{:else if seconds === 0}
				<Message tone="error" data-testid="device-code-expired">{t('devices.codeExpired')}</Message>
			{:else}
				<p class="text-muted-foreground text-sm" data-testid="device-countdown">{t('devices.validFor', { time: `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}` })}</p>
				<CopyBox value={code.command} label={t('devices.command')} testid="device-command" />
				<CopyBox value={code.code} label={t('devices.code')} testid="device-code" />
				<p>{t('devices.asksCode')}</p>
				<ul class="text-muted-foreground list-disc pl-5 text-sm">
					<li>{t('devices.onceOnly')}</li>
					<li>{t('devices.outboundOnly')}</li>
					<li>{t('devices.oneCommandRemoves')}</li>
				</ul>
			{/if}
			<Button variant="outline" class="min-h-11 justify-self-end" onclick={() => (open = false)}>{t('devices.done')}</Button>
		</div>
	{/if}
</Dialog>

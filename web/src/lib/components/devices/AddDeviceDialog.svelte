<script lang="ts">
	import { tick } from 'svelte';
	import Check from '@lucide/svelte/icons/check';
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
	let confirmingClose = $state(false);
	let content = $state<HTMLDivElement | null>(null);
	let keepButton = $state<HTMLButtonElement | null>(null);
	let now = $state(Date.now());

	const rows = $derived(projects.map((project) => ({ ...project, ...chosen[project.projectID] })));
	const connected = $derived(!!code && devices.some((device) => device.id === code?.deviceID && !['waiting', 'expired'].includes(device.state)));
	const seconds = $derived(code ? Math.min(600, Math.max(0, Math.round((Date.parse(code.expiresAt) - now) / 1000))) : 0);

	const completed = $derived(connected || !!code && seconds === 0);
	const closeMessage = $derived(busy ? 'devices.discardPending' : connected ? 'devices.connectedHint'
		: code ? seconds > 0 ? 'devices.discardCode' : 'devices.codeExpired' : 'devices.discardSettings');
	const edited = $derived(name !== '' || limits.cpu !== 50 || limits.ram !== 50 || limits.disk !== 100 || limits.when !== 'always'
		|| newTests || newBuilds || Object.values(chosen).some((choice) => choice.tests || choice.builds));

	async function keepAdding() {
		confirmingClose = false;
		await tick();
		content?.querySelector<HTMLElement>('input,button')?.focus();
	}

	function requestClose() {
		if (confirmingClose) {
			void keepAdding();
		} else if (busy || (!connected && (code || edited))) {
			confirmingClose = true;
		} else {
			open = false;
		}
	}

	$effect(() => {
		if (confirmingClose) keepButton?.focus();
	});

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
		if (busy || code) return;
		busy = true;
		await attempt(async () => {
			code = await api.addDevice({
				name: name.trim(), limits, newTests, newBuilds,
				projects: Object.entries(chosen).map(([projectID, choice]) => ({ projectID, ...choice }))
			});
			now = Date.now();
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
		confirmingClose = false;
		limits = { cpu: 50, ram: 50, disk: 100, when: 'always' };
		name = '';
		chosen = {};
		newTests = newBuilds = false;
	});
</script>

<Dialog bind:open={() => open, (value) => { if (value) open = true; else requestClose(); }} title={confirmingClose ? t('devices.discardTitle') : code ? t('devices.commandTitle') : t('devices.add')} sheet class="max-h-none" testid="device-add">
	<div bind:this={content}>
	{#if confirmingClose}
		<div class="grid gap-4" data-testid="device-discard">
			<p role="status">{t(closeMessage)}</p>
			{#if code && seconds === 0 && !connected}<p>{t('devices.discardSettings')}</p>{/if}
			<div class="flex flex-wrap justify-end gap-2">
				<Button bind:ref={keepButton} class="min-h-11" data-testid="device-discard-keep" onclick={() => void keepAdding()}>{t(completed ? 'devices.discardBack' : 'devices.keepAdding')}</Button>
				<Button variant="destructive" class="min-h-11" disabled={busy} data-testid="device-discard-confirm" onclick={() => { if (!busy) open = false; }}>{t(connected ? 'common.close' : 'devices.discardConfirm')}</Button>
			</div>
		</div>
	{:else if !code}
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
			<!-- Stays in reach however long the list of projects is. -->
			<div class="bg-popover sticky bottom-0 -mx-4 flex justify-end border-t px-4 py-3 sm:-mx-5 sm:px-5">
				<Button type="submit" class="min-h-11" loading={busy} data-testid="device-show-command">{t('devices.showCommand')}</Button>
			</div>
		</form>
	{:else}
		<div class="grid grid-cols-1 gap-3">
			{#if connected}
				<div class="surface-well flex items-start gap-3 rounded-2xl p-4" role="status" data-testid="device-connected">
					<Check class="mt-0.5 size-5 shrink-0" aria-hidden="true" />
					<div class="min-w-0"><p class="font-semibold">{t('devices.connected')}</p><p class="text-muted-foreground text-sm">{t('devices.connectedHint')}</p></div>
				</div>
			{:else if seconds === 0}
				<Message tone="error" data-testid="device-code-expired">{t('devices.codeExpired')}</Message>
			{:else}
				<p class="text-muted-foreground text-sm" data-testid="device-countdown">{t('devices.validFor', { time: `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}` })}</p>
				<CopyBox value={code.command} label={t('devices.command')} testid="device-command" />
				<CopyBox value={code.code} label={t('devices.code')} testid="device-code" />
				<p>{t('devices.asksCode')}</p>
				<section class="surface-well rounded-2xl p-3 text-sm" data-testid="device-preview">
					<h3 class="font-semibold">{t('devices.previewTitle')}</h3>
					<dl class="mt-1">
						<div class="flex flex-wrap gap-x-4"><dt class="min-w-36">{t('devices.cpu')}</dt><dd>{limits.cpu} %</dd></div>
						<div class="flex flex-wrap gap-x-4"><dt class="min-w-36">{t('devices.ram')}</dt><dd>{limits.ram} %</dd></div>
						<div class="flex flex-wrap gap-x-4"><dt class="min-w-36">{t('devices.diskSpace')}</dt><dd>{limits.disk}&nbsp;GB</dd></div>
						<div class="flex flex-wrap gap-x-4"><dt class="min-w-36">{t('devices.times')}</dt><dd>{t(`devices.when.${limits.when}`)}</dd></div>
						<div class="flex flex-wrap gap-x-4"><dt class="min-w-36">{t('devices.previewNew')}</dt><dd>{t('devices.previewCreates')}</dd></div>
					</dl>
				</section>
				<ul class="text-muted-foreground list-disc pl-5 text-sm">
					<li>{t('devices.onceOnly')}</li>
					<li>{t('devices.outboundOnly')}</li>
					<li>{t('devices.oneCommandRemoves')}</li>
				</ul>
			{/if}
			<Button variant="outline" class="min-h-11 justify-self-end" onclick={requestClose}>{t('devices.done')}</Button>
		</div>
	{/if}
	</div>
</Dialog>

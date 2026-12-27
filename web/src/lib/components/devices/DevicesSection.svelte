<script lang="ts">
	import { onMount } from 'svelte';
	import { api, type DeviceList } from '#lib/api.js';
	import { t } from '#lib/i18n/index.js';
	import { attemptLoad } from '#lib/notice.svelte.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Card } from '#lib/components/ui/card/index.js';
	import { EmptyState } from '#lib/components/ui/empty-state/index.js';
	import Dialog from '../app/Dialog.svelte';
	import LoadFailed from '../app/LoadFailed.svelte';
	import LoadingPlaceholder from '../LoadingPlaceholder.svelte';
	import AddDeviceDialog from './AddDeviceDialog.svelte';
	import DeviceDialog from './DeviceDialog.svelte';

	/** The devices of the instance on the machine view; only administrators get this section. */
	let data = $state<DeviceList | null>(null);
	let failed = $state(false);
	let adding = $state(false);
	let stopping = $state(false);
	let openID = $state<string | null>(null);

	const active = $derived((data?.devices ?? []).filter((device) => ['online', 'offline', 'paused', 'removing'].includes(device.state)));

	async function load() {
		try {
			data = await api.devices();
			failed = false;
		} catch {
			failed = true;
		}
	}
	async function stopAll() {
		await attemptLoad(async () => (data = await api.stopDevices()));
		stopping = false;
	}
	onMount(() => {
		void load();
		const timer = setInterval(() => void load(), 15_000);
		return () => clearInterval(timer);
	});
</script>

<section class="mt-6" aria-labelledby="devices-title" data-testid="devices">
	<div class="mb-2 flex flex-wrap items-center justify-between gap-2 px-1">
		<h3 id="devices-title" class="text-[1.0625rem] font-semibold">{t('devices.title')}</h3>
		<div class="flex flex-wrap gap-2">
			{#if active.length > 0}<Button variant="destructive" class="min-h-11" data-testid="devices-stop" onclick={() => (stopping = true)}>{t('devices.stopAll')}</Button>{/if}
			{#if data}<Button variant="outline" class="min-h-11" data-testid="device-add-open" onclick={() => (adding = true)}>{t('devices.add')}</Button>{/if}
		</div>
	</div>
	<p class="text-muted-foreground mb-2 px-1 text-sm">{t('devices.intro')}</p>
	{#if failed}
		<LoadFailed text={t('devices.error')} onretry={load} class="mb-2" />
	{/if}
	{#if !data}
		{#if !failed}<LoadingPlaceholder label={t('devices.loading')} testid="devices-loading" blocks={['h-20', 'h-20']} />{/if}
	{:else if data.devices.length === 0}
		<EmptyState title={t('devices.empty')}><p>{t('devices.emptyHint')}</p></EmptyState>
	{:else}
		<ul class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
			{#each data.devices as device (device.id)}
				<li>
					<Card class="h-full" onclick={() => (openID = device.id)} data-testid="device-card">
						<p class="font-semibold [overflow-wrap:anywhere]">{device.name}</p>
						<p class="text-sm">{t(device.control ? `devices.card.${device.control}` : device.state === 'removed' && device.removedLeft.length > 0 ? 'devices.card.leftovers' : `devices.state.${device.state}`)}{device.running.length > 0 ? ` · ${device.running.length} ${t(device.running.length === 1 ? 'devices.runningOne' : 'devices.running')}` : ''}</p>
						<p class="text-muted-foreground text-sm">{t('devices.allowed', { count: device.allowedProjects, total: device.projectCount })}</p>
					</Card>
				</li>
			{/each}
		</ul>
	{/if}
</section>

<AddDeviceDialog bind:open={adding} projects={data?.projects ?? []} devices={data?.devices ?? []} onchanged={load} />
<DeviceDialog bind:deviceID={openID} onchanged={load} onadd={() => (adding = true)} />
<Dialog bind:open={stopping} title={t('devices.stopAll')} testid="devices-stop-dialog">
	<p class="mb-3">{t('devices.stopAllAsk')}</p>
	<div class="flex justify-end gap-2">
		<Button variant="outline" class="min-h-11" onclick={() => (stopping = false)}>{t('devices.cancel')}</Button>
		<Button variant="destructive" class="min-h-11" data-testid="devices-stop-confirm" onclick={() => void stopAll()}>{t('devices.stopAllConfirm')}</Button>
	</div>
</Dialog>

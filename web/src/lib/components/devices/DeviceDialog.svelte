<script lang="ts">
	import { api, type DeviceChoice, type DeviceDetail, type DeviceJob, type DeviceLimits } from '#lib/api.js';
	import { REMOVE_COMMAND, type Work } from '#lib/devices.js';
	import { t } from '#lib/i18n/index.js';
	import { attempt, attemptLoad } from '#lib/notice.svelte.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Message } from '#lib/components/ui/message/index.js';
	import { Segmented } from '#lib/components/ui/segmented/index.js';
	import Dialog from '../app/Dialog.svelte';
	import LoadFailed from '../app/LoadFailed.svelte';
	import LoadingPlaceholder from '../LoadingPlaceholder.svelte';
	import CopyBox from '../settings/CopyBox.svelte';
	import DeviceLimitsForm from './DeviceLimitsForm.svelte';
	import DeviceMatrix from './DeviceMatrix.svelte';

	/** One device: what it does, its limits and projects, pause and removal. `deviceID` null = closed. */
	let { deviceID = $bindable(null), onchanged }: { deviceID?: string | null; onchanged: () => unknown } = $props();

	let detail = $state<DeviceDetail | null>(null);
	let failed = $state(false);
	let view = $state<'device' | 'projects' | 'limits' | 'remove'>('device');
	let draft = $state<DeviceLimits>({ cpu: 50, ram: 50, disk: 100, when: 'always' });
	let running = $state<'finish' | 'now'>('finish');
	let busy = $state(false);

	const device = $derived(detail?.device);
	const gone = $derived(device?.state === 'removed' || device?.state === 'revoked');
	const unused = $derived(device?.state === 'waiting' || device?.state === 'expired');
	const open = $derived(deviceID !== null);
	const title = $derived(
		!device ? t('devices.title') : view === 'remove' ? t('devices.removeTitle', { name: device.name }) : device.state === 'removed' ? t('devices.removedTitle') : device.name
	);

	async function load() {
		const id = deviceID;
		if (!id) return;
		try {
			const answer = await api.device(id);
			if (id === deviceID) (detail = answer), (failed = false);
		} catch {
			failed = true;
		}
	}
	$effect(() => {
		if (!deviceID) return;
		detail = null;
		failed = false;
		view = 'device';
		void load();
		const timer = setInterval(() => void load(), 5000);
		return () => clearInterval(timer);
	});

	async function write(action: () => Promise<DeviceDetail>) {
		busy = true;
		const ok = await attempt(async () => (detail = await action()), async () => onchanged());
		busy = false;
		return ok;
	}
	const choose = (projects: DeviceChoice[]) => void write(() => api.setDeviceProjects(deviceID!, { projects }));
	const chooseNew = (work: Work, value: boolean) => void write(() => api.setDeviceProjects(deviceID!, work === 'tests' ? { newTests: value } : { newBuilds: value }));

	async function remove(mode: 'finish' | 'now' | 'revoke') {
		const id = deviceID!;
		busy = true;
		const ok = await attemptLoad(async () => {
			const list = await api.removeDevice(id, mode);
			if (!list.devices.some((entry) => entry.id === id)) deviceID = null;
		});
		busy = false;
		await onchanged();
		if (ok) (view = 'device'), await load();
	}

	const jobState = (job: DeviceJob) => t(`devices.job.${job.state === 'done' ? job.outcome! : job.state}`);
	const jobName = (job: DeviceJob) => (job.kind === 'selfcheck' ? t('devices.job.selfcheck') : `${t(`devices.job.${job.kind}`)} · ${job.projectName ?? t('devices.job.hidden')}`);
	const total = (share: number, all: number) => Math.round((all * share) / 100);
</script>

{#snippet line(text: string)}<li class="border-t py-2 first:border-t-0">{text}</li>{/snippet}

<Dialog bind:open={() => open, (value) => !value && (deviceID = null)} {title} sheet testid="device-detail">
	{#if failed && !detail}
		<LoadFailed text={t('devices.error')} onretry={load} />
	{:else if !detail || !device}
		<LoadingPlaceholder label={t('devices.loading')} testid="device-loading" blocks={['col-span-2 h-24', 'col-span-2 h-16']} />
	{:else if view === 'projects'}
		<p class="text-muted-foreground mb-2 text-sm">{t('devices.projectsHint')}</p>
		<DeviceMatrix projects={detail.projects} newTests={detail.newTests} newBuilds={detail.newBuilds} {device} disabled={busy} onchoose={choose} onnew={chooseNew} />
		<div class="mt-3 flex justify-end">
			<Button class="min-h-11" onclick={() => (view = 'device')}>{t('devices.done')}</Button>
		</div>
	{:else if view === 'limits'}
		<p class="text-muted-foreground mb-2 text-sm">{t('devices.lowerHint')}</p>
		<DeviceLimitsForm bind:value={draft} max={device.chosen} />
		<div class="mt-3 flex justify-end gap-2">
			<Button variant="outline" class="min-h-11" onclick={() => (view = 'device')}>{t('devices.cancel')}</Button>
			<Button class="min-h-11" loading={busy} data-testid="device-limits-save" onclick={async () => (await write(() => api.changeDevice(device.id, { limits: draft }))) && (view = 'device')}>{t('devices.save')}</Button>
		</div>
	{:else if view === 'remove'}
		<div class="grid grid-cols-1 gap-3" data-testid="device-remove-preview">
			<section class="surface-well rounded-2xl p-3">
				<h3 class="font-semibold">{t('devices.goes')}</h3>
				<ul>{@render line(t('devices.goesProgram'))}{@render line(t('devices.goesWork'))}{@render line(t('devices.goesAccess'))}</ul>
			</section>
			<section class="surface-well rounded-2xl p-3">
				<h3 class="font-semibold">{t('devices.stays')}</h3>
				<ul>{@render line(t('devices.staysHost'))}{@render line(t('devices.staysHistory'))}</ul>
			</section>
			{#if device.running.length > 0}
				<section>
					<h3 class="mb-1 font-semibold">{t('devices.stillRunning')}</h3>
					<Segmented
						label={t('devices.stillRunning')}
						wrap
						options={[{ value: 'finish', label: t('devices.finishFirst') }, { value: 'now', label: t('devices.stopNow'), testid: 'device-remove-now' }]}
						bind:value={() => running, (value) => (running = value ?? running)}
					/>
					<p class="text-muted-foreground mt-1 text-sm">{t(running === 'finish' ? 'devices.finishHint' : 'devices.stopHint')}</p>
				</section>
			{/if}
			<section class="text-sm">
				<h3 class="font-semibold">{t('devices.offlineTitle')}</h3>
				<p class="text-muted-foreground mb-2">{t('devices.offlineHint')}</p>
				<CopyBox value={REMOVE_COMMAND} label={t('devices.command')} testid="device-remove-command" />
			</section>
			<div class="flex flex-wrap justify-end gap-2">
				<Button variant="outline" class="min-h-11" onclick={() => (view = 'device')}>{t('devices.keep')}</Button>
				<Button variant="destructive" class="min-h-11" loading={busy} data-testid="device-remove-confirm" onclick={() => void remove(running)}>{t('devices.removeConfirm')}</Button>
			</div>
		</div>
	{:else if gone}
		<div class="grid grid-cols-1 gap-3" data-testid="device-gone">
			{#if device.state === 'removed'}
				<div class="surface-screen rounded-2xl p-4">
					<p class="type-dot text-5xl">{device.removedLeft.length}</p>
					<p>{t('devices.leftovers')}</p>
					<p class="mt-2 text-sm" data-testid="device-counted">{t('devices.counted', { gone: (device.removedCounted ?? 0) - device.removedLeft.length, total: device.removedCounted ?? 0 })}</p>
				</div>
			{:else}
				<p>{t('devices.revokedHint')}</p>
				<CopyBox value={REMOVE_COMMAND} label={t('devices.command')} testid="device-remove-command" />
			{/if}
			<Button class="min-h-11 justify-self-end" loading={busy} data-testid="device-forget" onclick={() => void remove('finish')}>{t('devices.forget')}</Button>
		</div>
	{:else}
		<div class="grid grid-cols-1 gap-4">
			<div class="surface-screen rounded-2xl p-4">
				<p data-testid="device-state">{t(`devices.state.${device.state}`)}</p>
				{#if device.control}<p class="text-sm" data-testid="device-control">{t(`devices.control.${device.control}`)}</p>{/if}
				{#if device.limits}
					<div class="mt-2 flex flex-wrap gap-x-6 gap-y-2">
						<p><span class="type-dot block text-4xl">{device.running.length}</span>{t(device.running.length === 1 ? 'devices.runningOne' : 'devices.running')}</p>
						<p><span class="type-dot block text-4xl">{device.cores ? total(device.limits.cpu, device.cores) : `${device.limits.cpu} %`}</span>{device.cores ? t('devices.cores', { total: device.cores }) : t('devices.cpu')}</p>
						<p><span class="type-dot block text-4xl">{device.memoryGB ? total(device.limits.ram, device.memoryGB) : `${device.limits.ram} %`}</span>{device.memoryGB ? t('devices.memory', { total: device.memoryGB }) : t('devices.ram')}</p>
						<p><span class="type-dot block text-4xl">{Math.round((device.diskUsedBytes ?? 0) / 1024 ** 3)}</span>{t('devices.disk', { total: device.limits.disk })}</p>
					</div>
					<p class="mt-2 text-sm">{t(`devices.when.${device.limits.when}`)}</p>
				{/if}
			</div>
			{#if device.state === 'removing'}
				<Message data-testid="device-removing">
					{t('devices.removing')}
					{#snippet action()}<Button variant="outline" size="sm" class="max-menu:h-11" loading={busy} onclick={() => void remove('revoke')}>{t('devices.cutNow')}</Button>{/snippet}
				</Message>
			{/if}
			{#if !unused}
				<section>
					<h3 class="font-semibold">{t('devices.check')}</h3>
					<p class="text-sm" data-testid="device-check">{t(!device.selfCheck ? 'devices.checkWaiting' : device.selfCheck === 'passed' ? 'devices.checkPassed' : 'devices.checkFailed')}</p>
				</section>
			{/if}
			<section class="flex flex-wrap items-center justify-between gap-2">
				<div class="min-w-0 flex-1 basis-40">
					<h3 class="font-semibold">{t('devices.tests')} &amp; {t('devices.builds')}</h3>
					<p class="text-muted-foreground text-sm" data-testid="device-allowed">{t('devices.allowed', { count: device.allowedProjects, total: device.projectCount })}</p>
				</div>
				<Button variant="outline" class="min-h-11" data-testid="device-projects" onclick={() => (view = 'projects')}>{t('devices.change')}</Button>
			</section>
			{#if device.limits && device.state !== 'removing'}
				<section class="flex flex-wrap items-center justify-between gap-2">
					<div class="min-w-0 flex-1 basis-40">
						<h3 class="font-semibold">{t('devices.limits')}</h3>
						<p class="text-muted-foreground text-sm">{t('devices.cpu')} {device.limits.cpu} % · {t('devices.ram')} {device.limits.ram} % · {t('devices.diskSpace')} {device.limits.disk} GB</p>
					</div>
					<Button variant="outline" class="min-h-11" data-testid="device-limits" onclick={() => ((draft = { ...device.limits! }), (view = 'limits'))}>{t('devices.change')}</Button>
				</section>
			{/if}
			<section>
				<h3 class="font-semibold">{t('devices.jobs')}</h3>
				{#if device.paused}<p class="text-muted-foreground text-sm">{t('devices.jobsPaused')}</p>{/if}
				<ul>
					{#each detail.jobs as job (job.id)}
						<li class="border-t py-2 text-sm first:border-t-0" data-testid="device-job">
							<p class="flex justify-between gap-2">
								<span class="min-w-0 [overflow-wrap:anywhere]">{jobName(job)}</span>
								<span class={job.outcome && job.outcome !== 'passed' ? 'text-destructive shrink-0' : 'text-muted-foreground shrink-0'}>{jobState(job)}</span>
							</p>
							{#if job.output}
								<details>
									<summary class="text-muted-foreground flex min-h-11 cursor-pointer items-center">{t('devices.output')}</summary>
									<pre class="surface-well max-h-60 overflow-auto rounded-xl p-2 text-xs whitespace-pre-wrap [overflow-wrap:anywhere]">{job.output}</pre>
								</details>
							{/if}
						</li>
					{:else}
						<li class="text-muted-foreground text-sm">{t('devices.jobsEmpty')}</li>
					{/each}
				</ul>
			</section>
			<div class="flex flex-wrap justify-end gap-2">
				{#if !unused && device.state !== 'removing'}
					<Button variant="outline" class="min-h-11" loading={busy} data-testid="device-pause" onclick={() => void write(() => api.changeDevice(device.id, { paused: !device.paused }))}>
						{t(device.paused ? 'devices.resume' : 'devices.pause')}
					</Button>
				{/if}
				{#if device.state !== 'removing'}
					<Button variant="destructive" class="min-h-11" data-testid="device-remove" onclick={() => (unused ? void remove('finish') : ((running = 'finish'), (view = 'remove')))}>{t('devices.remove')}</Button>
				{/if}
			</div>
		</div>
	{/if}
</Dialog>

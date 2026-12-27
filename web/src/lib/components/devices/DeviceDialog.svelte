<script lang="ts">
	import Check from '@lucide/svelte/icons/check';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import DotMeter from '#lib/components/ui/DotMeter.svelte';
	import { api, type DeviceChoice, type DeviceDetail, type DeviceJob, type DeviceLimits } from '#lib/api.js';
	import { duration, gigabytes, leftovers, REMOVE_COMMAND, toolNames, type Work } from '#lib/devices.js';
	import { t } from '#lib/i18n/index.js';
	import { attempt, attemptLoad } from '#lib/notice.svelte.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Message } from '#lib/components/ui/message/index.js';
	import { Segmented } from '#lib/components/ui/segmented/index.js';
	import Dialog from '../app/Dialog.svelte';
	import LoadFailed from '../app/LoadFailed.svelte';
	import LoadingPlaceholder from '../LoadingPlaceholder.svelte';
	import CopyBox from '../settings/CopyBox.svelte';
	import DeviceJobForm from './DeviceJobForm.svelte';
	import DeviceLimitsForm from './DeviceLimitsForm.svelte';
	import DeviceMatrix from './DeviceMatrix.svelte';

	/** One device: what it does, its limits and projects, pause and removal. `deviceID` null = closed. */
	let { deviceID = $bindable(null), onchanged, onadd }: { deviceID?: string | null; onchanged: () => unknown; onadd: () => void } = $props();

	let detail = $state<DeviceDetail | null>(null);
	let failed = $state(false);
	let view = $state<'device' | 'projects' | 'limits' | 'remove' | 'job'>('device');
	let draft = $state<DeviceLimits>({ cpu: 50, ram: 50, disk: 100, when: 'always' });
	let running = $state<'finish' | 'now'>('finish');
	let busy = $state(false);

	const device = $derived(detail?.device);
	const gone = $derived(device?.state === 'removed' || device?.state === 'revoked');
	const unused = $derived(device?.state === 'waiting' || device?.state === 'expired');
	const left = $derived(leftovers(device?.removedLeft ?? []));
	const checkJob = $derived(detail?.jobs.find((job) => job.kind === 'selfcheck'));
	const usedGB = $derived(gigabytes(device?.diskUsedBytes));
	const gauges = $derived(
		!device?.limits || device.state === 'offline' || device.cpuPercent === undefined
			? []
			: [
					{ label: t('devices.cpu'), percent: device.cpuPercent, text: t('devices.usedOf', { used: device.cpuPercent, limit: device.limits.cpu }) },
					{ label: t('devices.ram'), percent: device.ramPercent ?? 0, text: t('devices.usedOf', { used: device.ramPercent ?? 0, limit: device.limits.ram }) },
					{ label: t('devices.diskSpace'), percent: Math.min(100, Math.round((usedGB * 100) / device.limits.disk)), text: t('devices.usedDisk', { used: usedGB, limit: device.limits.disk }) }
				]
	);
	let clock = $state(Date.now());
	const open = $derived(deviceID !== null);
	const title = $derived(
		!device ? t('devices.title') : view === 'remove' ? t('devices.removeTitle', { name: device.name }) : view === 'job' ? t('devices.startJob') : device.state === 'removed' ? t(left.length ? 'devices.leftTitle' : 'devices.removedTitle') : device.name
	);

	async function load() {
		const id = deviceID;
		if (!id) return;
		try {
			const answer = await api.device(id);
			if (id === deviceID) (detail = answer), (failed = false), (clock = Date.now());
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

	function jobState(job: DeviceJob) {
		if (job.state === 'running' && job.startedAt) return t('devices.job.since', { time: duration((clock - Date.parse(job.startedAt)) / 1000) });
		const state = t(`devices.job.${job.state === 'done' ? job.outcome! : job.state}`);
		return job.state === 'done' && job.seconds !== undefined ? `${state} · ${duration(job.seconds)}` : state;
	}
	const jobName = (job: DeviceJob) => (job.kind === 'selfcheck' ? t('devices.job.selfcheck') : `${t(`devices.job.${job.kind}`)} · ${job.projectName ?? t('devices.job.hidden')}`);
	const total = (share: number, all: number) => Math.round((all * share) / 100);
</script>

{#snippet done(text: string)}
	<li class="flex items-start gap-2 py-1"><Check class="mt-0.5 size-4 shrink-0" aria-hidden="true" /><span class="min-w-0">{text}</span></li>
{/snippet}
{#snippet line(text: string)}<li class="border-t py-2 first:border-t-0">{text}</li>{/snippet}

<Dialog bind:open={() => open, (value) => !value && (deviceID = null)} {title} sheet class="lg:max-w-4xl" testid="device-detail">
	{#if failed && !detail}
		<LoadFailed text={t('devices.error')} onretry={load} />
	{:else if !detail || !device}
		<LoadingPlaceholder label={t('devices.loading')} testid="device-loading" blocks={['col-span-2 h-24', 'col-span-2 h-16']} />
	{:else if view === 'job'}
		<DeviceJobForm projects={detail.projects} {device} oncancel={() => (view = 'device')} onstarted={() => ((view = 'device'), void load())} />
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
				{#if left.length > 0}
					<section data-testid="device-leftovers">
						<h3 class="font-semibold">{t('devices.stillThere')}</h3>
						<ul>{#each left as item (item)}{@render line(item)}{/each}</ul>
						<p class="text-muted-foreground mt-2 mb-2 text-sm">{t('devices.leftHint')}</p>
						<CopyBox value={REMOVE_COMMAND} label={t('devices.command')} testid="device-remove-command" />
					</section>
				{:else}
					<ul class="text-sm" data-testid="device-after">
						{#if usedGB > 0}{@render done(t('devices.freed', { used: usedGB }))}{/if}
						{@render done(t('devices.accessClosed'))}
						{@render done(t('devices.nothingLost'))}
					</ul>
				{/if}
			{:else}
				<p>{t('devices.revokedHint')}</p>
				<CopyBox value={REMOVE_COMMAND} label={t('devices.command')} testid="device-remove-command" />
			{/if}
			<div class="flex flex-wrap justify-end gap-2">
				<Button variant="outline" class="min-h-11" loading={busy} data-testid="device-forget" onclick={() => void remove('finish')}>{t('devices.forget')}</Button>
				{#if left.length === 0}<Button class="min-h-11" data-testid="device-add-new" onclick={() => ((deviceID = null), onadd())}>{t('devices.addNew')}</Button>{/if}
			</div>
		</div>
	{:else}
		<div class="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:items-start lg:gap-x-6">
			<div class="grid grid-cols-1 gap-4">
			<div class="surface-screen rounded-2xl p-4">
				<p data-testid="device-state">{t(`devices.state.${device.state}`)}{device.os ? ` · ${device.os}` : ''}</p>
				{#if device.control}<p class="text-sm" data-testid="device-control">{t(`devices.control.${device.control}`)}</p>{/if}
				{#if device.limits}
					<div class="mt-2 flex flex-wrap gap-x-6 gap-y-2">
						<p><span class="type-dot block text-4xl">{device.running.length}</span>{t(device.running.length === 1 ? 'devices.runningOne' : 'devices.running')}</p>
						<p><span class="type-dot block text-4xl">{device.cores ? total(device.limits.cpu, device.cores) : `${device.limits.cpu} %`}</span>{device.cores ? t('devices.cores', { total: device.cores }) : t('devices.cpu')}</p>
						<p><span class="type-dot block text-4xl">{device.memoryGB ? total(device.limits.ram, device.memoryGB) : `${device.limits.ram} %`}</span>{device.memoryGB ? t('devices.memory', { total: device.memoryGB }) : t('devices.ram')}</p>
						<p><span class="type-dot block text-4xl">{device.limits.disk}</span>{t('devices.disk')}</p>
					</div>
					<p class="mt-2 text-sm">{t('devices.worksWhen', { when: t(`devices.when.${device.limits.when}`) })}</p>
				{/if}
			</div>
			{#if gauges.length > 0}
				<section data-testid="device-usage">
					<h3 class="font-semibold">{t('devices.usage')}</h3>
					{#each gauges as gauge (gauge.label)}
						<div class="mt-2 text-sm">
							<p class="flex flex-wrap justify-between gap-x-2"><span>{gauge.label}</span><span class="text-muted-foreground">{gauge.text}</span></p>
							<DotMeter percent={gauge.percent} aria-label={`${gauge.label}: ${gauge.text}`} />
						</div>
					{/each}
				</section>
			{/if}
			{#if device.state === 'removing'}
				<Message data-testid="device-removing">
					{t('devices.removing')}
					{#snippet action()}<Button variant="outline" size="sm" class="max-menu:h-11" loading={busy} onclick={() => void remove('revoke')}>{t('devices.cutNow')}</Button>{/snippet}
				</Message>
			{/if}
			{#if !unused}
				<section data-testid="device-check">
					<h3 class="font-semibold">{t('devices.check')}</h3>
					{#if device.selfCheck === 'passed'}
						<ul class="text-sm">
							{@render done(t('devices.checkConnected'))}
							{@render done(t('devices.checkClosed'))}
							{@render done(t('devices.checkJob', { time: duration(checkJob?.seconds ?? 0) }))}
							{#if device.recipes.length > 0}{@render done(t('devices.checkFound', { tools: toolNames(device.recipes) }))}{/if}
						</ul>
					{:else}
						<p class="text-sm">{t(device.selfCheck ? 'devices.checkFailed' : 'devices.checkWaiting')}</p>
					{/if}
				</section>
			{/if}
			</div>
			<div class="grid grid-cols-1 gap-4">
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
				<div class="flex flex-wrap items-center justify-between gap-2">
					<h3 class="font-semibold">{t('devices.jobs')}</h3>
					{#if !unused && device.state !== 'removing'}<Button variant="outline" class="min-h-11" data-testid="device-start-job" onclick={() => (view = 'job')}>{t('devices.startJob')}</Button>{/if}
				</div>
				<p class="text-muted-foreground text-sm">{t('devices.jobsHow')}</p>
				{#if device.paused}<p class="text-muted-foreground text-sm">{t('devices.jobsPaused')}</p>{/if}
				<ul>
					{#each detail.jobs as job (job.id)}
						<li class="border-t py-2 text-sm first:border-t-0" data-testid="device-job">
							<p class="flex flex-wrap justify-between gap-x-2">
								<span class="min-w-0 [overflow-wrap:anywhere]">{jobName(job)}</span>
								<span class={['ms-auto', job.outcome && job.outcome !== 'passed' ? 'text-destructive' : 'text-muted-foreground']}>{jobState(job)}</span>
							</p>
							{#if job.output}
								<details class="group">
									<summary class="flex min-h-11 cursor-pointer items-center gap-1 font-medium"><ChevronRight class="size-4 shrink-0 transition-transform group-open:rotate-90 motion-reduce:transition-none" aria-hidden="true" />{t('devices.output')}</summary>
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
		</div>
	{/if}
</Dialog>

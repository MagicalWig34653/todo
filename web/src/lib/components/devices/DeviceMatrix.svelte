<script lang="ts">
	import type { Device, DeviceChoice, DeviceProject } from '#lib/api.js';
	import { allChoice, deviceCan, WORK, type Choice, type Work } from '#lib/devices.js';
	import { t } from '#lib/i18n/index.js';
	import { Checkbox } from '#lib/components/ui/checkbox/index.js';
	import { Input } from '#lib/components/ui/input/index.js';

	/** Which project may run what on one device: all at once, search, projects added later. */
	let {
		projects,
		newTests,
		newBuilds,
		device,
		disabled = false,
		onchoose,
		onnew
	}: {
		projects: DeviceProject[];
		newTests: boolean;
		newBuilds: boolean;
		device?: Device;
		disabled?: boolean;
		onchoose: (choices: DeviceChoice[]) => void;
		onnew: (work: Work, value: boolean) => void;
	} = $props();

	let search = $state('');
	const shown = $derived(projects.filter((project) => project.name.toLocaleLowerCase('de').includes(search.trim().toLocaleLowerCase('de'))));
	const place = (work: Work) => (work === 'tests' ? '@max-[18rem]:col-start-2' : '');
	const chooseAll = (work: Work) => {
		const value = allChoice(projects, work) !== true;
		onchoose(projects.filter((project) => project.repository).map((project) => ({ projectID: project.projectID, [work]: value })));
	};
</script>

{#snippet cell(work: Work, label: string, value: Choice, locked: string | null, change: () => void, testid: string)}
	{#if locked}
		<span class="text-muted-foreground flex min-h-11 items-center justify-center {place(work)}" title={locked} data-testid={testid}>
			<span aria-hidden="true">–</span><span class="sr-only">{label}, {t(`devices.${work}`)}: {locked}</span>
		</span>
	{:else}
		<label class="flex min-h-11 cursor-pointer items-center justify-center {place(work)}">
			<Checkbox
				class="size-6"
				checked={value === true}
				indeterminate={value === 'mixed'}
				{disabled}
				aria-label="{label}, {t(`devices.${work}`)}"
				data-testid={testid}
				onchange={change}
			/>
		</label>
	{/if}
{/snippet}

<!-- Narrow (large text): the name takes its own line, the two boxes stay in their columns. -->
<div class="@container" data-testid="device-matrix">
	<Input type="search" class="h-11 text-base" placeholder={t('devices.search')} aria-label={t('devices.search')} bind:value={search} />
	<div class="text-muted-foreground mt-3 grid grid-cols-[minmax(0,1fr)_3.5rem_3.5rem] gap-1 text-center text-xs" aria-hidden="true">
		<span class="@max-[18rem]:col-span-full"></span>{#each WORK as work (work)}<span class={place(work)}>{t(`devices.${work}`)}</span>{/each}
	</div>
	{#each WORK.filter((work) => !deviceCan(device, work)) as work (work)}
		<p class="text-muted-foreground mt-2 text-sm" data-testid="device-missing-{work}">{t('devices.missingTools', { work: t(`devices.${work}`) })}</p>
	{/each}
	<ul>
		{#if !search.trim() && projects.length > 0}
			<li class="grid grid-cols-[minmax(0,1fr)_3.5rem_3.5rem] items-center gap-1">
				<span class="font-semibold @max-[18rem]:col-span-full">{t('devices.all')}</span>
				{#each WORK as work (work)}
					{@render cell(work, t('devices.all'), allChoice(projects, work), deviceCan(device, work) ? null : t('devices.cannot'), () => chooseAll(work), `device-all-${work}`)}
				{/each}
			</li>
		{/if}
		{#each shown as project (project.projectID)}
			<li class="grid grid-cols-[minmax(0,1fr)_3.5rem_3.5rem] items-center gap-1 border-t py-1" data-testid="device-project">
				<span class="min-w-0 leading-tight [overflow-wrap:anywhere] @max-[18rem]:col-span-full">
					{project.name}
					{#if !project.repository}<span class="text-muted-foreground block text-xs">{t('devices.noRepository')}</span>{/if}
				</span>
				{#each WORK as work (work)}
					{@render cell(
						work,
						project.name,
						project[work],
						!deviceCan(device, work) ? t('devices.cannot') : !project.repository ? t('devices.noRepository') : null,
						() => onchoose([{ projectID: project.projectID, [work]: !project[work] }]),
						`device-choice-${work}`
					)}
				{/each}
			</li>
		{:else}
			<li class="text-muted-foreground py-3 text-sm">{t('devices.noHit')}</li>
		{/each}
		{#if !search.trim()}
			<li class="grid grid-cols-[minmax(0,1fr)_3.5rem_3.5rem] items-center gap-1 border-t py-1">
				<span class="leading-tight @max-[18rem]:col-span-full">{t('devices.new')}<span class="text-muted-foreground block text-xs">{t('devices.newHint')}</span></span>
				{#each WORK as work (work)}
					{@const on = work === 'tests' ? newTests : newBuilds}
					{@render cell(work, t('devices.new'), on, deviceCan(device, work) ? null : t('devices.cannot'), () => onnew(work, !on), `device-new-${work}`)}
				{/each}
			</li>
		{/if}
	</ul>
</div>

<script lang="ts">
	import { api, type Device, type DeviceProject } from '#lib/api.js';
	import { RECIPE_NAMES } from '#lib/devices.js';
	import { t } from '#lib/i18n/index.js';
	import { attempt } from '#lib/notice.svelte.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Select } from '#lib/components/ui/select/index.js';

	/** A person starts a test or build: the same queue agents use. Only what this device may and can do is offered. */
	let { projects, device, oncancel, onstarted }: { projects: DeviceProject[]; device: Device; oncancel: () => void; onstarted: () => void } = $props();

	const offered = (project: DeviceProject) => device.recipes.filter((recipe) => (recipe.endsWith('-build') ? project.builds : project.tests));
	const possible = $derived(projects.filter((project) => project.repository && offered(project).length > 0));

	let projectID = $state('');
	let recipe = $state('');
	let directory = $state('');
	let busy = $state(false);

	const project = $derived(possible.find((one) => one.projectID === projectID) ?? possible[0]);
	const recipes = $derived(project ? offered(project) : []);
	const chosen = $derived(recipes.includes(recipe) ? recipe : recipes[0]);

	async function start(event: SubmitEvent) {
		event.preventDefault();
		busy = true;
		const ok = await attempt(async () => void (await api.queueDeviceJob({ projectID: project!.projectID, recipe: chosen, directory: directory.trim() })));
		busy = false;
		if (ok) onstarted();
	}
</script>

<form class="grid grid-cols-1 gap-3" onsubmit={start} data-testid="device-job-form">
	{#if project}
		<label class="grid gap-1">
			<span>{t('devices.jobProject')}</span>
			<Select class="w-full [&>select]:h-11" data-testid="device-job-project" bind:value={() => project.projectID, (value) => (projectID = String(value))}>
				{#each possible as one (one.projectID)}<option value={one.projectID}>{one.name}</option>{/each}
			</Select>
		</label>
		<label class="grid gap-1">
			<span>{t('devices.jobRecipe')}</span>
			<Select class="w-full [&>select]:h-11" data-testid="device-job-recipe" bind:value={() => chosen, (value) => (recipe = String(value))}>
				{#each recipes as one (one)}<option value={one}>{RECIPE_NAMES[one] ?? one}</option>{/each}
			</Select>
		</label>
		<label class="grid gap-1"><span>{t('devices.jobFolder')}</span><Input class="h-11 text-base" maxlength={200} autocapitalize="off" bind:value={directory} data-testid="device-job-folder" /></label>
		<p class="text-muted-foreground text-sm">{t('devices.jobHint')}</p>
	{:else}
		<p data-testid="device-job-none">{t('devices.jobNone')}</p>
	{/if}
	<div class="flex flex-wrap justify-end gap-2">
		<Button type="button" variant="outline" class="min-h-11" onclick={oncancel}>{t('devices.cancel')}</Button>
		{#if project}<Button type="submit" class="min-h-11" loading={busy} data-testid="device-job-start">{t('devices.jobStart')}</Button>{/if}
	</div>
</form>

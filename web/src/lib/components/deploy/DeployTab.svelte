<script lang="ts">
	import { t } from '#lib/i18n/index.js';
	import { endpointLabel, type DeployTarget } from '#lib/deploy.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Label } from '#lib/components/ui/label/index.js';
	import { Select } from '#lib/components/ui/select/index.js';
	import DeploySync from './DeploySync.svelte';
	import Settings from '@lucide/svelte/icons/settings';

	/**
	 * The "Deploy" tab of a project (card E3A96243), shown only when the project has a deploy target: choose a target, see the
	 * compare of the repository (GitHub) with the server file by file, open one file side by side. Nothing is planned or uploaded here; with edit rights files can be picked and fetched into a branch (card D784060E); targets and uploads stay in the dialog "Deploy-Ziele" (`onmanage`).
	 */
	let { targets, onmanage, canEdit = false }: { targets: DeployTarget[]; onmanage: () => void; canEdit?: boolean } = $props();

	let chosenID = $state('');
	/** The chosen target, or the first one when it was deleted meanwhile. */
	const target = $derived(targets.find((x) => x.id === chosenID) ?? targets[0]);
</script>

<section class="flex min-w-0 flex-col gap-4" data-testid="deploy-tab" aria-label={t('deploy.tab.label')}>
	<div class="flex min-w-0 flex-wrap items-end gap-3">
		<div class="flex min-w-0 flex-col gap-1.5 max-sm:w-full">
			{#if targets.length > 1}
				<Label for="deploy-tab-target-select">{t('deploy.tab.target')}</Label>
				<Select id="deploy-tab-target-select" data-testid="deploy-tab-target-select" value={target?.id} onchange={(e: Event & { currentTarget: HTMLSelectElement }) => (chosenID = e.currentTarget.value)}>
					{#each targets as x (x.id)}<option value={x.id}>{x.name} ({t(x.stage === 'prod' ? 'deploy.stage.prod' : 'deploy.stage.test')})</option>{/each}
				</Select>
			{:else if target}
				<span class="text-muted-foreground text-xs font-semibold tracking-wide uppercase">{t('deploy.tab.target')}</span>
				<p class="flex min-w-0 flex-wrap items-baseline gap-x-2">
					<span class="font-semibold [overflow-wrap:anywhere]" data-testid="deploy-tab-target">{target.name}</span>
					<span class="bg-muted text-muted-foreground rounded-full px-2 py-0.5 text-[11px] font-semibold">{t(target.stage === 'prod' ? 'deploy.stage.prod' : 'deploy.stage.test')}</span>
				</p>
			{/if}
			{#if target}<p class="text-muted-foreground text-xs [overflow-wrap:anywhere]" data-tabular>{endpointLabel(target)}</p>{/if}
		</div>
		<Button size="sm" variant="outline" class="sm:ml-auto max-sm:w-full" data-testid="deploy-tab-manage" onclick={onmanage}><Settings aria-hidden="true" />{t('deploy.tab.manage')}</Button>
	</div>
	<p class="bg-muted/60 rounded-xl border p-3 text-sm" data-testid="deploy-tab-note">{t(canEdit ? 'deploy.tab.note' : 'deploy.tab.noteReadonly')}</p>
	{#if target}
		{#key target.id}
			<DeploySync {target} canManage={false} branch={canEdit} embedded autoCompare onback={() => {}} onplanned={() => {}} />
		{/key}
	{/if}
</section>

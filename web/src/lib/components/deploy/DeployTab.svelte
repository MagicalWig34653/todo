<script lang="ts">
	import { t } from '#lib/i18n/index.js';
	import { stageLabel, type DeployTarget } from '#lib/deploy.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { untrack } from 'svelte';
	import DeployComparison from './DeployComparison.svelte';

	let { targets, projectName, targetsFailed, onretry, historyTarget = $bindable(''), onmanage, canEdit, canDeploy, canManage, focusPlan, startTarget = '' }: {
		targets: DeployTarget[] | null;
		projectName: string;
		targetsFailed: boolean;
		onretry: () => void;
		historyTarget?: string;
		onmanage: () => void;
		canEdit: boolean;
		canDeploy: boolean;
		canManage: boolean;
		focusPlan?: string;
		/** The target a link asked for. */
		startTarget?: string;
	} = $props();

	// A linked plan's target stays chosen after "back to the comparison".
	let chosenID = $state(untrack(() => historyTarget || startTarget));
	const target = $derived(targets?.find((x) => x.id === (historyTarget || chosenID)) ?? targets?.[0]);
</script>

<section class="min-w-0" data-testid="deploy-tab" aria-label={t('deploy.tab.label')}>
	{#if targetsFailed}
		<p role="alert">{t('deploy.loadFailed')}</p>
		<Button variant="outline" onclick={onretry}>{t('deploy.variant.refresh')}</Button>
	{:else if targets === null}
		<p role="status">{t('deploy.loading')}</p>
	{:else if target}
		{#key target.id}
			<DeployComparison {target} {focusPlan} {canEdit} {canDeploy} {canManage} {onmanage} historyOpen={historyTarget === target.id}
				onhistory={() => { chosenID = target.id; historyTarget = historyTarget === target.id ? '' : target.id; }}>
				{#snippet targetPicker(disabled: boolean)}
					{#if targets?.length && targets.length > 1}
						<div class="bg-muted flex flex-wrap gap-1 rounded-lg p-1" role="group" aria-label={t('deploy.tab.target')}>
							{#each targets as option (option.id)}
								<button type="button" class={['rounded-md px-3 py-1.5 text-sm font-medium [overflow-wrap:anywhere]', option.id === target.id ? 'bg-background shadow-sm' : 'text-muted-foreground hover:text-foreground']}
									aria-pressed={option.id === target.id} {disabled} onclick={() => (chosenID = option.id)}>
									{option.name}{option.name === stageLabel(option.stage) ? '' : ` · ${stageLabel(option.stage)}`}
								</button>
							{/each}
						</div>
					{:else}
						<span class="text-sm font-semibold [overflow-wrap:anywhere]" data-testid="deploy-tab-target">
							{target.name}{target.name === stageLabel(target.stage) ? '' : ` · ${stageLabel(target.stage)}`}
						</span>
					{/if}
				{/snippet}
			</DeployComparison>
		{/key}
	{:else}
		<div class="bg-card flex flex-col items-start gap-3 rounded-xl border p-5">
			<h2 class="text-xl font-semibold">{t('deploy.variant.start', { project: projectName })}</h2>
			<p class="text-muted-foreground text-sm">{t(canManage ? 'deploy.variant.startHelp' : 'deploy.variant.askManager')}</p>
			{#if canManage}<Button onclick={onmanage}>{t('deploy.variant.addTarget')}</Button>{/if}
		</div>
	{/if}
</section>

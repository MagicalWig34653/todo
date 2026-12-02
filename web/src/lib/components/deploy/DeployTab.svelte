<script lang="ts">
	import { t } from '#lib/i18n/index.js';
	import { stageLabel, type DeployTarget } from '#lib/deploy.js';
	import DeployComparison from './DeployComparison.svelte';

	let { targets, onmanage, canEdit, canManage }: {
		targets: DeployTarget[];
		onmanage: () => void;
		canEdit: boolean;
		canManage: boolean;
	} = $props();

	let chosenID = $state('');
	const target = $derived(targets.find((x) => x.id === chosenID) ?? targets[0]);
</script>

<section class="min-w-0" data-testid="deploy-tab" aria-label={t('deploy.tab.label')}>
	{#if target}
		{#key target.id}
			<DeployComparison {target} {canEdit} {canManage} {onmanage}>
				{#snippet targetPicker(disabled: boolean)}
					{#if targets.length > 1}
						<div class="bg-muted flex flex-wrap gap-1 rounded-lg p-1" role="group" aria-label={t('deploy.tab.target')}>
							{#each targets as option (option.id)}
								<button type="button" class={['rounded-md px-3 py-1.5 text-sm font-medium [overflow-wrap:anywhere]', option.id === target.id ? 'bg-background shadow-sm' : 'text-muted-foreground hover:text-foreground']}
									aria-pressed={option.id === target.id} {disabled} onclick={() => (chosenID = option.id)}>
									{option.name}{option.name === stageLabel(option.stage) ? '' : ` · ${stageLabel(option.stage)}`}
								</button>
							{/each}
						</div>
					{:else}
						<span class="bg-muted rounded-lg px-3 py-1.5 text-sm font-semibold [overflow-wrap:anywhere]" data-testid="deploy-tab-target">
							{target.name}{target.name === stageLabel(target.stage) ? '' : ` · ${stageLabel(target.stage)}`}
						</span>
					{/if}
				{/snippet}
			</DeployComparison>
		{/key}
	{/if}
</section>

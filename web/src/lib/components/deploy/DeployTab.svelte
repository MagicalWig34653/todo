<script lang="ts">
	import LoadFailed from '#lib/components/app/LoadFailed.svelte';
	import { t } from '#lib/i18n/index.js';
	import { needsEditText, stageLabel, type DeployTarget } from '#lib/deploy.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Card } from '#lib/components/ui/card/index.js';
	import { tick } from 'svelte';
	import DeployComparison from './DeployComparison.svelte';
	import { productionButton } from './ProductionMark.svelte';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';

	let { targets, projectName, targetsFailed, onretry, historyTarget = $bindable(''), onmanage, canEdit, canDeploy, canManage, focusPlan, startTarget = '', project }: {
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
		/** For readers: whom to ask for the edit right. */
		project: { ownerName?: string; ownerType?: string };
	} = $props();

	let chosenID = $state('');
	const ordered = $derived([...(targets ?? [])].sort((a, b) => Number(a.stage === 'prod') - Number(b.stage === 'prod')));
	const linkedTarget = $derived(ordered.find((option) => option.id === startTarget));
	// A comparison link to production asks for a choice. A link to an existing proposal opens its history.
	const needsProductionChoice = $derived(linkedTarget?.stage === 'prod' && !focusPlan);
	const target = $derived(ordered.find((option) => option.id === (historyTarget || chosenID))
		?? (needsProductionChoice ? undefined : linkedTarget ?? ordered.find((option) => option.stage === 'test')));
	let picker = $state<HTMLDivElement>();

	async function choose(id: string) {
		chosenID = id;
		await tick();
		picker?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus({ preventScroll: true });
	}

	function targetName(option: DeployTarget) {
		const label = stageLabel(option.stage);
		return option.name === label ? label : `${option.name} · ${label}`;
	}
</script>

{#snippet targetPicker(disabled: boolean)}
	{#if ordered.length === 1 && ordered[0].stage === 'test'}
		<span class="text-sm font-semibold [overflow-wrap:anywhere]" data-testid="deploy-tab-target">{targetName(ordered[0])}</span>
	{:else}
		<div bind:this={picker} class="surface-well flex flex-wrap gap-1.5 rounded-2xl p-1.5 pb-2" role="group" aria-label={t('deploy.tab.target')}>
			{#each ordered as option (option.id)}
				{@const selected = option.id === target?.id}
				{@const prod = option.stage === 'prod'}
				<Button size="sm" variant={selected ? 'secondary' : 'ghost'}
					class={['h-auto min-h-9 max-w-full shrink whitespace-normal py-1.5 [overflow-wrap:anywhere]',
						prod && (selected ? productionButton : 'text-destructive hover:text-destructive')]}
					aria-pressed={selected} {disabled} onclick={() => void choose(option.id)}>
					{#if prod}<TriangleAlert aria-hidden="true" />{/if}{targetName(option)}
				</Button>
			{/each}
		</div>
	{/if}
{/snippet}

<section class="min-w-0" data-testid="deploy-tab" aria-label={t('deploy.tab.label')}>
	{#if targetsFailed}
		<LoadFailed text={t('deploy.loadFailed')} onretry={onretry} />
	{:else if targets === null}
		<Card loading aria-label={t('deploy.loading')} />
	{:else if target}
		{#key target.id}
			<DeployComparison {target} {focusPlan} {canEdit} {canDeploy} {canManage} lockedReason={needsEditText(project)} {onmanage} historyOpen={historyTarget === target.id}
				onhistory={() => { chosenID = target.id; historyTarget = historyTarget === target.id ? '' : target.id; }} {targetPicker} />
		{/key}
	{:else if ordered.length}
		<Card class="flex flex-wrap items-center gap-3 p-3">
			{@render targetPicker(false)}
			<p class="text-muted-foreground text-sm">{t('deploy.tab.chooseTarget')}</p>
		</Card>
	{:else}
		<Card class="flex flex-col items-start gap-3 p-5">
			<h2 class="text-xl font-semibold">{t('deploy.variant.start', { project: projectName })}</h2>
			<p class="text-muted-foreground text-sm">{t(canManage ? 'deploy.variant.startHelp' : 'deploy.variant.askManager')}</p>
			{#if canManage}<Button onclick={onmanage}>{t('deploy.variant.addTarget')}</Button>{/if}
		</Card>
	{/if}
</section>

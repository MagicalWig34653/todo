<script lang="ts">
	import type { Snippet } from 'svelte';
	import { t } from '#lib/i18n/index.js';
	import { blockerText, isFirstUploadLock, lockExplanation, type DeployPlan } from '#lib/deploy.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import DeployDiffPanel from './DeployDiffPanel.svelte';
	import FileDiff from '@lucide/svelte/icons/file-diff';
	import GitPullRequest from '@lucide/svelte/icons/git-pull-request';
	import Lock from '@lucide/svelte/icons/lock';

	/**
	 * Why a plan is locked, with the diff and "Als Pull Request holen": one box for the history card and the approval, so both
	 * explain the same and offer the same ways (abnahme f-84961703, B1). `overrideWay` names where overwriting happens (B4);
	 * `children` holds what belongs inside the box there, the approval's checkbox.
	 */
	let { plan, targetID, serverLabel, busy, overrideWay, onfetch, children }: {
		plan: DeployPlan;
		targetID: string;
		serverLabel: string;
		busy: boolean;
		overrideWay: 'here' | 'review' | null;
		onfetch?: (files: { path: string; serverPath: string }[], repository: string) => void;
		children?: Snippet;
	} = $props();

	let diffOf = $state<string | null>(null);
	const explain = $derived(lockExplanation(plan.blockers, plan.overridable ? overrideWay : null));
</script>

<div class="bg-warning-soft flex min-w-0 flex-col gap-2 rounded-lg p-3 text-sm" data-testid="deploy-plan-locked">
	<p class="flex items-center gap-2 font-semibold"><Lock class="size-4 shrink-0" aria-hidden="true" />{t('deploy.plans.lockedTitle')}</p>
	{#if explain}
		<p data-testid="deploy-plan-explain-what">{explain.what}</p>
		<p data-testid="deploy-plan-explain-loss">{explain.loss}</p>
		<p class="font-medium" data-testid="deploy-plan-explain-advice">{explain.advice}</p>
		{#if explain.override}<p data-testid="deploy-plan-explain-override">{explain.override}</p>{/if}
	{:else}
		<p>{t(isFirstUploadLock(plan.blockers) ? 'deploy.plans.lockedFirst' : 'deploy.plans.lockedText')}</p>
	{/if}
	<ul class="flex flex-col gap-2">
		{#each plan.blockers as b (b.serverPath)}
			<li class="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-xs [overflow-wrap:anywhere]" data-testid="deploy-plan-blocker">
				<span><span class="font-mono">{b.serverPath}</span>: {blockerText(b)}</span>
				{#if b.reason === 'server_changed' && plan.source}
					<Button size="sm" variant="outline" class="bg-background min-h-11 sm:min-h-9" data-testid="deploy-plan-diff" aria-expanded={diffOf === b.serverPath}
						onclick={() => (diffOf = diffOf === b.serverPath ? null : b.serverPath)}><FileDiff aria-hidden="true" />{t('deploy.plans.explain.diff')}</Button>
				{/if}
			</li>
		{/each}
	</ul>
	{#if diffOf && plan.source}
		<DeployDiffPanel {targetID} serverPath={diffOf} repository={plan.source.repository} commit={plan.source.commit} {serverLabel} onclose={() => (diffOf = null)} />
	{/if}
	{#if onfetch && plan.source && explain}
		<div><Button size="sm" variant="outline" class="bg-background min-h-11 sm:min-h-9" data-testid="deploy-plan-fetch" disabled={busy}
			onclick={() => onfetch(plan.blockers.filter((b) => b.reason === 'server_changed').map((b) => ({ path: b.path, serverPath: b.serverPath })), plan.source!.repository)}>
			<GitPullRequest aria-hidden="true" />{t('deploy.plans.explain.fetch')}</Button></div>
	{/if}
	{#if !plan.overridable}
		<p class="font-medium">{t('deploy.plans.hardLocked')}</p>
	{/if}
	{@render children?.()}
</div>

<script lang="ts">
	import { t, type MessageKey } from '#lib/i18n/index.js';
	import { blockerText, changedAnywayText, doneText, isFirstUploadLock, lockExplanation, supersededText, transferFailureText, hasOpenRollback, isDecidable, isOpenPlan, isWritable, planSource, sortPlans, stageLabel, type DeployPlan, type DeployTarget } from '#lib/deploy.js';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import DeployFileStatus from './DeployFileStatus.svelte';
	import DeployDiffPanel from './DeployDiffPanel.svelte';
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import Lock from '@lucide/svelte/icons/lock';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';

	let { target, canDeploy, onback, onreload, plans, status, busy, onreview, onrollback, onfetch, message }: {
		target: DeployTarget;
		canDeploy: boolean;
		onback: () => void;
		onreload: () => void;
		plans: DeployPlan[];
		status: 'loading' | 'failed' | 'ready';
		busy: boolean;
		onreview: (plan: DeployPlan) => void;
		onrollback: (plan: DeployPlan) => void;
		/** Card 6D52838B: fetch the server changes that lock a plan as a pull request (back in the compare view, where it shows). */
		onfetch?: (files: { path: string; serverPath: string }[], repository: string) => void;
		message: string;
	} = $props();

	const prod = $derived(target.stage === 'prod');
	const writable = $derived(isWritable(target));
	const sorted = $derived(sortPlans(plans));
	/** The lock whose diff is open: plan id and server path. */
	let diffOf = $state<{ plan: string; serverPath: string } | null>(null);

	const stateVariant = (state: string) => (state === 'succeeded' ? 'success' : state === 'failed' ? 'destructive' : state === 'requested' || state === 'running' ? 'warning' : 'outline');
	const when = (iso: string) => new Date(iso).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' });
</script>

<section class="flex min-w-0 flex-col gap-3" data-testid="deploy-plans" aria-labelledby="deploy-plans-title">
	<div><Button size="sm" variant="ghost" data-testid="deploy-plans-back" onclick={onback}><ArrowLeft aria-hidden="true" />{t('deploy.variant.backToCompare')}</Button></div>
	<div class="flex min-w-0 flex-wrap items-center gap-2">
		<h3 id="deploy-plans-title" class="min-w-0 font-semibold [overflow-wrap:anywhere]">{t('deploy.plans.title', { name: target.name })}</h3>
		<Badge variant={target.stage === 'prod' ? 'warning' : 'accent'}>{stageLabel(target.stage)}</Badge>
		<Button size="sm" variant="outline" class="ml-auto" data-testid="deploy-plans-reload" onclick={onreload}>{t('deploy.plans.reload')}</Button>
	</div>
	<p class="text-muted-foreground text-sm">{prod ? (writable ? t('deploy.plans.prod') : t('deploy.prod.plain')) : t('deploy.plans.intro')}</p>
	{#if (target.healthURLs?.length ?? Number(!!target.healthURL)) === 0}
		<p class="text-muted-foreground text-sm">{t('deploy.variant.missingHealth')}</p>
	{/if}
	{#if !canDeploy}
		<p class="bg-muted/60 rounded-xl border p-3 text-sm">{t('deploy.plans.needsDeploy')}</p>
	{/if}
	<p role="status" aria-live="polite" class="text-success text-sm font-medium empty:hidden" data-testid="deploy-plans-status">{message}</p>

	{#if status === 'loading'}
		<p class="text-muted-foreground min-h-16 text-sm" role="status">{t('deploy.plans.loading')}</p>
	{:else if status === 'failed'}
		<p class="text-destructive text-sm font-medium" role="alert">{t('deploy.plans.loadFailed')}</p>
	{:else if plans.length === 0}
		<p class="text-muted-foreground rounded-xl border border-dashed p-4 text-center text-sm" data-testid="deploy-plans-empty">{t('deploy.plans.empty')}</p>
	{:else}
		<ul class="flex flex-col gap-3">
			{#each sorted as plan (plan.id)}
				<li class="bg-card flex min-w-0 flex-col gap-2 rounded-xl border p-3 text-sm" data-testid="deploy-plan" data-plan-id={plan.id} data-state={plan.state} data-kind={plan.kind}>
					<div class="flex min-w-0 flex-wrap items-center gap-2">
						<span class="font-medium">{t(`deploy.plans.kind.${plan.kind}` as MessageKey)}</span>
						<Badge variant={stateVariant(plan.state)} data-testid="deploy-plan-state">{t(plan.state === 'rejected' && plan.ownProposal ? 'deploy.plans.cancelled' : `deploy.plans.state.${plan.state}` as MessageKey)}</Badge>
						<span class="text-muted-foreground text-xs">{when(plan.createdAt)}</span>
					</div>
					{#if supersededText(plan, plans)}
						<p class="text-muted-foreground text-xs" data-testid="deploy-plan-superseded">{supersededText(plan, plans)}</p>
					{/if}
					{#if plan.requestedBy || plan.createdBy || plan.decidedBy}
						<p class="text-muted-foreground text-xs [overflow-wrap:anywhere]">
							{#if plan.requestedBy}{t('deploy.plans.requestedBy', { name: plan.requestedBy })}
							{:else if plan.createdBy}{t('deploy.plans.createdBy', { name: plan.createdBy })}{/if}
							{#if plan.decidedBy}{plan.requestedBy || plan.createdBy ? ' · ' : ''}{t('deploy.plans.decidedBy', { name: plan.decidedBy })}{/if}
						</p>
					{/if}
					{#if planSource(plan)}
						{@const origin = planSource(plan)!}
						<p class="text-muted-foreground text-xs [overflow-wrap:anywhere]" data-testid="deploy-plan-source">{origin.text}</p>
						{#if origin.warning && isOpenPlan(plan)}
							<p class="text-warning flex items-center gap-2 text-xs font-medium" data-testid="deploy-plan-branch-warning"><TriangleAlert class="size-4 shrink-0" aria-hidden="true" />{t('deploy.plans.source.notDefault', { branch: plan.source!.defaultBranch })}</p>
						{/if}
					{/if}
					{#if plan.note}<p class="[overflow-wrap:anywhere]" data-testid="deploy-plan-note">{plan.note}</p>{/if}
					<p data-testid="deploy-plan-counts">{t('deploy.plans.counts', { upload: plan.summary.upload, delete: plan.summary.delete, unchanged: plan.summary.unchanged })}</p>
					{#if plan.summary.serverOnly > 0}<p class="text-muted-foreground text-xs">{t('deploy.plans.serverOnly', { n: plan.summary.serverOnly })}</p>{/if}

					{#if plan.blocked && isOpenPlan(plan)}
						<div class="bg-warning-soft flex min-w-0 flex-col gap-2 rounded-lg p-3" data-testid="deploy-plan-locked">
							<p class="flex items-center gap-2 font-semibold"><Lock class="size-4 shrink-0" aria-hidden="true" />{t('deploy.plans.lockedTitle')}</p>
							{#if lockExplanation(plan.blockers)}
								{@const explain = lockExplanation(plan.blockers)!}
								<p data-testid="deploy-plan-explain-what">{explain.what}</p>
								<p data-testid="deploy-plan-explain-loss">{explain.loss}</p>
								<p class="font-medium" data-testid="deploy-plan-explain-advice">{explain.advice}</p>
							{:else}
								<p>{t(isFirstUploadLock(plan.blockers) ? 'deploy.plans.lockedFirst' : 'deploy.plans.lockedText')}</p>
							{/if}
							<ul class="flex flex-col gap-1">
								{#each plan.blockers as b (b.serverPath)}
									<li class="flex min-w-0 flex-wrap items-center gap-x-2 text-xs [overflow-wrap:anywhere]" data-testid="deploy-plan-blocker">
										<span><span class="font-mono">{b.serverPath}</span>: {blockerText(b)}</span>
										{#if b.reason === 'server_changed' && plan.source}
											<Button size="sm" variant="link" class="h-auto min-h-8 px-0 text-xs" data-testid="deploy-plan-diff" aria-expanded={diffOf?.plan === plan.id && diffOf.serverPath === b.serverPath}
												onclick={() => (diffOf = diffOf?.plan === plan.id && diffOf.serverPath === b.serverPath ? null : { plan: plan.id, serverPath: b.serverPath })}>{t('deploy.plans.explain.diff')}</Button>
										{/if}
									</li>
								{/each}
							</ul>
							{#if diffOf?.plan === plan.id && plan.source}
								<DeployDiffPanel targetID={target.id} serverPath={diffOf.serverPath} repository={plan.source.repository} commit={plan.source.commit}
									serverLabel={target.name} onclose={() => (diffOf = null)} />
							{/if}
							{#if onfetch && plan.source && lockExplanation(plan.blockers)}
								<div><Button size="sm" variant="outline" data-testid="deploy-plan-fetch" disabled={busy}
									onclick={() => onfetch(plan.blockers.filter((b) => b.reason === 'server_changed').map((b) => ({ path: b.path, serverPath: b.serverPath })), plan.source!.repository)}>{t('deploy.plans.explain.fetch')}</Button></div>
							{/if}
							{#if !plan.overridable}
								<p class="font-medium">{t('deploy.plans.hardLocked')}</p>
							{/if}
						</div>
					{/if}

					{#if plan.files.length > 0}
						<details open={isOpenPlan(plan) && plan.files.length <= 20}>
							<summary class="min-h-9 cursor-pointer py-2 text-sm font-semibold">{t('deploy.plans.files', { n: plan.files.length })}</summary>
							<ul class="bg-card divide-y overflow-hidden rounded-xl border">
								{#each plan.files as f (f.serverPath)}
									<li class="min-w-0 px-3 py-2.5 text-sm" data-testid="deploy-plan-file">
										<DeployFileStatus status={f.reason} />
										<span class="font-medium [overflow-wrap:anywhere]">{f.serverPath}</span>
										{#if f.reason === 'older' || f.reason === 'drift'}
											<p class="text-muted-foreground mt-1 text-xs">{t(`deploy.plans.reason.${f.reason}`)}</p>
										{/if}
									</li>
								{/each}
							</ul>
						</details>
					{/if}
					{#if plan.findings.length > 0 && isOpenPlan(plan)}
						<details>
							<summary class="text-muted-foreground min-h-9 cursor-pointer py-2 text-xs">{t('deploy.plans.findings', { n: plan.findings.length })}</summary>
							<ul class="flex flex-col gap-1">
								{#each plan.findings as f (f.path)}<li class="font-mono text-xs [overflow-wrap:anywhere]">{f.path}</li>{/each}
							</ul>
						</details>
					{/if}

					{#if plan.state === 'succeeded'}
						<p class="text-success font-medium" data-testid="deploy-plan-result">{doneText(plan)}</p>
						{#if plan.timeKept === false}<p class="text-muted-foreground text-xs" data-testid="deploy-plan-timenote">{t('deploy.timeNote')}</p>{/if}
					{:else if plan.state === 'failed'}
						<p class="text-destructive font-medium [overflow-wrap:anywhere]" data-testid="deploy-plan-result">{transferFailureText(plan)}{plan.written.length > 0 && plan.failedStep !== 'health' ? ` ${changedAnywayText(plan.written.length)}` : ''}</p>
					{/if}
					{#if plan.state === 'planned' && !isDecidable(plan)}
						<p class="text-muted-foreground text-xs" data-testid="deploy-plan-unasked">{t('deploy.plans.unasked')}</p>
					{/if}
					{#if (canDeploy && isOpenPlan(plan)) || (plan.canRollback && !hasOpenRollback(plans, plan) && writable)}
						<div class="flex flex-wrap gap-2">
							{#if canDeploy && isOpenPlan(plan)}
								<Button size="sm" variant="outline" data-testid="deploy-plan-review" disabled={busy} onclick={() => onreview(plan)}>{t('deploy.variant.reviewPlan')}</Button>
							{:else}
								<Button size="sm" variant="outline" class="h-auto min-h-8 max-w-full whitespace-normal py-1.5 text-left [overflow-wrap:anywhere]" data-testid="deploy-plan-rollback" disabled={busy} onclick={() => onrollback(plan)}>
									{t(plan.kind === 'rollback' ? 'deploy.plans.rollbackAgain' : 'deploy.plans.rollback')}
								</Button>
							{/if}
						</div>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}
</section>

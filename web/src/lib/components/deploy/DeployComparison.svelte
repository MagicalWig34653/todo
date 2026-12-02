<script lang="ts">
	import { onDestroy, onMount, tick, type Snippet } from 'svelte';
	import { api } from '#lib/api.js';
	import { t } from '#lib/i18n/index.js';
	import {
		blockerText, compareChoice, deployErrorText, isWritable, transferFailureText,
		type CompareFile, type DeployPartialUpload, type DeployCompareResult, type DeployGitHubInfo, type DeployPlan, type DeployTarget
	} from '#lib/deploy.js';
	import { branchPullable, fetchToBranch, type BranchOutcome } from '#lib/deployBranch.js';
	import { buildPath } from '#lib/routing.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Select } from '#lib/components/ui/select/index.js';
	import DeployDiffPanel from './DeployDiffPanel.svelte';
	import ArrowRight from '@lucide/svelte/icons/arrow-right';
	import Check from '@lucide/svelte/icons/check';
	import RefreshCw from '@lucide/svelte/icons/refresh-cw';
	import Search from '@lucide/svelte/icons/search';
	import Settings from '@lucide/svelte/icons/settings';

	let { target, targetPicker, canEdit, canManage, onmanage, onhistory }: {
		target: DeployTarget;
		targetPicker: Snippet<[boolean]>;
		canEdit: boolean;
		canManage: boolean;
		onmanage: () => void;
		onhistory: () => void;
	} = $props();

	type Action = 'upload' | 'overwrite' | 'fetch' | 'delete' | 'skip';
	const filters = ['different', 'new', 'changed', 'serverOnly', 'same'] as const;
	type Filter = typeof filters[number];
	const key = (file: CompareFile) => file.serverPath || file.path;
	const pathLabel = (file: CompareFile) => file.path || file.serverPath;

	let info = $state<DeployGitHubInfo | null>(null);
	let comparison = $state<DeployCompareResult | null>(null);
	let repository = $state('');
	let branch = $state('');
	let ref = $state('');
	let loading = $state(true);
	let compareStep = $state(1);
	let comparedAt = $state(0);
	let clock = $state(Date.now());
	let cancelled = $state(false);
	let activeComparison: AbortController | undefined;
	let partial = $state<Record<string, DeployPartialUpload>>({});
	let compareError = $state('');
	let filter = $state<Filter>('different');
	let query = $state('');
	let limit = $state(60);
	let opened = $state('');
	let actions = $state<Record<string, Action>>({});
	let transferring = $state(false);
	let transferError = $state('');
	let verificationStale = $state(false);
	let run = $state<DeployPlan | null>(null);
	let pull = $state<BranchOutcome | null>(null);
	let approval = $state<{ plan: DeployPlan; overwrite: boolean; fetch: CompareFile[] } | null>(null);
	let approvalHeading = $state<HTMLHeadingElement>();
	let mainButton = $state<HTMLButtonElement | null>(null);
	let sourceSettings = $state<HTMLDetailsElement | null>(null);

	const writeEnabled = $derived(canManage && isWritable(target));
	const healthURLs = $derived(target.healthURLs ?? (target.healthURL ? [target.healthURL] : []));
	const comparedMinutes = $derived(Math.floor(Math.max(0, clock - comparedAt) / 60000));
	const files = $derived(comparison?.files ?? []);
	const source = $derived(comparison?.source);
	const visible = $derived(files.filter((file) => belongs(file, filter)
		&& `${file.path} ${file.serverPath}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())));
	const uploads = $derived(files.filter((file) => ['upload', 'overwrite'].includes(action(file))));
	const deletes = $derived(files.filter((file) => action(file) === 'delete'));
	const fetches = $derived(files.filter((file) => action(file) === 'fetch'));
	const conflicts = $derived(files.filter((file) => stateOf(file) === 'conflict' && action(file) === 'skip').length);
	const chosenUploads = $derived(new Set(uploads.map(key)));
	const missingByFile = $derived.by(() => {
		const missing = new Map<string, string[]>();
		for (const file of uploads) {
			const paths = file.requiredUploads?.filter((path) => !chosenUploads.has(path));
			if (paths?.length) missing.set(key(file), paths);
		}
		return missing;
	});
	const requiredFor = $derived.by(() => {
		const uses = new Map<string, string[]>();
		for (const file of uploads) {
			for (const path of file.requiredUploads ?? []) {
				const names = uses.get(path) ?? [];
				names.push(pathLabel(file));
				uses.set(path, names);
			}
		}
		return uses;
	});
	const missingPath = $derived(missingByFile.values().next().value?.[0]);
	const count = $derived(uploads.length + deletes.length + fetches.length);
	const prodWrite = $derived(target.stage === 'prod' && uploads.length + deletes.length > 0);
	const transferLabel = $derived(count === 0 ? t('deploy.variant.noTransfer') : t(prodWrite ? 'deploy.variant.release' : uploads.length + deletes.length === 0
		? 'deploy.variant.fetchOnly' : 'deploy.variant.transfer', { changes: changes(count), target: target.name }));

	function belongs(file: CompareFile, which: Filter) {
		const state = file.uploadState ?? file.status;
		if (which === 'different') return state !== 'same';
		if (which === 'changed') return ['changed', 'older', 'conflict', 'unverified'].includes(state);
		return state === which;
	}
	function changes(n: number) { return t(n === 1 ? 'deploy.variant.changesOne' : 'deploy.variant.changesMany', { n }); }
	const stateOf = (file: CompareFile) => file.held ? 'held' : file.uploadState ?? file.status;
	const pillClass = (file: CompareFile) => ({
		held: 'bg-muted text-muted-foreground',
		same: 'bg-muted text-muted-foreground',
		new: 'bg-success-soft text-success',
		changed: 'bg-warning-soft text-warning',
		unverified: 'bg-warning-soft text-warning',
		conflict: 'bg-destructive/10 text-red-800 dark:text-red-300',
		serverOnly: 'bg-ui-accent/10 text-ui-accent-ink',
		older: 'bg-muted text-muted-foreground'
	})[stateOf(file)];
	const fmtSize = (size: number) => `${(size / 1024).toLocaleString('de-DE', { maximumFractionDigits: 2 })} KB`;
	const fmtDate = (date: string) => new Date(date).toLocaleString('de-DE', {
		day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'
	});

	function action(file: CompareFile): Action {
		if (!writeEnabled && actions[key(file)] !== 'fetch') return 'skip';
		if (actions[key(file)]) return actions[key(file)];
		if (file.wasRolledBack) return 'skip';
		return ['new', 'changed', 'older'].includes(stateOf(file)) ? 'upload' : 'skip';
	}

	function cancelComparison() {
		activeComparison?.abort();
		activeComparison = undefined;
		loading = false;
		cancelled = true;
	}

	async function readComparison(resetRepository = false, preserveResult = false) {
		activeComparison?.abort();
		const controller = new AbortController();
		activeComparison = controller;
		const { signal } = controller;
		loading = true;
		verificationStale = true;
		compareStep = 1;
		cancelled = false;
		compareError = '';
		if (!preserveResult) transferError = '';
		try {
			if (!info?.ok || resetRepository) {
				const next = await api.deployGitHub(target.id, repository || undefined, signal);
				if (signal.aborted) return;
				info = next;
				repository = next.repository ?? repository;
				branch = next.defaultBranch ?? '';
				ref = '';
				if (!next.ok) throw new Error(next.code ?? 'deploy_failed');
			}
			compareStep = 2;
			const result = await api.compareDeployTarget(target.id, { ...compareChoice(repository, branch, ref), inspectDependencies: true }, signal);
			if (signal.aborted) return;
			if (!result.ok) throw new Error(result.code ?? 'deploy_failed');
			comparison = result;
			comparedAt = clock = Date.now();
			verificationStale = false;
			opened = '';
			actions = {};
			partial = {};
			limit = 60;
			if (sourceSettings) sourceSettings.open = false;
		} catch (error) {
			if (!signal.aborted) compareError = deployErrorText(error instanceof Error && error.constructor === Error ? error.message : error);
		} finally {
			if (activeComparison === controller) {
				activeComparison = undefined;
				loading = false;
			}
		}
	}

	onMount(() => {
		if (canEdit) void readComparison();
		const timer = setInterval(() => (clock = Date.now()), 30000);
		return () => clearInterval(timer);
	});
	onDestroy(() => activeComparison?.abort());

	function chooseSection(selection: DeployPartialUpload | null) {
		if (selection) {
			partial[opened] = selection;
			actions[opened] = files.find((file) => key(file) === opened)?.uploadState === 'conflict' ? 'overwrite' : 'upload';
		} else {
			delete partial[opened];
		}
	}

	async function fetchFiles(selected: CompareFile[]) {
		if (selected.length === 0) return;
		pull = await fetchToBranch(api, {
			target, repository, paths: selected.map(pathLabel), reviewCard: target.reviewCardOnFetch !== false
		});
		if (!pull.ok) {
			transferError = deployErrorText(pull.code);
			return;
		}
		for (const file of selected) actions[key(file)] = 'skip';
	}

	async function approve(plan: DeployPlan, overwrite: boolean, toFetch: CompareFile[]) {
		run = await api.approveDeployPlan(plan.id, overwrite, plan.stage === 'prod');
		if (run.state !== 'succeeded') {
			if (run.written.length > 0) {
				await readComparison(false, true);
				verificationStale = true;
			}
			return;
		}
		await readComparison(false, true);
		await fetchFiles(toFetch);
	}

	async function showApproval(plan: DeployPlan, overwrite: boolean, toFetch: CompareFile[]) {
		approval = { plan, overwrite, fetch: toFetch };
		await tick();
		approvalHeading?.focus();
	}

	async function transfer() {
		if (transferring || loading || compareError || missingPath || !source || !count) return;
		transferring = true;
		transferError = '';
		run = null;
		pull = null;
		try {
			if (!uploads.length && !deletes.length) {
				await fetchFiles(fetches);
				return;
			}
			const selected = new Map([...uploads.map((file) => [key(file), 'upload'] as const), ...deletes.map((file) => [key(file), 'delete'] as const)]);
			const toFetch = [...fetches];
			const overrides = new Set(uploads.filter((file) => action(file) === 'overwrite').map(key));
			const result = await api.createDeployPlan(target.id, {
				repository: source.repository, ref: source.commit, only: uploads.map(key), deletes: deletes.map(key),
				...(uploads.some((file) => partial[key(file)]) ? { partial: uploads.flatMap((file) => partial[key(file)] ?? []) } : {})
			});
			if (!result.ok || !result.plan) {
				transferError = deployErrorText(result.code);
				return;
			}
			const plan = result.plan;
			if (plan.blocked && (!plan.overridable || plan.blockers.some((item) => !overrides.has(item.serverPath)))) {
				transferError = t('deploy.variant.changedSinceCompare');
				if (plan.blockers.length) transferError += ` ${blockerText(plan.blockers[0])}`;
				return;
			}
			if (plan.files.length !== selected.size || plan.files.some((file) => selected.get(file.serverPath) !== file.action)) {
				transferError = t('deploy.variant.skipped');
				return;
			}
			const requested = await api.requestDeployPlan(plan.id);
			if (requested.stage === 'prod' || target.stage === 'prod' || deletes.length || overrides.size) {
				await showApproval(requested, plan.blocked, toFetch);
			} else {
				await approve(requested, false, toFetch);
			}
		} catch (error) {
			transferError = deployErrorText(error);
		} finally {
			transferring = false;
		}
	}

	async function settleApproval(reject: boolean) {
		if (!approval || transferring) return;
		const { plan, overwrite, fetch } = approval;
		transferring = true;
		transferError = '';
		try {
			if (reject) await api.rejectDeployPlan(plan.id);
			else await approve(plan, overwrite, fetch);
			approval = null;
			await tick();
			mainButton?.focus();
		} catch (error) {
			transferError = deployErrorText(error);
		} finally {
			transferring = false;
		}
	}

	async function undo() {
		if (!run?.canRollback || transferring) return;
		transferring = true;
		transferError = '';
		try {
			const result = await api.rollbackDeployPlan(run.id);
			if (!result.ok || !result.plan) {
				transferError = deployErrorText(result.code);
				return;
			}
			const plan = await api.requestDeployPlan(result.plan.id);
			if (plan.blocked && !plan.overridable) {
				transferError = t('deploy.variant.changedSinceCompare');
			} else if (plan.stage === 'prod' || plan.blocked || run.kind === 'rollback') {
				await showApproval(plan, plan.blocked, []);
			} else {
				await approve(plan, false, []);
			}
		} catch (error) {
			transferError = deployErrorText(error);
		} finally {
			transferring = false;
		}
	}
</script>

{#if approval}
	{@const plan = approval.plan}
	{@const undoing = plan.kind === 'rollback'}
	{@const reapplying = undoing && run?.kind === 'rollback'}
	<div class="bg-card flex flex-col gap-4 rounded-xl border p-4 sm:p-5" data-testid="deploy-approval">
		<h2 bind:this={approvalHeading} tabindex="-1" class="text-xl font-semibold">
			{undoing ? t(reapplying ? 'deploy.variant.reapplyQuestion' : 'deploy.variant.undoQuestion', { target: plan.targetName })
				: t('deploy.variant.question', { changes: changes(plan.files.length), target: plan.targetName })}
		</h2>
		<p class="text-muted-foreground text-sm">{t('deploy.variant.backup')}</p>
		{#if reapplying}
			<p class="text-destructive text-sm">{t('deploy.variant.restoreWarning')}</p>
		{/if}
		{#if !undoing && source}
			<p class="text-muted-foreground text-sm">{t('deploy.variant.approvalSource', { ref: source.ref, commit: source.commit.slice(0, 7) })}</p>
			{#if !source.onDefaultBranch}
				<p class="text-warning text-sm">{t('deploy.plans.source.notDefault', { branch: source.defaultBranch })}</p>
			{/if}
		{/if}
		{#if plan.summary.delete}<p class="text-destructive text-sm font-medium">{t('deploy.variant.deleteConfirm')}</p>{/if}
		<ul class="divide-y rounded-lg border" aria-label={t('deploy.variant.action')}>
			{#each plan.files as file (file.serverPath)}
				<li class="flex flex-wrap justify-between gap-2 px-3 py-2 text-sm [overflow-wrap:anywhere]">
					<span class="font-medium">{file.serverPath}</span>
					<span class={file.action === 'delete' ? 'text-destructive' : 'text-muted-foreground'}>
						{t(file.action === 'delete' ? 'deploy.variant.delete' : 'deploy.variant.upload')}
					</span>
				</li>
			{/each}
		</ul>
		{#each plan.blockers as blocker (blocker.serverPath)}
			<p class="text-destructive text-sm">{blocker.serverPath}: {blockerText(blocker)}</p>
		{/each}
		{#if transferError}<p class="text-destructive text-sm" role="alert">{transferError}</p>{/if}
		<div class="flex flex-wrap justify-end gap-2">
			<Button variant="outline" disabled={transferring} onclick={() => void settleApproval(true)}>{t('deploy.plans.reject')}</Button>
			<Button variant={plan.stage === 'prod' || plan.summary.delete || reapplying ? 'destructive' : 'default'} disabled={transferring}
				class={plan.stage === 'prod' ? 'bg-red-800 text-white hover:bg-red-900 dark:bg-red-800 dark:hover:bg-red-900' : undefined}
				onclick={() => void settleApproval(false)}>
				{transferring ? t('deploy.variant.busy') : undoing ? t(reapplying ? 'deploy.variant.approveReapply' : 'deploy.variant.approveUndo', { target: plan.targetName })
					: t('deploy.variant.approve', { changes: changes(plan.files.length), target: plan.targetName })}
			</Button>
		</div>
	</div>
{:else}
	<div class="flex min-w-0 flex-col gap-3">
		<div class="bg-card flex min-w-0 flex-wrap items-center gap-3 rounded-xl border px-3 py-3 sm:px-4">
			{@render targetPicker(transferring)}
			<div class="min-w-0 flex-1 text-sm [overflow-wrap:anywhere] max-sm:basis-full">
				{#if comparison}
					<p class="flex items-center gap-2 font-semibold"><span class="bg-success size-2 shrink-0 rounded-full" aria-hidden="true"></span>
						{t('deploy.variant.connection', { host: target.host + (target.basePath ? `/${target.basePath.replace(/^\//, '')}` : '') })}
					</p>
					{#if source}
						<p class="text-muted-foreground text-xs" data-testid="deploy-sync-source">{t('deploy.variant.source', { repository: source.repository, ref: source.ref })}</p>
						<p class="text-muted-foreground text-xs">{t(comparedMinutes ? 'deploy.variant.checkedAgo' : 'deploy.variant.checkedNow', { minutes: comparedMinutes })}</p>
					{/if}
				{/if}
			</div>
			{#if canEdit}
				<Button size="sm" variant="ghost" disabled={transferring} onclick={onhistory}>{t('deploy.plans.open')}</Button>
				<Button size="sm" variant="ghost" disabled={loading || transferring} onclick={() => void readComparison()}>
					<RefreshCw aria-hidden="true" />{t('deploy.variant.refresh')}
				</Button>
			{/if}
			{#if canManage}
				<Button size="sm" variant="outline" data-testid="deploy-tab-manage" disabled={transferring} onclick={onmanage}>
					<Settings aria-hidden="true" />{t('deploy.variant.settings')}
				</Button>
			{/if}
		</div>

		{#if !canEdit}
			<p class="text-muted-foreground text-sm">{t('deploy.variant.readOnly')}</p>
		{/if}
		{#if canEdit && loading}
			<div class="bg-card flex flex-wrap items-center gap-3 rounded-xl border p-3" data-testid="deploy-compare-loading">
				<div class="min-w-0 flex-1">
					<p role="status" class="text-sm">{t(compareStep === 1 ? 'deploy.variant.progressSource' : 'deploy.variant.progressServer')}</p>
					<progress class="w-full accent-[var(--ui-accent)]" max="2" value={compareStep - 1} aria-label={t('deploy.sync.comparing')}></progress>
				</div>
				<Button variant="outline" onclick={cancelComparison}>{t('common.cancel')}</Button>
			</div>
		{:else if cancelled}
			<p role="status" class="text-muted-foreground text-sm">{t('deploy.variant.cancelled')}</p>
		{/if}
		{#if compareError}
			<div class="rounded-xl border p-4 text-sm">
				<p class="text-destructive" role="alert">{compareError}</p>
				{#if comparedAt}<p>{t('deploy.variant.lastConnection', { time: fmtDate(new Date(comparedAt).toISOString()) })}</p>{/if}
				<div class="mt-2 flex flex-wrap gap-2">
					<Button size="sm" variant="outline" onclick={() => void readComparison()}>{t('deploy.variant.retryCompare')}</Button>
					{#if canManage}<Button size="sm" variant="outline" onclick={onmanage}>{t('deploy.variant.checkTarget')}</Button>{/if}
				</div>
			</div>
		{/if}
		{#if transferError}<p class="text-destructive text-sm" data-testid="deploy-transfer-error" role="alert">{transferError}</p>{/if}
		{#if run}
			<div class="bg-card flex flex-wrap items-center gap-3 rounded-xl border px-4 py-3" data-testid="deploy-result">
				<div class="min-w-0 basis-full text-sm [overflow-wrap:anywhere] sm:flex-1">
					{#if run.state === 'succeeded'}
						<p role="status" class="text-success font-semibold">
							{run.kind === 'rollback' ? t('deploy.variant.restored', { target: run.targetName })
								: t('deploy.variant.transferred', { changes: changes(run.written.length), target: run.targetName })}
							{#if run.healthStatus}{t('deploy.variant.httpOK')}
							{:else if run.written.length}{t('deploy.variant.missingHealth')}{/if}
						</p>
					{:else}
						<div role="alert" class="space-y-1">
							<p class="font-semibold text-red-800 dark:text-red-300">{transferFailureText(run)}</p>
							{#if run.failedStep === 'health' && run.written.length}
								<p>{t('deploy.variant.failureFiles', { paths: run.written.slice(0, 3).join(', ') + (run.written.length > 3 ? t('deploy.variant.failureMore', { n: run.written.length - 3 }) : '') })}</p>
								{#if run.failedHealthURL}<p>{t('deploy.variant.failurePage', { url: run.failedHealthURL })}</p>{/if}
								{#if run.canRollback}<p>{t('deploy.variant.failureBackup')}</p>{/if}
							{/if}
							{#if run.written.length && run.failedStep !== 'health'}
								<p>{t('deploy.variant.partial', { n: run.written.length })}</p>
							{/if}
						</div>
					{/if}
				</div>
				{#if target.healthURL && run.written.length}
					<a class="text-ui-accent-ink text-sm font-medium underline underline-offset-2" href={target.healthURL} target="_blank" rel="noopener noreferrer">{t('deploy.variant.openSite')}</a>
				{/if}
				{#if canManage && run.canRollback}
					<Button size="sm" variant="outline" disabled={transferring} onclick={() => void undo()}>{t(run.kind === 'rollback' ? 'deploy.variant.returnToRemovedVersion' : 'deploy.variant.undo')}</Button>
				{/if}
			</div>
		{/if}
		{#if pull?.ok && pull.pr?.pullRequest}
			<div role="status" class="bg-card flex flex-wrap items-center gap-3 rounded-xl border px-4 py-3 text-sm" data-testid="deploy-branch-result">
				<span class="font-semibold">{t('deploy.branch.opened', { n: pull.pr.pullRequest.number, count: pull.pr.files?.length ?? 0 })}</span>
				<a class="text-ui-accent-ink underline" href={pull.pr.pullRequest.url} target="_blank" rel="noopener noreferrer">{t('deploy.sync.prLink')}</a>
				{#if pull.card}<a class="text-ui-accent-ink underline" href={buildPath({ view: 'project', projectID: target.projectID, sub: 'deploy', card: { type: 'task', id: pull.card.id } })}>{t('deploy.branch.cardLink')}</a>{/if}
				{#if pull.cardFailed}<span>{t('deploy.branch.cardFailed')}</span>{/if}
			</div>
		{/if}
		{#if comparison}
			<div class="flex min-w-0 flex-wrap items-center gap-2">
				<div class="bg-muted flex flex-wrap gap-1 rounded-lg p-1" role="group" aria-label={t('deploy.sync.filter')}>
					{#each filters as option (option)}
						<button type="button" class={['inline-flex min-h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium',
							filter === option ? 'bg-background shadow-sm' : 'text-muted-foreground hover:text-foreground']}
							data-testid={`deploy-filter-${option}`} aria-pressed={filter === option} onclick={() => { filter = option; limit = 60; }}>
							{#if filter === option}<Check class="size-3" aria-hidden="true" />{/if}
							{t(`deploy.variant.${option}`)} <span class="text-muted-foreground tabular-nums">{files.filter((file) => belongs(file, option)).length}</span>
						</button>
					{/each}
				</div>
				<div class="relative min-w-32 flex-1 sm:ml-auto sm:max-w-52">
					<Search class="pointer-events-none text-muted-foreground absolute top-2.5 left-2.5 size-4" aria-hidden="true" />
					<Input class="h-9 pl-8 text-sm" aria-label={t('deploy.variant.search')} placeholder={t('deploy.variant.search')} bind:value={query} oninput={() => (limit = 60)} />
				</div>
			</div>

			<div class="bg-card overflow-hidden rounded-xl border" role="table" aria-label={t('deploy.tab.label')}>
				<div role="row" class="files-grid bg-muted/60 text-muted-foreground hidden border-b px-3 py-2 text-xs font-semibold sm:grid">
					<span role="columnheader">{t('deploy.variant.local', { ref: source?.ref ?? '–' })}</span>
					<span role="columnheader" class="text-center">{t('deploy.variant.action')}</span>
					<span role="columnheader" class="text-right">{t('deploy.variant.server', { target: target.name })}</span>
				</div>
				{#each visible.slice(0, limit) as file (key(file))}
					{@const state = stateOf(file)}
					{@const choice = action(file)}
					{@const uses = requiredFor.get(key(file))}
					{@const needed = missingByFile.get(key(file)) ?? file.requiredUploads}
					<div role="row" class={['files-grid grid items-center gap-x-2 gap-y-1 border-b px-3 py-2.5 last:border-b-0 sm:gap-x-4', opened === key(file) && 'bg-ui-accent/10']}
						data-testid="deploy-sync-file" data-path={file.path} data-status={file.status}>
						<div role="cell" class="file-local min-w-0">
							<span class={['mr-1 inline-block rounded-full px-2 py-0.5 text-xs font-medium', pillClass(file)]}>{t(`deploy.variant.${state}`)}</span>
							{#if !file.held}
								<button type="button" class={['text-left text-sm font-medium [overflow-wrap:anywhere] underline underline-offset-2', file.status === 'serverOnly' && 'sm:hidden']}
									aria-label={`${pathLabel(file)} · ${t('deploy.variant.showDiff')}`} aria-expanded={opened === key(file)} data-testid="deploy-sync-open" onclick={() => (opened = opened === key(file) ? '' : key(file))}>
									{pathLabel(file)}
								</button>
								{#if file.status === 'serverOnly'}<span class="text-muted-foreground hidden text-xs sm:inline">{t('deploy.variant.absent')}</span>{/if}
							{:else}
								<span class="text-sm font-medium [overflow-wrap:anywhere]">{pathLabel(file)}</span>
								<p class="text-muted-foreground text-xs">{t(file.held === 'secret_name' ? 'deploy.variant.secretReason' : 'deploy.variant.pathReason')}</p>
							{/if}
							{#if needed?.length}<p class={['mt-1 text-xs [overflow-wrap:anywhere]', missingByFile.has(key(file)) ? 'text-red-800 dark:text-red-300' : 'text-muted-foreground']}>{t('deploy.variant.requiresPaths', { paths: needed.join(', ') })}</p>{/if}
							{#if uses?.length}<p class="text-muted-foreground text-xs [overflow-wrap:anywhere]">{t('deploy.variant.requiredFor', { paths: uses.slice(0, 3).join(', ') })}</p>{/if}
							{#if file.wasRolledBack}<p class="text-warning text-xs">{t('deploy.variant.skippedAfterRollback')}</p>{/if}
							{#if partial[key(file)]}<p class="text-muted-foreground text-xs">{t('deploy.variant.partialSelected')}</p>{/if}
							{#if file.status !== 'serverOnly'}
								<p class="text-muted-foreground mt-1 text-xs tabular-nums">
									<span class="sm:hidden">{t('deploy.variant.local', { ref: source?.ref ?? '–' })} ·&nbsp;</span>
									{file.repoSize == null ? t('deploy.variant.absent') : fmtSize(file.repoSize)}
									{#if file.repoModified} · {t('deploy.variant.localChanged', { date: fmtDate(file.repoModified) })}
									{:else if source?.committedAt && file.repoSize != null} · {t('deploy.variant.snapshotDate', { date: fmtDate(source.committedAt) })}{/if}
								</p>
							{/if}
						</div>
						<div role="cell" class="file-action justify-self-center">
							{#if !file.held && state !== 'same' && (writeEnabled || (branchPullable(file) && source?.onDefaultBranch))}
								<Select class={['max-w-[8.8rem] sm:max-w-none [&_select]:h-9 [&_select]:text-xs [&_select]:font-semibold',
									choice === 'upload' ? '[&_select]:border-ui-accent/40 [&_select]:bg-ui-accent/10 [&_select]:text-ui-accent-ink'
									: choice === 'delete' || choice === 'overwrite' ? '[&_select]:border-destructive/40 [&_select]:text-destructive'
									: state === 'conflict' && choice === 'skip' ? '[&_select]:border-warning/40 [&_select]:text-warning' : '']}
									aria-label={t('deploy.variant.fileAction', { path: pathLabel(file) })}
									disabled={transferring} value={choice}
									onchange={(e: Event & { currentTarget: HTMLSelectElement }) => (actions[key(file)] = e.currentTarget.value as Action)}>
									<option value="skip">{t(state === 'conflict' ? 'deploy.variant.choose' : 'deploy.variant.skip')}</option>
									{#if writeEnabled && state === 'conflict'}<option value="overwrite">{t('deploy.variant.overwrite')}</option>{/if}
									{#if writeEnabled && ['new', 'changed', 'older'].includes(state)}<option value="upload">{t('deploy.variant.upload')}</option>{/if}
									{#if branchPullable(file) && source?.onDefaultBranch}<option value="fetch">{t('deploy.variant.fetch')}</option>{/if}
									{#if writeEnabled && file.status === 'serverOnly'}<option value="delete">{t('deploy.variant.delete')}</option>{/if}
								</Select>
							{:else}
								<span class="text-muted-foreground text-xs">{state === 'same' ? '—' : t('deploy.variant.skip')}</span>
							{/if}
						</div>
						<div role="cell" class="file-server min-w-0 sm:text-right">
							{#if file.serverSize != null}
								{#if file.status === 'serverOnly' && !file.held}
									<button type="button" class="hidden text-right text-sm font-medium [overflow-wrap:anywhere] underline underline-offset-2 sm:inline"
										aria-expanded={opened === key(file)} onclick={() => (opened = opened === key(file) ? '' : key(file))}>{file.serverPath}</button>
								{:else if !file.held}
									<p class="hidden text-sm font-medium [overflow-wrap:anywhere] sm:block">{file.serverPath}</p>
								{/if}
								<p class={['text-xs tabular-nums', state === 'conflict' ? 'text-destructive' : 'text-muted-foreground']}>
									<span class="sm:hidden">{t('deploy.variant.server', { target: target.name })} ·&nbsp;</span>{fmtSize(file.serverSize)}
									{#if file.serverModified} · {fmtDate(file.serverModified)}{/if}
								</p>
							{:else}
								<p class="text-muted-foreground text-xs"><span class="sm:hidden">{t('deploy.variant.server', { target: target.name })} ·&nbsp;</span>{t('deploy.variant.absent')}</p>
							{/if}
						</div>
					</div>
				{:else}
					<div role="row"><div role="cell" class="text-muted-foreground p-4 text-sm">
						{t(filter === 'different' && !query ? 'deploy.variant.none' : 'deploy.variant.noMatch')}
					</div></div>
				{/each}
			</div>
			{#if visible.length > limit}
				<Button size="sm" variant="outline" class="self-start" onclick={() => (limit += 60)}>{t('deploy.variant.more')}</Button>
			{/if}

			{#if opened && source}
				<DeployDiffPanel targetID={target.id} serverPath={opened} repository={source.repository} commit={source.commit}
					serverLabel={target.name} onsection={writeEnabled && !verificationStale && !transferring && !compareError
						&& files.some((file) => key(file) === opened && ['changed', 'older', 'conflict'].includes(stateOf(file))) ? chooseSection : undefined}
					selection={partial[opened]} onclose={() => (opened = '')} />
			{/if}

			{#if comparison.excludedCount}
				<details class="text-muted-foreground rounded-lg border px-3 py-2 text-sm">
					<summary class="cursor-pointer">{t(comparison.excludedCount === 1 ? 'deploy.variant.exclusionOne' : 'deploy.variant.exclusionCount', { n: comparison.excludedCount })}</summary>
					<ul class="mt-1 list-disc pl-5 text-xs [overflow-wrap:anywhere]">{#each comparison.excludedPaths ?? [] as path (path)}<li>{path}</li>{/each}</ul>
				</details>
			{/if}
			{#if comparison.dependencyInspectionIncomplete}<p class="text-muted-foreground text-sm">{t('deploy.variant.dependenciesIncomplete')}</p>{/if}
			{#if missingPath}<p class="text-red-800 text-sm [overflow-wrap:anywhere] dark:text-red-300" role="alert">{t('deploy.variant.missingDependency', { path: missingPath })}</p>{/if}
			<div class="flex flex-wrap items-center gap-3 rounded-xl border px-3 py-3 sm:px-4">
				<div class="text-muted-foreground flex min-w-0 flex-1 flex-wrap gap-x-3 gap-y-1 text-sm">
					<span>{t('deploy.variant.uploadCount', { n: uploads.length })}</span>
					{#if deletes.length}<span class="text-destructive">{t('deploy.variant.deleteCount', { n: deletes.length })}</span>{/if}
					{#if fetches.length}<span>{t('deploy.variant.fetchCount', { n: fetches.length })}</span>{/if}
					{#if conflicts}<span class="text-warning">{t('deploy.variant.openCount', { n: conflicts })}</span>{/if}
				</div>
				{#if canManage || fetches.length}
					<Button bind:ref={mainButton} variant={prodWrite ? 'destructive' : 'default'} disabled={!count || transferring || loading || !!compareError || !!missingPath || verificationStale}
						class="max-sm:w-full h-auto min-h-10 whitespace-normal" data-testid="deploy-transfer" onclick={() => void transfer()}>
						<ArrowRight aria-hidden="true" />{transferring ? t('deploy.variant.busy') : transferLabel}
					</Button>
				{/if}
				{#if writeEnabled && healthURLs.length === 0}
					<p class="text-muted-foreground w-full text-sm">{t('deploy.variant.missingHealth')}</p>
				{:else if !canManage}
					<p class="text-muted-foreground w-full text-sm">{t('deploy.variant.noWriteRole')}</p>
				{:else if !isWritable(target)}
					<p class="text-muted-foreground w-full text-sm">{t('deploy.prod.plain')}</p>
				{/if}
			</div>
		{/if}

		{#if info?.repositories?.length}
			<details bind:this={sourceSettings} class="min-w-0">
				<summary class="text-muted-foreground hover:text-foreground w-fit cursor-pointer px-1 py-1 text-sm">{t('deploy.variant.sourceSettings')}</summary>
				<div class="mt-2 grid gap-2 rounded-xl border p-3 sm:grid-cols-3">
					<label class="text-sm font-medium">{t('deploy.sync.repository')}
						<Select value={repository} disabled={loading || transferring}
							onchange={(e: Event & { currentTarget: HTMLSelectElement }) => { repository = e.currentTarget.value; void readComparison(true); }}>
							{#each info.repositories as option (option)}<option value={option}>{option}</option>{/each}
						</Select>
					</label>
					<label class="text-sm font-medium">{t('deploy.sync.branch')}
						<Select value={branch} disabled={loading || transferring} data-testid="deploy-source-branch"
							onchange={(e: Event & { currentTarget: HTMLSelectElement }) => (branch = e.currentTarget.value)}>
							{#each info.branches ?? [] as option (option)}<option value={option}>{option}</option>{/each}
						</Select>
					</label>
					<label class="text-sm font-medium">{t('deploy.sync.ref')}
						<Input bind:value={ref} disabled={loading || transferring} />
					</label>
				</div>
			</details>
		{/if}
	</div>
{/if}

<style>
	.files-grid {
		grid-template-columns: minmax(0, 1fr) auto;
		grid-template-areas: 'local action' 'server action';
	}
	.file-local { grid-area: local; }
	.file-action { grid-area: action; }
	.file-server { grid-area: server; }
	@media (min-width: 640px) {
		.files-grid {
			grid-template-columns: minmax(0, 1fr) minmax(8.5rem, auto) minmax(0, 1fr);
			grid-template-areas: 'local action server';
		}
	}
</style>

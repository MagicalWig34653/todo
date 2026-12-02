<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { api } from '#lib/api.js';
	import { t } from '#lib/i18n/index.js';
	import {
		OPEN_FOLDER_LIMIT,
		COMPARE_MODES,
		SYNC_KINDS,
		SYNC_STATUSES,
		buildTree,
		chosenAction,
		compareBy,
		compareChoice,
		countKey,
		deployErrorText,
		endpointLabel,
		folderChoice,
		nextSyncAction,
		sourceText,
		statusKey,
		summaryOf,
		syncActions,
		syncSelection,
		syncVisible,
		type CompareMode,
		type DeployCompareResult,
		type DeployGitHubInfo,
		type DeployPullRequestResult,
		type DeployTarget,
		type SyncAction,
		type SyncKind,
		type SyncStatus,
		type TreeDir,
		type TreeFile
	} from '#lib/deploy.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Label } from '#lib/components/ui/label/index.js';
	import { Select } from '#lib/components/ui/select/index.js';
	import { Checkbox } from '#lib/components/ui/checkbox/index.js';
	import { branchPullable, branchSelection, fetchToBranch, type BranchOutcome } from '#lib/deployBranch.js';
	import { buildPath } from '#lib/routing.js';
	import { openTaskRoute } from '#lib/navigate.js';
	import DeployDiffPanel from './DeployDiffPanel.svelte';
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import ArrowRight from '@lucide/svelte/icons/arrow-right';
	import Eye from '@lucide/svelte/icons/eye';
	import Minus from '@lucide/svelte/icons/minus';
	import X from '@lucide/svelte/icons/x';
	import Folder from '@lucide/svelte/icons/folder';
	import FolderOpen from '@lucide/svelte/icons/folder-open';

	/**
	 * Sync view of one deploy target (cards 354ADE12, A291CAB7, EABB035C; concept 8.2), like "Diff Between" in PhpStorm: repo state
	 * from GitHub left, server right, an action per file or folder (upload, fetch, delete, skip) and a diff. Uploading and deleting
	 * only make a plan that a person approves; fetching opens a pull request. With `upload` ("Auf Test hochladen") the view compares
	 * and plans the proposal right away. In the project's Deploy tab (card E3A96243) the view is `embedded` (no back button, title or
	 * intro: the tab has its own header) and `autoCompare` compares as soon as GitHub answered.
	 */
	let {
		target,
		canManage = false,
		upload = false,
		embedded = false,
		autoCompare = false,
		branch: branchMode = false,
		onback,
		onplanned
	}: {
		target: DeployTarget;
		canManage?: boolean;
		upload?: boolean;
		embedded?: boolean;
		autoCompare?: boolean;
		/** The tab's "In Branch holen" (card D784060E): pick files, open a branch and pull request, optionally a review card. */
		branch?: boolean;
		onback: () => void;
		onplanned: () => void;
	} = $props();

	let phase = $state<'loading' | 'ready' | 'comparing'>('loading');
	let info = $state<DeployGitHubInfo | null>(null);
	let repository = $state('');
	let branch = $state('');
	let typed = $state('');
	let error = $state('');
	let result = $state<DeployCompareResult | null>(null);
	let mode = $state<CompareMode>('content');
	let kinds = $state<SyncKind[]>(['new', 'changed', 'serverOnly']);
	let filter = $state('');
	let chosen = $state<Record<string, SyncAction>>({});
	let opened = $state('');
	let syncing = $state(false);
	let syncError = $state('');
	let notice = $state('');
	let pr = $state<DeployPullRequestResult | null>(null);
	// "In Branch holen": picked server paths, the card switch (on unless the person says no), the running call and its outcome.
	let picked = $state<Record<string, boolean>>({});
	let reviewCard = $state(true);
	let fetching = $state(false);
	let outcome = $state<BranchOutcome | null>(null);
	let fetchedCount = $state(0);
	let fetchError = $state('');
	/** "Auf Test hochladen" plans once, right after the first compare. */
	let autoPlan = untrack(() => upload);
	/** Only the answer to the latest question for branches counts (the repository may be switched meanwhile). */
	let asked = 0;

	/** The compare as shown and synchronised: by content (the server's answer) or by size. */
	const view = $derived(result ? compareBy(result, mode) : null);
	const tree = $derived<TreeDir | null>(view?.files ? buildTree(view.files, syncVisible(new Set(kinds), filter)) : null);
	const selection = $derived(syncSelection(view?.files ?? [], chosen));
	const selected = $derived(selection.only.length + selection.deletes.length + selection.fetch.length);
	const counts = $derived(view ? summaryOf(view) : null);
	const pickedPaths = $derived(branchSelection(view?.files ?? [], picked));
	const repositories = $derived(info?.repositories ?? []);
	const ready = $derived(info?.ok === true && info.repository === repository);

	async function load(wanted?: string) {
		const mine = ++asked;
		phase = 'loading';
		error = '';
		result = null;
		try {
			const r = await api.deployGitHub(target.id, wanted);
			if (mine !== asked) return;
			// A refused repository keeps the list, so another one can be chosen.
			info = { ...r, repositories: r.repositories ?? info?.repositories };
			repository = r.repository ?? wanted ?? r.repositories?.[0] ?? '';
			branch = r.defaultBranch ?? '';
			if (!r.ok) error = deployErrorText(r.code ?? 'deploy_failed');
		} catch (err) {
			if (mine !== asked) return;
			info = null;
			error = deployErrorText(err);
		}
		phase = 'ready';
		if ((autoPlan || autoCompare) && ready) void run();
	}

	onMount(() => void load());

	async function run(e?: Event) {
		e?.preventDefault();
		if (phase !== 'ready' || !ready) return;
		error = '';
		result = null;
		chosen = {};
		opened = '';
		syncError = '';
		notice = '';
		pr = null;
		picked = {};
		outcome = null;
		fetchError = '';
		phase = 'comparing';
		try {
			const r = await api.compareDeployTarget(target.id, compareChoice(repository, branch, typed));
			if (r.ok) result = r;
			else error = deployErrorText(r.code ?? 'deploy_failed');
		} catch (err) {
			error = deployErrorText(err);
		}
		phase = 'ready';
		if (autoPlan && result && canManage) {
			autoPlan = false;
			if (selection.only.length > 0) await sync();
			else notice = t('deploy.sync.nothingToUpload');
		}
	}

	/** Fetched files first (a pull request, nothing on the server changes), then one plan for uploads and deletions. */
	async function sync() {
		if (syncing || !result?.source || selected === 0) return;
		syncing = true;
		syncError = '';
		notice = '';
		const { only, deletes, fetch } = selection;
		const source = result.source;
		try {
			if (fetch.length > 0) {
				const r = await api.deployPullRequest(target.id, { repository, paths: fetch });
				if (!r.ok) {
					syncError = deployErrorText(r.code ?? 'deploy_failed');
					return;
				}
				pr = r;
				// Done: these files are not fetched a second time by the next click.
				const done = new Set((view?.files ?? []).filter((f) => chosenAction(f, chosen) === 'fetch').map((f) => f.serverPath || f.path));
				chosen = { ...chosen, ...Object.fromEntries([...done].map((path) => [path, 'skip' as const])) };
			}
			if (only.length === 0 && deletes.length === 0) return;
			// The compared commit, so the plan is exactly what the person saw.
			const planned = await api.createDeployPlan(target.id, { repository, ref: source.commit, only, deletes });
			if (!planned.ok || !planned.plan) {
				syncError = deployErrorText(planned.code ?? 'deploy_failed');
				return;
			}
			if (planned.plan.files.length === 0) {
				notice = t('deploy.sync.nothingToUpload');
				return;
			}
			await api.requestDeployPlan(planned.plan.id);
			// With a pull request to show the person stays; the plan waits under "Uploads".
			if (!pr) onplanned();
		} catch (err) {
			syncError = deployErrorText(err);
		} finally {
			syncing = false;
		}
	}

	/** "In Branch holen": a pull request for the picked files, then (switch on) the review card. Nothing on the server changes. */
	async function toBranch() {
		if (fetching || pickedPaths.length === 0) return;
		fetching = true;
		fetchError = '';
		outcome = null;
		const paths = pickedPaths;
		try {
			const r = await fetchToBranch(api, { target, repository, paths, reviewCard });
			if (!r.ok) {
				fetchError = deployErrorText(r.code ?? 'deploy_failed');
				return;
			}
			outcome = r;
			fetchedCount = paths.length;
			// Done: these files are not fetched a second time by the next click.
			picked = {};
		} catch (err) {
			fetchError = deployErrorText(err);
		} finally {
			fetching = false;
		}
	}
	const pickable = (f: { status: SyncStatus; held?: string }) => branchPullable({ path: '', serverPath: '', ...f });
	/** Selects (or clears) every file of the list that can be fetched and is not hidden by the filters. */
	function pickAll() {
		const shown = syncVisible(new Set(kinds), filter);
		const all = (view?.files ?? []).filter((f) => branchPullable(f) && shown(f));
		const everyPicked = all.every((f) => picked[f.serverPath || f.path]);
		picked = { ...picked, ...Object.fromEntries(all.map((f) => [f.serverPath || f.path, !everyPicked])) };
	}

	const toggleKind = (kind: SyncKind) => (kinds = kinds.includes(kind) ? kinds.filter((k) => k !== kind) : [...kinds, kind]);
	const asFile = (f: TreeFile) => ({ path: f.repoPath, serverPath: f.path, status: f.status, held: f.held });
	const actionOf = (f: TreeFile) => chosenAction(asFile(f), chosen);
	const cycle = (f: TreeFile) => (chosen = { ...chosen, [f.path]: nextSyncAction(f.status, actionOf(f)) });

	const chip: Record<SyncStatus, string> = {
		same: 'bg-muted text-muted-foreground',
		new: 'bg-success-soft text-success',
		changed: 'bg-warning-soft text-warning',
		serverOnly: 'bg-destructive/10 text-destructive',
		unverified: 'bg-muted text-muted-foreground'
	};
	const size = (n?: number) => (n === undefined ? '' : t('deploy.sync.bytes', { n }));
	const when = (iso?: string) => (iso ? new Date(iso).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');
	const day = (iso?: string) => (iso ? new Date(iso).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '');
	/** Click and space change the action; Enter synchronises what is chosen, like in PhpStorm. */
	const onEnter = (e: KeyboardEvent) => {
		if (e.key !== 'Enter') return;
		e.preventDefault();
		if (!e.repeat) void sync();
	};
	const actionIcon = { upload: ArrowRight, fetch: ArrowLeft, delete: X, skip: Minus };
	const actionTone: Record<SyncAction, string> = {
		upload: 'border-success/50 bg-success-soft text-success',
		fetch: 'border-primary/50 bg-primary/10 text-primary',
		delete: 'border-destructive/60 bg-destructive/10 text-destructive',
		skip: 'text-muted-foreground'
	};
	const FOLDER_ACTIONS: SyncAction[] = ['upload', 'fetch', 'delete', 'skip'];
	const columns = 'sm:grid sm:grid-cols-[minmax(0,1fr)_2.75rem_minmax(0,1fr)] sm:items-center sm:gap-2';
</script>

{#snippet dirNode(dir: TreeDir, depth: number)}
	<ul class={depth === 0 ? 'flex flex-col' : 'flex flex-col border-l pl-2 sm:pl-3'} aria-label={depth === 0 ? t('deploy.sync.tree') : undefined}>
		{#each dir.children as node (`${node.kind}:${node.path}`)}
			{#if node.kind === 'dir'}
				<li data-testid="deploy-sync-dir" data-path={node.path}>
					<details open={node.total <= OPEN_FOLDER_LIMIT} class="group">
						<summary class="hover:bg-muted flex min-h-9 cursor-pointer list-none flex-wrap items-center gap-1.5 rounded-md px-1.5 text-sm font-medium">
							<Folder class="text-muted-foreground size-4 shrink-0 group-open:hidden" aria-hidden="true" />
							<FolderOpen class="text-muted-foreground hidden size-4 shrink-0 group-open:block" aria-hidden="true" />
							<span class="min-w-0 [overflow-wrap:anywhere]">{node.name}</span>
							<span class="flex shrink-0 gap-1">
								{#each SYNC_STATUSES as s (s)}
									{#if s !== 'same' && node.counts[s]}<span class={['rounded-full px-1.5 text-[11px] font-semibold', chip[s]]} title={t(statusKey(s))} data-tabular>{node.counts[s]}</span>{/if}
								{/each}
							</span>
							{#if canManage}
								<span class="ml-auto flex shrink-0 gap-1">
									{#each FOLDER_ACTIONS as a (a)}
										{@const set = folderChoice(node, a)}
										{#if Object.keys(set).length > 0 && (a !== 'skip' || node.total > (node.counts.same ?? 0))}
											{@const Icon = actionIcon[a]}
											<button type="button" class={['focus-visible:ring-ring flex size-7 items-center justify-center rounded-md border focus-visible:ring-2 focus-visible:outline-none', actionTone[a]]} data-testid="deploy-sync-folder-action" data-action={a} aria-label={t('deploy.sync.folderFor', { name: node.path, action: t(`deploy.sync.action.${a}`) })} title={t('deploy.sync.folderFor', { name: node.path, action: t(`deploy.sync.action.${a}`) })} onclick={(e) => { e.preventDefault(); e.stopPropagation(); chosen = { ...chosen, ...set }; }}><Icon class="size-3.5" aria-hidden="true" /></button>
										{/if}
									{/each}
								</span>
							{/if}
						</summary>
						{@render dirNode(node, depth + 1)}
					</details>
				</li>
			{:else}
				{@render fileRow(node)}
			{/if}
		{/each}
	</ul>
{/snippet}

<!-- Left: name, size. Right (from `sm`): date, size, name — mirrored around the action, like PhpStorm. -->
{#snippet side(file: TreeFile, label: string, present: boolean, bytes: number | undefined, date: string, mirrored: boolean)}
	<div class={['flex min-w-0 flex-wrap items-baseline gap-x-2', !present && 'max-sm:hidden']}>
		{#if present}
			<span class="text-muted-foreground text-[11px] font-semibold uppercase sm:sr-only">{label}</span>
			<span class={['min-w-0 [overflow-wrap:anywhere]', file.status === 'same' ? 'text-muted-foreground' : 'font-medium', mirrored && 'sm:ml-auto sm:text-right']}>{file.name}</span>
			<span class={['text-muted-foreground ml-auto text-xs whitespace-nowrap', mirrored && 'sm:order-first sm:ml-0']} data-tabular>{[mirrored ? date : '', size(bytes)].filter(Boolean).join(' · ')}</span>
		{/if}
	</div>
{/snippet}

{#snippet fileRow(node: TreeFile)}
	{@const action = actionOf(node)}
	{@const Icon = actionIcon[action]}
	<li class={['flex min-w-0 flex-col gap-1 rounded-md px-1.5 py-1.5 text-sm max-sm:border-b max-sm:pb-3 max-sm:last:border-b-0', columns, opened === node.path && 'bg-muted']} data-testid="deploy-sync-file" data-status={node.status} data-path={node.path} data-action={action}>
		<button type="button" class="focus-visible:ring-ring min-w-0 cursor-pointer rounded-sm text-left focus-visible:ring-2 focus-visible:outline-none" data-testid="deploy-sync-open" title={t('deploy.sync.diffOpen', { name: node.path })} onclick={() => (opened = node.path)}>
			{@render side(node, t('deploy.sync.repo'), node.status !== 'serverOnly', node.repoSize, '', false)}
			<span class="sr-only">{t(statusKey(node.status))}</span>
		</button>
		<!-- Phone: the action follows its file, so it is clear which row it belongs to. -->
		<div class="flex items-center gap-2 max-sm:order-last sm:justify-center">
			{#if node.held}
				<span class="bg-muted text-muted-foreground rounded-full px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap" data-testid="deploy-sync-held" title={t('deploy.sync.heldHint')}>{t('deploy.sync.held')}</span>
			{:else if branchMode && pickable(node)}
				<label class="flex h-8 min-w-9 cursor-pointer items-center justify-center gap-2 rounded-md border px-2 {picked[node.path] ? actionTone.fetch : 'text-muted-foreground'}">
					<Checkbox data-testid="deploy-branch-pick" checked={!!picked[node.path]} onchange={(e) => (picked = { ...picked, [node.path]: e.currentTarget.checked })} aria-label={t('deploy.branch.pick', { name: node.path })} />
					<span class="text-xs font-medium sm:hidden">{t('deploy.branch.pickShort')}</span>
				</label>
			{:else if canManage && syncActions(node.status).length > 1}
				<button type="button" class={['focus-visible:ring-ring flex h-8 min-w-9 items-center justify-center gap-1.5 rounded-md border px-2 focus-visible:ring-2 focus-visible:outline-none', actionTone[action]]} data-testid="deploy-sync-action" aria-label={t('deploy.sync.actionFor', { name: node.path, action: t(`deploy.sync.action.${action}`) })} title={t(`deploy.sync.action.${action}`)} onclick={() => cycle(node)} onkeydown={onEnter}>
					<Icon class="size-4 shrink-0" aria-hidden="true" /><span class="text-xs font-medium sm:hidden">{t(`deploy.sync.action.${action}`)}</span>
				</button>
			{:else}
				<span class={['rounded-full px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap', chip[node.status]]} title={t(statusKey(node.status))}>{node.status === 'same' ? '=' : t(statusKey(node.status))}</span>
			{/if}
		</div>
		<button type="button" tabindex="-1" class="min-w-0 cursor-pointer text-left" onclick={() => (opened = node.path)}>
			{@render side(node, t('deploy.sync.server'), node.status !== 'new', node.serverSize, when(node.serverModified), true)}
		</button>
	</li>
{/snippet}

<section class="flex min-w-0 flex-col gap-4" data-testid="deploy-sync-view" aria-labelledby={embedded ? undefined : 'deploy-sync-h'} aria-label={embedded ? t('deploy.sync.title', { name: target.name }) : undefined}>
	{#if !embedded}
		<div class="flex min-w-0 flex-wrap items-center gap-2">
			<Button size="sm" variant="ghost" onclick={onback}><ArrowLeft aria-hidden="true" />{t('deploy.sync.back')}</Button>
		</div>
		<h3 class="font-semibold [overflow-wrap:anywhere]" id="deploy-sync-h">{t('deploy.sync.title', { name: target.name })}</h3>
	{/if}
	{#if embedded}
		<!-- The tab explains itself. -->
	{:else if canManage}
		<p class="text-sm" data-testid="deploy-sync-intro">{t('deploy.sync.intro')}</p>
	{:else}
		<p class="bg-muted/60 flex items-start gap-2 rounded-xl border p-3 text-sm" data-testid="deploy-sync-readonly">
			<Eye class="text-muted-foreground mt-0.5 size-4 shrink-0" aria-hidden="true" />{t('deploy.sync.readonly')}
		</p>
	{/if}

	{#if !embedded}<p class="text-muted-foreground text-xs">{t('deploy.sync.hint')}</p>{/if}
	{#if repositories.length > 0 || info?.ok}
		<!-- In the tab the choice is one row (the list is what matters), the hints are for screen readers only. -->
		<form class={['flex min-w-0 flex-col gap-3', embedded && 'sm:grid sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.2fr)_auto] sm:items-end']} onsubmit={run}>
			<div class={['grid min-w-0 gap-3 sm:grid-cols-2', embedded && 'sm:contents']}>
				<div class="flex min-w-0 flex-col gap-1.5">
					<Label for="deploy-sync-repository">{t('deploy.sync.repository')}</Label>
					<Select id="deploy-sync-repository" data-testid="deploy-sync-repository" value={repository} disabled={phase !== 'ready' || repositories.length < 2} onchange={(e: Event & { currentTarget: HTMLSelectElement }) => void load(e.currentTarget.value)}>
						{#each repositories as name (name)}<option value={name}>{name}</option>{/each}
					</Select>
				</div>
				<div class="flex min-w-0 flex-col gap-1.5">
					<Label for="deploy-sync-branch">{t('deploy.sync.branch')}</Label>
					<Select id="deploy-sync-branch" data-testid="deploy-sync-branch" bind:value={branch} disabled={phase !== 'ready' || !ready || typed.trim() !== ''}>
						{#each info?.branches ?? [] as name (name)}<option value={name}>{name === info?.defaultBranch ? t('deploy.sync.defaultBranch', { name }) : name}</option>{/each}
					</Select>
				</div>
			</div>
			<div class="flex min-w-0 flex-col gap-1.5">
				<Label for="deploy-sync-ref">{t('deploy.sync.ref')}</Label>
				<Input id="deploy-sync-ref" data-testid="deploy-sync-ref" bind:value={typed} maxlength={255} autocomplete="off" autocapitalize="off" spellcheck={false} disabled={phase === 'comparing'} aria-describedby="deploy-sync-ref-hint" class="font-mono" />
				<p class={['text-muted-foreground text-xs', embedded && 'sr-only']} id="deploy-sync-ref-hint">{t('deploy.sync.refHint')}</p>
			</div>
			<Button type="submit" class="max-sm:w-full sm:w-fit" disabled={phase !== 'ready' || !ready} data-testid="deploy-sync-start">{t(result ? 'deploy.sync.again' : 'deploy.sync.start')}</Button>
		</form>
	{/if}

	<p role="status" aria-live="polite" class="text-sm empty:hidden">
		{phase === 'loading' ? t('deploy.sync.loading') : phase === 'comparing' ? t('deploy.sync.comparing') : ''}
	</p>
	{#if error}<p class="text-destructive text-sm font-medium [overflow-wrap:anywhere]" role="alert" data-testid="deploy-sync-error">{error}</p>{/if}
	{#if phase === 'ready' && !ready}
		<Button variant="outline" class="max-sm:w-full sm:w-fit" onclick={() => void load(repository || undefined)}>{t('deploy.sync.retry')}</Button>
	{/if}

	{#if result && counts && tree}
		<div class="flex min-w-0 flex-col gap-2" data-testid="deploy-sync-summary">
			<h4 class="text-muted-foreground text-xs font-semibold tracking-wide uppercase">{t('deploy.sync.summary')}</h4>
			{#if result.source}<p class="text-sm [overflow-wrap:anywhere]" data-testid="deploy-sync-source" title={result.source.commit}>{sourceText(result.source)}</p>{/if}
			<ul class="flex flex-wrap gap-1.5">
				{#each SYNC_STATUSES as s (s)}
					{#if counts[s] > 0 || s !== 'unverified'}
						<li class={['rounded-full px-2.5 py-1 text-xs font-semibold', chip[s]]} title={t(`deploy.sync.legend.${s}`)} data-testid="deploy-sync-count-{s}" data-tabular>{t(countKey(s), { n: counts[s] })}</li>
					{/if}
				{/each}
			</ul>
			<div class="flex min-w-0 flex-wrap items-center gap-1.5">
				<Label for="deploy-sync-compare-by">{t('deploy.sync.compareBy')}</Label>
				<Select id="deploy-sync-compare-by" class="h-8 w-auto" data-testid="deploy-sync-compare-by" bind:value={mode}>
					{#each COMPARE_MODES as m (m)}<option value={m}>{t(`deploy.sync.compareBy.${m}`)}</option>{/each}
				</Select>
			</div>
			<div class="flex min-w-0 flex-wrap items-center gap-1.5" role="group" aria-label={t('deploy.sync.kinds')}>
				{#each SYNC_KINDS as kind (kind)}
					<Button size="sm" variant={kinds.includes(kind) ? 'default' : 'outline'} aria-pressed={kinds.includes(kind)} data-testid="deploy-sync-kind-{kind}" onclick={() => toggleKind(kind)}>{t(`deploy.sync.kind.${kind}`)}</Button>
				{/each}
				<Input class="h-8 min-w-40 flex-1 max-sm:basis-full" type="search" data-testid="deploy-sync-filter" aria-label={t('deploy.sync.filter')} placeholder={t('deploy.sync.filter')} bind:value={filter} />
			</div>
		</div>
		<div class="min-w-0 rounded-xl border">
			<div class={['bg-muted/60 text-muted-foreground hidden rounded-t-xl border-b px-3.5 py-1.5 text-xs font-semibold', columns]}>
				<span class="min-w-0 [overflow-wrap:anywhere]" data-testid="deploy-sync-head-left">{t('deploy.sync.left')}: {result.source?.repository} ({result.source?.ref.slice(0, 40)}){result.source?.committedAt ? ` · ${t('deploy.sync.leftDate', { date: day(result.source.committedAt) })}` : ''}</span>
				<span></span>
				<span class="min-w-0 text-right [overflow-wrap:anywhere]">{t('deploy.sync.right')}: {endpointLabel(target)}</span>
			</div>
			<div class="p-2">
				{#if tree.children.length === 0}
					<p class="text-muted-foreground p-2 text-sm">{t('deploy.sync.noDiff')}</p>
				{:else}
					{@render dirNode(tree, 0)}
				{/if}
			</div>
		</div>

		{#if canManage}
			<div class="bg-background sticky bottom-0 flex min-w-0 flex-col gap-2 rounded-xl border p-3" data-testid="deploy-sync-bar">
				<div class="flex min-w-0 flex-wrap items-center gap-2">
					<p class="text-sm" data-testid="deploy-sync-selection" data-tabular>{t('deploy.sync.selection', { upload: selection.only.length, delete: selection.deletes.length, fetch: selection.fetch.length })}</p>
					<Button class="ml-auto max-sm:w-full" data-testid="deploy-sync-run" disabled={syncing || selected === 0} onclick={() => void sync()}>{syncing ? t('deploy.sync.running') : t('deploy.sync.run')}</Button>
				</div>
				{#if selection.deletes.length > 0}
					<p class="text-destructive text-xs font-medium [overflow-wrap:anywhere]" data-testid="deploy-sync-delete-warn">{t('deploy.sync.deleteWarn', { names: selection.deletes.slice(0, 5).join(', ') + (selection.deletes.length > 5 ? ' …' : '') })}</p>
				{/if}
				{#if pr?.pullRequest}
					<p class="text-sm" role="status" data-testid="deploy-sync-pr">
						{t('deploy.sync.prOpened', { n: pr.pullRequest.number })}
						<a class="text-primary underline" href={pr.pullRequest.url} target="_blank" rel="noopener noreferrer">{t('deploy.sync.prLink')}</a>
						{#if pr.remainingTotal}{t('deploy.sync.prRest', { n: pr.remainingTotal })}{/if}
					</p>
				{/if}
				<p role="status" class="text-sm font-medium empty:hidden" data-testid="deploy-sync-notice">{notice}</p>
				<p role="alert" class="text-destructive text-sm font-medium [overflow-wrap:anywhere] empty:hidden" data-testid="deploy-sync-run-error">{syncError}</p>
			</div>
		{/if}

		{#if branchMode}
			<div class="bg-background sticky bottom-0 flex min-w-0 flex-col gap-2 rounded-xl border p-3" data-testid="deploy-branch-bar">
				<div class="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
					<p class="text-sm" data-testid="deploy-branch-selection" data-tabular>{pickedPaths.length === 0 ? t('deploy.branch.none') : t(pickedPaths.length === 1 ? 'deploy.branch.one' : 'deploy.branch.many', { n: pickedPaths.length })}</p>
					<Button size="sm" variant="ghost" data-testid="deploy-branch-all" onclick={pickAll}>{t('deploy.branch.all')}</Button>
					<Button class="ml-auto max-sm:w-full" data-testid="deploy-branch-run" disabled={fetching || pickedPaths.length === 0} onclick={() => void toBranch()}>{fetching ? t('deploy.branch.running') : t('deploy.branch.run')}</Button>
				</div>
				<label class="flex min-w-0 cursor-pointer items-start gap-2 text-sm">
					<Checkbox class="mt-0.5" data-testid="deploy-branch-card" bind:checked={reviewCard} aria-describedby="deploy-branch-card-hint" />
					<span class="min-w-0"><span class="font-medium">{t('deploy.branch.card')}</span> <span class="text-muted-foreground block text-xs" id="deploy-branch-card-hint">{t('deploy.branch.cardHint')}</span></span>
				</label>
				{#if outcome?.pr?.pullRequest}
					<div class="text-sm" role="status" data-testid="deploy-branch-result">
						<p class="[overflow-wrap:anywhere]">
							{t('deploy.branch.opened', { n: outcome.pr.pullRequest.number, count: fetchedCount })}
							{#if outcome.pr.branch}<span class="font-mono text-xs" data-testid="deploy-branch-name">{outcome.pr.branch}</span>{/if}
						</p>
						<p class="flex flex-wrap gap-x-4 gap-y-1">
							<a class="text-primary underline" href={outcome.pr.pullRequest.url} target="_blank" rel="noopener noreferrer">{t('deploy.sync.prLink')}</a>
							{#if outcome.card}
								{@const cardID = outcome.card.id}
								<a class="text-primary underline" data-testid="deploy-branch-card-link" href={buildPath({ view: 'project', projectID: target.projectID, taskID: cardID })} onclick={(e) => { e.preventDefault(); openTaskRoute(target.projectID, cardID); }}>{t('deploy.branch.cardLink')}</a>
							{/if}
						</p>
						{#if outcome.pr.remainingTotal}<p class="text-muted-foreground text-xs">{t('deploy.sync.prRest', { n: outcome.pr.remainingTotal })}</p>{/if}
						{#if outcome.cardFailed}<p class="text-destructive text-xs font-medium" role="alert" data-testid="deploy-branch-card-failed">{t('deploy.branch.cardFailed')}</p>{/if}
					</div>
				{/if}
				<p role="alert" class="text-destructive text-sm font-medium [overflow-wrap:anywhere] empty:hidden" data-testid="deploy-branch-error">{fetchError}</p>
			</div>
		{/if}

		{#if opened}
			<DeployDiffPanel targetID={target.id} serverPath={opened} {repository} commit={result.source?.commit} onclose={() => (opened = '')} />
		{/if}
	{/if}
</section>

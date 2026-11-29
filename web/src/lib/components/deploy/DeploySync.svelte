<script lang="ts">
	import { onMount } from 'svelte';
	import { api } from '#lib/api.js';
	import { t } from '#lib/i18n/index.js';
	import {
		OPEN_FOLDER_LIMIT,
		SYNC_STATUSES,
		buildTree,
		compareChoice,
		countKey,
		deployErrorText,
		sourceText,
		statusKey,
		summaryOf,
		type DeployCompareResult,
		type DeployGitHubInfo,
		type DeployTarget,
		type SyncStatus,
		type TreeDir
	} from '#lib/deploy.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Checkbox } from '#lib/components/ui/checkbox/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Label } from '#lib/components/ui/label/index.js';
	import { Select } from '#lib/components/ui/select/index.js';
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import Eye from '@lucide/svelte/icons/eye';
	import FileIcon from '@lucide/svelte/icons/file';
	import Folder from '@lucide/svelte/icons/folder';
	import FolderOpen from '@lucide/svelte/icons/folder-open';

	/**
	 * Read-only sync view of one deploy target (card 354ADE12, concept 8.2; card A291CAB7): the person chooses repository, branch or
	 * commit, the server reads that state from GitHub, lists the target and compares. Shown as a file tree with a status per file,
	 * like "Sync with Deployed" in PhpStorm, but without any action on the server.
	 */
	let { target, onback }: { target: DeployTarget; onback: () => void } = $props();

	let phase = $state<'loading' | 'ready' | 'comparing'>('loading');
	let info = $state<DeployGitHubInfo | null>(null);
	let repository = $state('');
	let branch = $state('');
	let typed = $state('');
	let error = $state('');
	let result = $state<DeployCompareResult | null>(null);
	let onlyDiff = $state(false);
	/** Only the answer to the latest question for branches counts (the repository may be switched meanwhile). */
	let asked = 0;

	const tree = $derived<TreeDir | null>(result?.files ? buildTree(result.files, onlyDiff) : null);
	const counts = $derived(result ? summaryOf(result) : null);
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
	}

	onMount(() => void load());

	async function run(e?: Event) {
		e?.preventDefault();
		if (phase !== 'ready' || !ready) return;
		error = '';
		result = null;
		phase = 'comparing';
		try {
			const r = await api.compareDeployTarget(target.id, compareChoice(repository, branch, typed));
			if (r.ok) result = r;
			else error = deployErrorText(r.code ?? 'deploy_failed');
		} catch (err) {
			error = deployErrorText(err);
		}
		phase = 'ready';
	}

	const tone: Record<SyncStatus, string> = {
		same: 'text-muted-foreground',
		new: 'text-success',
		changed: 'text-warning',
		serverOnly: 'text-destructive',
		unverified: 'text-muted-foreground italic'
	};
	const chip: Record<SyncStatus, string> = {
		same: 'bg-muted text-muted-foreground',
		new: 'bg-success-soft text-success',
		changed: 'bg-warning-soft text-warning',
		serverOnly: 'bg-destructive/10 text-destructive',
		unverified: 'bg-muted text-muted-foreground'
	};
	const sizes = (repo?: number, server?: number) =>
		[repo !== undefined ? `${t('deploy.sync.repo')} ${t('deploy.sync.bytes', { n: repo })}` : '', server !== undefined ? `${t('deploy.sync.server')} ${t('deploy.sync.bytes', { n: server })}` : '']
			.filter(Boolean)
			.join(' · ');
</script>

{#snippet dirNode(dir: TreeDir, depth: number)}
	<ul class={depth === 0 ? 'flex flex-col' : 'flex flex-col border-l pl-3'} aria-label={depth === 0 ? t('deploy.sync.tree') : undefined}>
		{#each dir.children as node (`${node.kind}:${node.path}`)}
			{#if node.kind === 'dir'}
				<li data-testid="deploy-sync-dir" data-path={node.path}>
					<details open={node.total <= OPEN_FOLDER_LIMIT} class="group">
						<summary class="hover:bg-muted flex min-h-8 cursor-pointer list-none items-center gap-1.5 rounded-md px-1.5 text-sm font-medium">
							<Folder class="text-muted-foreground size-4 shrink-0 group-open:hidden" aria-hidden="true" />
							<FolderOpen class="text-muted-foreground hidden size-4 shrink-0 group-open:block" aria-hidden="true" />
							<span class="min-w-0 [overflow-wrap:anywhere]">{node.name}</span>
							<span class="ml-auto flex shrink-0 gap-1">
								{#each SYNC_STATUSES as s (s)}
									{#if s !== 'same' && node.counts[s]}<span class={['rounded-full px-1.5 text-[11px] font-semibold', chip[s]]} title={t(statusKey(s))} data-tabular>{node.counts[s]}</span>{/if}
								{/each}
							</span>
						</summary>
						{@render dirNode(node, depth + 1)}
					</details>
				</li>
			{:else}
				<li class="flex min-h-8 min-w-0 flex-wrap items-center gap-x-1.5 rounded-md px-1.5 py-1 text-sm" data-testid="deploy-sync-file" data-status={node.status} data-path={node.path}>
					<FileIcon class={['size-4 shrink-0', tone[node.status]]} aria-hidden="true" />
					<span class={['min-w-0 [overflow-wrap:anywhere]', node.status === 'same' ? 'text-muted-foreground' : 'font-medium']}>{node.name}</span>
					<span class={['rounded-full px-2 py-0.5 text-[11px] font-semibold', chip[node.status]]}>{t(statusKey(node.status))}</span>
					{#if node.status !== 'same'}<span class="text-muted-foreground ml-auto text-xs" data-tabular>{sizes(node.repoSize, node.serverSize)}</span>{/if}
				</li>
			{/if}
		{/each}
	</ul>
{/snippet}

<section class="flex min-w-0 flex-col gap-4" data-testid="deploy-sync-view" aria-labelledby="deploy-sync-h">
	<div class="flex min-w-0 flex-wrap items-center gap-2">
		<Button size="sm" variant="ghost" onclick={onback}><ArrowLeft aria-hidden="true" />{t('deploy.sync.back')}</Button>
	</div>
	<h3 class="font-semibold [overflow-wrap:anywhere]" id="deploy-sync-h">{t('deploy.sync.title', { name: target.name })}</h3>
	<p class="bg-muted/60 flex items-start gap-2 rounded-xl border p-3 text-sm" data-testid="deploy-sync-readonly">
		<Eye class="text-muted-foreground mt-0.5 size-4 shrink-0" aria-hidden="true" />{t('deploy.sync.readonly')}
	</p>

	<p class="text-muted-foreground text-xs">{t('deploy.sync.hint')}</p>
	{#if repositories.length > 0 || info?.ok}
		<form class="flex min-w-0 flex-col gap-3" onsubmit={run}>
			<div class="grid min-w-0 gap-3 sm:grid-cols-2">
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
				<p class="text-muted-foreground text-xs" id="deploy-sync-ref-hint">{t('deploy.sync.refHint')}</p>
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
			<label class="flex min-h-9 w-fit cursor-pointer items-center gap-2 text-sm">
				<Checkbox bind:checked={onlyDiff} data-testid="deploy-sync-only-diff" />{t('deploy.sync.onlyDiff')}
			</label>
		</div>
		<div class="min-w-0 rounded-xl border p-2">
			{#if tree.children.length === 0}
				<p class="text-muted-foreground p-2 text-sm">{t('deploy.sync.noDiff')}</p>
			{:else}
				{@render dirNode(tree, 0)}
			{/if}
		</div>
	{/if}
</section>

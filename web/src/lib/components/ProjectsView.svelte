<script lang="ts">
	import LoadFailed from './app/LoadFailed.svelte';
	import { readProgressCounts, type ProgressCounts } from '#lib/pageReads.js';
	import { onMount, untrack } from 'svelte';
	import { api, type Project } from '#lib/api.js';
	import { sameRound, type ReadStamp } from '#lib/planning.js';
	import { readStamp, rememberView, seenView } from '#lib/viewCache.js';
	import { t } from '#lib/i18n/index.js';
	import { readRecent } from '#lib/recentProjects.js';
	import { workspace } from '#lib/workspace.svelte.js';
	import { ui } from '#lib/ui.svelte.js';
	import EmptyState from './app/EmptyState.svelte';
	import FolderTree from '@lucide/svelte/icons/folder-tree';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Card } from '#lib/components/ui/card/index.js';
	import { Ticks } from '#lib/components/ui/ticks/index.js';
	import { attempt, notice } from '#lib/notice.svelte.js';
	import PageHeader from './app/PageHeader.svelte';
	import ProjectSections from './ProjectSections.svelte';
	import PriorityList from './PriorityList.svelte';
	import { Segmented } from '#lib/components/ui/segmented/index.js';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import Plus from '@lucide/svelte/icons/plus';

	/**
	 * Area "Projekte": the priority list (docs/konzepte/projekt-prioliste.md). On the phone a switch leads to "Ordner", the
	 * recently opened projects and the tree (the way to the projects there, no drawer); on the desktop the tree is the
	 * sidebar's (B4) and "Zuletzt" stands under the list. Without projects one hint with one button (N2).
	 */
	let { onproject, onshare, onteams }: { onproject: (id: string) => void; onshare: (p: Project) => void; onteams: (teamID: string) => void } = $props();

	const recent = $derived(
		readRecent()
			.map((id) => workspace.projects.find((p) => p.id === id))
			.filter((p): p is Project => !!p)
	);
	const VIEW_KEY = 'todolino.projectsView';
	const storedView = () => {
		try {
			return localStorage.getItem(VIEW_KEY) === 'folders' ? 'folders' : 'priority';
		} catch {
			return 'priority';
		}
	};
	let view = $state<'priority' | 'folders'>(storedView());
	function remember(next: 'priority' | 'folders') {
		try {
			localStorage.setItem(VIEW_KEY, next);
		} catch {
			// Private window: the list comes first again.
		}
	}
	const listShown = $derived(ui.wide || view === 'priority');
	/** The tree is on the page only under "Ordner" on the phone; without projects and teams it would be an empty box. */
	const treeHidden = $derived(listShown || (workspace.projects.length === 0 && workspace.teams.length === 0));
	let sections: ReturnType<typeof ProjectSections> | undefined = $state();

	/** Done and all tasks per project. The workspace list leaves out old finished cards, so this page reads them itself. */
	let counts = $state<ProgressCounts | null>(seenView<ProgressCounts>('projects:progress') ?? null);
	let asked: ReadStamp = { at: 0, writes: 0 };
	async function loadCounts() {
		const mine = (asked = readStamp());
		const next = await readProgressCounts(api);
		if (mine !== asked) return; // a newer read is on its way
		counts = next;
		rememberView('projects:progress', next, mine.writes);
	}
	onMount(() => void attempt(loadCounts));
	// Own changes and live hints both reach the workspace list; the progress is read again only when that list changed.
	let seenTasks = workspace.tasksRead;
	$effect(() => {
		const tasks = workspace.tasksRead;
		if (tasks === seenTasks) return;
		seenTasks = tasks;
		untrack(() => sameRound(asked, workspace.tasksAsked) || void loadCounts().catch(() => undefined));
	});
	/** null until the tasks are there. */
	const progress = (projectID: string) => counts && (counts[projectID] ?? { done: 0, total: 0 });
	// Said once, where the list would stand: the message on top goes.
	$effect(() => {
		if (workspace.projectsFailed && !workspace.projectsLoaded && notice.text) notice.clear();
	});
</script>

<section class="mx-auto flex w-full max-w-3xl flex-col gap-4" data-testid="projects-view">
	<div class="flex flex-col gap-2">
		<PageHeader title={t('projects.title')} testid="view-heading" />
		{#if !ui.wide}
			<Segmented class="self-start" label={t('priority.view')} bind:value={view} onchange={remember}
				options={[{ value: 'priority', label: t('priority.tab'), testid: 'projects-priority' }, { value: 'folders', label: t('priority.folders'), testid: 'projects-folders' }]} />
		{/if}
		{#if listShown}
			<p class="text-muted-foreground text-sm">{t('priority.intro')}{ui.wide ? ` ${t('priority.introAgents')}` : ''}</p>
		{/if}
	</div>

	<!-- Phone and desktop alike (N2, round 2): without projects one hint with one labelled button; the big "+" in the
	     phone bar creates a task, so it is no first step for a project. -->
	{#if workspace.projectsFailed && !workspace.projectsLoaded}
		<LoadFailed text={t('common.loadFailed')} onretry={() => attempt(() => workspace.reloadProjects())} testid="projects-failed" />
	{:else if !workspace.projectsLoaded && workspace.projects.length === 0}
		<div class="skeleton-wait flex flex-col gap-3" role="status" aria-busy="true" aria-label={t('common.loading')} data-testid="projects-loading">
			<Card loading aria-hidden="true" /><Card loading aria-hidden="true" /><Card loading aria-hidden="true" />
		</div>
	{:else if workspace.projects.length === 0}
		<EmptyState title={t(listShown ? 'priority.empty' : 'projects.empty')} icon={FolderTree}>
			{#if treeHidden}
				<Button variant="outline" size="sm" onclick={() => sections?.openAdd()} data-testid="projects-add"><Plus aria-hidden="true" />{t('projects.addProject')}</Button>
			{/if}
		</EmptyState>
	{:else if listShown}
		<PriorityList {onproject} />
	{/if}

	{#if recent.length > 0 && (ui.wide || view === 'folders')}
		<section aria-label={t('projects.recent')} data-testid="projects-recent">
			<Card class="flex flex-col gap-1 p-2 sm:p-3">
				<h2 class="label-mono px-2.5 pt-1">{t('projects.recent')}</h2>
				<ul class="divide-border flex flex-col divide-y divide-dotted">
					{#each recent as p (p.id)}
						{@const state = progress(p.id)}
						{@const summary = !state ? '\u00a0' : state.total === 0 ? t('projects.noTasks') : t('projects.progress', { done: state.done, total: state.total })}
						<li class="py-0.5">
							<Button variant="ghost" class="focus-visible:outline-foreground h-auto min-h-14 w-full justify-start focus-visible:outline-2 focus-visible:outline-solid gap-3 px-2.5 py-2 text-left whitespace-normal" onclick={() => onproject(p.id)}>
								<span class="w-3.5 shrink-0 text-center text-[1.0625rem] leading-none font-semibold" style:color={workspace.colorOf(p.id)} aria-hidden="true">#</span>
								<span class="flex min-w-0 flex-1 flex-col">
									<span class="truncate">{p.name}</span>
									<span class="text-muted-foreground truncate text-xs font-normal" data-tabular>{summary}</span>
								</span>
								{#if state && state.total > 0}
									<Ticks class="shrink-0" count={14} percent={Math.round((state.done / state.total) * 100)} aria-label={summary} />
								{/if}
								<ChevronRight class="text-muted-foreground size-4 shrink-0" aria-hidden="true" />
							</Button>
						</li>
					{/each}
				</ul>
			</Card>
		</section>
	{/if}

	<!-- Phone: the tree is a module of its own under "Ordner". One instance in every case, so its dialog survives the first
	     project. Otherwise only the dialog. -->
	<div class={['flex flex-col gap-3', !treeHidden && 'surface-module rounded-2xl p-2']}>
		<ProjectSections bind:this={sections} selectedID={null} {onproject} {onshare} {onteams} dialogOnly={treeHidden} emptyHint={false} />
	</div>
</section>

<script lang="ts">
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
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import Plus from '@lucide/svelte/icons/plus';

	/**
	 * Area "Projekte" (UX concept §3, step 3): recently opened projects, favourites and the tree. On the phone this is the
	 * way to the projects (no drawer any more). On the desktop the tree is the sidebar's, so this page shows "Zuletzt" and
	 * points there instead of repeating it (B4); without projects both show one hint with one button (N2).
	 */
	let { onproject, onshare, onteams }: { onproject: (id: string) => void; onshare: (p: Project) => void; onteams: (teamID: string) => void } = $props();

	const recent = $derived(
		readRecent()
			.map((id) => workspace.projects.find((p) => p.id === id))
			.filter((p): p is Project => !!p)
	);
	/** Desktop without a recently opened project: the page still leads into one instead of only pointing at the sidebar. */
	const rows = $derived(recent.length > 0 ? recent : ui.wide ? workspace.projects.slice(0, 8) : []);
	const rowsTitle = $derived(t(recent.length > 0 ? 'projects.recent' : 'projects.yours'));
	/** Without projects there is one way to add one: the hint's button, or with teams on the phone the "+" of the tree. */
	const treeHidden = $derived(ui.wide || (workspace.projects.length === 0 && workspace.teams.length === 0));
	let sections: ReturnType<typeof ProjectSections> | undefined = $state();

	/** Done and all tasks per project. The workspace list leaves out old finished cards, so this page reads them itself. */
	type Counts = Record<string, { done: number; total: number }>;
	let counts = $state<Counts | null>(seenView<Counts>('projects:progress') ?? null);
	let asked: ReadStamp = { at: 0, writes: 0 };
	async function loadCounts() {
		const mine = (asked = readStamp());
		const next: Counts = {};
		for (const x of await api.listTasks(undefined, false, { compact: true })) {
			const c = (next[x.projectID] ??= { done: 0, total: 0 });
			c.total++;
			if (x.status === 'done') c.done++;
		}
		if (mine !== asked) return; // a newer read is on its way
		counts = next;
		rememberView('projects:progress', next, mine.writes);
	}
	onMount(() => void attempt(loadCounts));
	// Own changes and live hints both reach the workspace list; the progress is read again only when that list changed.
	let seenTasks = workspace.tasks;
	$effect(() => {
		const tasks = workspace.tasks;
		if (tasks === seenTasks) return;
		seenTasks = tasks;
		untrack(() => sameRound(asked, workspace.tasksAsked) || void loadCounts().catch(() => undefined));
	});
	/** null until the tasks are there. */
	const progress = (projectID: string) => counts && (counts[projectID] ?? { done: 0, total: 0 });
</script>

<section class="mx-auto flex w-full max-w-3xl flex-col gap-4" data-testid="projects-view">
	<PageHeader title={t('projects.title')} testid="view-heading" />

	<!-- Phone and desktop alike (N2, round 2): without projects one hint with one labelled button; the big "+" in the
	     phone header creates a task, so it is no first step for a project. -->
	{#if workspace.projectsFailed && !workspace.projectsLoaded}
		<div class="surface-well flex flex-wrap items-center gap-3 rounded-2xl px-4 py-3 text-sm" role="alert" data-testid="projects-failed">
			<!-- One failure is said once: not again where the message above already says it. -->
			{#if !notice.text}<span>{t('common.loadFailed')}</span>{/if}
			<Button variant="outline" size="sm" onclick={() => attempt(() => workspace.reloadProjects())}>{t('common.retry')}</Button>
		</div>
	{:else if !workspace.projectsLoaded && workspace.projects.length === 0}
		<div class="skeleton-wait" role="status" aria-busy="true" aria-label={t('common.loading')} data-testid="projects-loading"><Card loading aria-hidden="true" /></div>
	{:else if workspace.projects.length === 0}
		<EmptyState title={t('projects.empty')} icon={FolderTree}>
			{#if ui.wide || treeHidden}
				<Button variant="outline" size="sm" onclick={() => sections?.openAdd()} data-testid="projects-add"><Plus aria-hidden="true" />{t('projects.addProject')}</Button>
			{/if}
		</EmptyState>
	{/if}

	{#if rows.length > 0}
		<section aria-label={rowsTitle} data-testid="projects-recent">
			<Card class="flex flex-col gap-1 p-2 sm:p-3">
				<h2 class="label-mono px-2.5 pt-1">{rowsTitle}</h2>
				<ul class="divide-border flex flex-col divide-y divide-dotted">
					{#each rows as p (p.id)}
						{@const state = progress(p.id)}
						{@const summary = !state ? '\u00a0' : state.total === 0 ? t('projects.noTasks') : t('projects.progress', { done: state.done, total: state.total })}
						<li class="py-0.5">
							<Button variant="ghost" class="focus-visible:outline-foreground h-auto min-h-14 w-full justify-start focus-visible:outline-2 focus-visible:outline-solid gap-3 px-2.5 py-2 text-left whitespace-normal" onclick={() => onproject(p.id)}>
								<span class="w-3.5 shrink-0 text-center text-[17px] leading-none font-semibold" style:color={workspace.colorOf(p.id)} aria-hidden="true">#</span>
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

	{#if ui.wide && workspace.projects.length > 0}
		<p class="text-muted-foreground px-2.5 text-sm" data-testid="projects-sidebar-hint">{t(ui.sidebarCollapsed ? 'projects.inSidebarCollapsed' : 'projects.inSidebar')}</p>
	{/if}
	<!-- Phone: the tree is a module of its own. One instance in every case, so its dialog survives the first project.
	     Desktop: only the dialog, the tree is the sidebar's. -->
	<div class={['flex flex-col gap-3', !treeHidden && 'surface-module rounded-2xl p-2']}>
		<ProjectSections bind:this={sections} selectedID={null} {onproject} {onshare} {onteams} dialogOnly={treeHidden} emptyHint={false} />
	</div>
</section>

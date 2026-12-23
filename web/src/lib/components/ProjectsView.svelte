<script lang="ts">
	import type { Project } from '#lib/api.js';
	import { t } from '#lib/i18n/index.js';
	import { readRecent } from '#lib/recentProjects.js';
	import { workspace } from '#lib/workspace.svelte.js';
	import { ui } from '#lib/ui.svelte.js';
	import EmptyState from './app/EmptyState.svelte';
	import FolderTree from '@lucide/svelte/icons/folder-tree';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Card } from '#lib/components/ui/card/index.js';
	import { Ticks } from '#lib/components/ui/ticks/index.js';
	import { attempt } from '#lib/notice.svelte.js';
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
	let sections: ReturnType<typeof ProjectSections> | undefined = $state();

	$effect(() => {
		attempt(() => workspace.ensureTasks());
	});
	/** Done and all tasks of a project; null until the tasks are there. */
	function progress(projectID: string) {
		if (!workspace.tasksLoaded) return null;
		const own = workspace.tasks.filter((x) => x.projectID === projectID);
		return { done: own.filter((x) => x.status === 'done').length, total: own.length };
	}
</script>

<section class="mx-auto flex w-full max-w-3xl flex-col gap-4" data-testid="projects-view">
	<PageHeader title={t('projects.title')} testid="view-heading" />

	<!-- Phone and desktop alike (N2, round 2): without projects one hint with one labelled button; the big "+" in the
	     phone header creates a task, so it is no first step for a project. -->
	{#if workspace.projectsFailed && !workspace.projectsLoaded}
		<div class="surface-well flex flex-wrap items-center gap-3 rounded-2xl px-4 py-3 text-sm" role="alert" data-testid="projects-failed">
			<span>{t('common.loadFailed')}</span>
			<Button variant="outline" size="sm" onclick={() => attempt(() => workspace.reloadProjects())}>{t('common.retry')}</Button>
		</div>
	{:else if !workspace.projectsLoaded && workspace.projects.length === 0}
		<div class="skeleton-wait" role="status" aria-busy="true" aria-label={t('common.loading')} data-testid="projects-loading"><Card loading aria-hidden="true" /></div>
	{:else if workspace.projects.length === 0}
		<EmptyState title={t('projects.empty')} icon={FolderTree}>
			<Button variant="outline" size="sm" onclick={() => sections?.openAdd()} data-testid="projects-add"><Plus aria-hidden="true" />{t('projects.addProject')}</Button>
		</EmptyState>
	{/if}

	{#if recent.length > 0}
		<section aria-label={t('projects.recent')} data-testid="projects-recent">
			<Card class="flex flex-col gap-1 p-2 sm:p-3">
				<h2 class="label-mono px-2.5 pt-1">{t('projects.recent')}</h2>
				<ul class="divide-border flex flex-col divide-y divide-dotted">
					{#each recent as p (p.id)}
						{@const state = progress(p.id)}
						{@const summary = !state ? '\u00a0' : state.total === 0 ? t('projects.noTasks') : t('projects.progress', { done: state.done, total: state.total })}
						<li class="py-0.5">
							<Button variant="ghost" class="h-auto min-h-14 w-full justify-start gap-3 px-2.5 py-2 text-left whitespace-normal" onclick={() => onproject(p.id)}>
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
	<div class={['flex flex-col gap-3', !ui.wide && workspace.projects.length > 0 && 'surface-module rounded-2xl p-2']}>
		<ProjectSections bind:this={sections} selectedID={null} {onproject} {onshare} {onteams} dialogOnly={ui.wide} emptyHint={false} />
	</div>
</section>

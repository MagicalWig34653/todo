<script lang="ts">
	import type { Project } from '#lib/api.js';
	import { t } from '#lib/i18n/index.js';
	import { readRecent } from '#lib/recentProjects.js';
	import { workspace } from '#lib/workspace.svelte.js';
	import { ui } from '#lib/ui.svelte.js';
	import EmptyState from './app/EmptyState.svelte';
	import FolderTree from '@lucide/svelte/icons/folder-tree';
	import { Button } from '#lib/components/ui/button/index.js';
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
	const row = 'flex min-h-11 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-sm font-medium text-foreground/85 transition-colors hover:bg-accent';
</script>

<section class="flex flex-col gap-4" data-testid="projects-view">
	<PageHeader title={t('projects.title')} testid="view-heading" />

	<!-- Phone and desktop alike (N2, round 2): without projects one hint with one labelled button; the big "+" in the
	     phone header creates a task, so it is no first step for a project. -->
	{#if workspace.projects.length === 0}
		<EmptyState title={t('projects.empty')} icon={FolderTree}>
			<Button variant="outline" size="sm" onclick={() => sections?.openAdd()} data-testid="projects-add"><Plus aria-hidden="true" />{t('projects.addProject')}</Button>
		</EmptyState>
	{/if}

	{#if recent.length > 0}
		<section aria-label={t('projects.recent')} data-testid="projects-recent">
			<h2 class="text-muted-foreground px-2.5 pb-1 text-[13px] font-semibold">{t('projects.recent')}</h2>
			<ul>
				{#each recent as p (p.id)}
					<li>
						<button type="button" class={row} onclick={() => onproject(p.id)}>
							<span class="w-3.5 shrink-0 text-center text-[17px] leading-none font-semibold" style:color={workspace.colorOf(p.id)} aria-hidden="true">#</span>
							<span class="min-w-0 flex-1 truncate">{p.name}</span>
							<ChevronRight class="text-muted-foreground size-4 shrink-0" aria-hidden="true" />
						</button>
					</li>
				{/each}
			</ul>
		</section>
	{/if}

	{#if ui.wide && workspace.projects.length > 0}
		<p class="text-muted-foreground px-2.5 text-sm" data-testid="projects-sidebar-hint">{t('projects.inSidebar')}</p>
	{/if}
	<div class="flex flex-col gap-3">
		<ProjectSections bind:this={sections} selectedID={null} {onproject} {onshare} {onteams} dialogOnly={ui.wide} emptyHint={false} />
	</div>
</section>

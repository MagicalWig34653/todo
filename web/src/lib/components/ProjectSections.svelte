<script lang="ts">
	import { api, type OAuthGrant, type Project } from '#lib/api.js';
	import type { BrainMandate } from '#lib/brainMandate.js';
	import { t } from '#lib/i18n/index.js';
	import { instant } from '#lib/instant.svelte.js';
	import { attempt } from '#lib/notice.svelte.js';
	import { buildTree, flatten, type DropPlan } from '#lib/projectTree.js';
	import { isOwner } from '#lib/access.js';
	import { accessChoices, checkedByDefault, sharePlan, type AccessChoice, type RememberedAccess } from '#lib/newProjectAccess.js';
	import type { ProjectGroup } from '#lib/projectGroups.js';
	import { workspace } from '#lib/workspace.svelte.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Select } from '#lib/components/ui/select/index.js';
	import Dialog from './app/Dialog.svelte';
	import ProjectItem from './ProjectItem.svelte';
	import ProjectGroupChecks from './ProjectGroupChecks.svelte';
	import NewProjectAccess from './NewProjectAccess.svelte';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import Plus from '@lucide/svelte/icons/plus';
	import Users from '@lucide/svelte/icons/users';

	/**
	 * Favourites, own and shared project trees, one heading per team, and the dialog "Projekt anlegen".
	 * Used by the desktop sidebar and by the area "Projekte" (the phone's way to its projects, UX step 3).
	 */
	interface Props {
		/** The open project (highlighted), null outside a project. */
		selectedID: string | null;
		onproject: (id: string) => void;
		onshare: (p: Project) => void;
		/** A team row opens that team in "Einstellungen › Teams". */
		onteams: (teamID: string) => void;
		/** Show "Noch keine Projekte" (off in the sidebar while the area "Projekte" says it already). */
		emptyHint?: boolean;
		/** Only the dialog "Projekt anlegen" (the desktop page "Projekte", whose tree is the sidebar's). */
		dialogOnly?: boolean;
		/** The teams as a section of their own (the desktop sidebar names them under the person instead). */
		teams?: boolean;
	}
	let { selectedID, onproject, onshare, onteams, emptyHint = true, dialogOnly = false, teams = true }: Props = $props();

	let favOpen = $state(true);
	let projectsOpen = $state(true);
	let teamsOpen = $state(true);
	let sharedOpen = $state(true);
	let addOpen = $state(false);
	let addName = $state('');
	let addParent = $state('');
	// ADR 0037: the person's groups for the new project (loaded when the dialog opens; without them the dialog works as before).
	let addGroups = $state<ProjectGroup[]>([]);
	let addGroupIDs = $state<string[]>([]);
	// Card 72C56880: own connections that get the new project; the last choice is remembered in this browser.
	let addGrants = $state<OAuthGrant[]>([]);
	let addMandates = $state<BrainMandate[]>([]);
	const addAccess = $derived<AccessChoice[]>(accessChoices(addGrants, addMandates, workspace.projects, addParent || null));
	let addAccessIDs = $state<string[]>([]);
	const ACCESS_KEY = 'todo.newProjectAccess';
	function rememberedAccess(): RememberedAccess | null {
		try {
			const v = JSON.parse(localStorage.getItem(ACCESS_KEY) ?? 'null');
			return Array.isArray(v?.known) && Array.isArray(v?.checked) ? v : null;
		} catch {
			return null;
		}
	}
	function rememberAccess(choice: RememberedAccess) {
		try {
			localStorage.setItem(ACCESS_KEY, JSON.stringify(choice));
		} catch {
			// Private window: the default comes back next time.
		}
	}

	const fullTree = $derived(buildTree(workspace.projects));
	/** Own roots stay under "Meine Projekte"; roots owned by other people form "Mit mir geteilt". */
	const tree = $derived(fullTree.filter((n) => isOwner(n.project)));
	const sharedTree = $derived(fullTree.filter((n) => !isOwner(n.project)));
	const favorites = $derived(workspace.favorites);
	const parents = $derived(flatten(fullTree));

	const sectionHead = 'group/section flex min-h-8 items-center justify-between px-3 pt-[15px] pb-1.5';
	/** Small keys of a heading: on hover and focus, always on touch screens; a folded section keeps its arrow. */
	const quiet = 'opacity-0 transition-opacity group-hover/section:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100';
	const list = 'device-well p-[5px]';

	export function openAdd(parentID = '') {
		addName = '';
		addParent = parentID;
		addOpen = true;
		addGroupIDs = [];
		api.listProjectGroups().then(
			(g) => (addGroups = g),
			() => (addGroups = [])
		);
		addGrants = [];
		addAccessIDs = [];
		Promise.all([api.listOAuthGrants(), api.listBrainMandates()]).then(
			([grants, mandates]) => {
				addMandates = mandates;
				addGrants = grants;
				addAccessIDs = checkedByDefault(addAccess, rememberedAccess());
			},
			() => (addGrants = [])
		);
	}
	async function createProject(e: Event) {
		e.preventDefault();
		const name = addName.trim();
		if (!name) return;
		let created: Project | null = null;
		const ok = await attempt(async () => {
			const project = await api.createProject(name, addParent || null);
			created = project;
			workspace.adoptProject(project);
			if (addGroupIDs.length) await api.setGroupsOfProject(project.id, $state.snapshot(addGroupIDs));
			if (addAccess.length) await share(project.id, { known: addAccess.map((c) => c.grantID), checked: $state.snapshot(addAccessIDs) });
		});
		// The project exists even when assigning its groups failed (the error is shown); never create it twice.
		if (ok || created) {
			addOpen = false;
			if (created) onproject((created as Project).id);
		}
	}

	/** Fresh state of the connections and mandates, so a change made meanwhile elsewhere is not overwritten. */
	async function share(projectID: string, choice: RememberedAccess) {
		rememberAccess(choice);
		const { checked } = choice;
		if (!checked.length) return;
		const [grants, mandates, projects] = await Promise.all([api.listOAuthGrants(), api.listBrainMandates(), api.listProjects()]);
		const plan = sharePlan(projectID, checked, grants, mandates, projects.map((p) => p.id), projects);
		for (const grantID of plan.connect) await api.addProjectConnection(projectID, grantID);
		for (const m of plan.mandates) await api.putBrainMandateSelection(m.grantID, m.selection);
	}

	const reload = workspace.refreshProjects;
	const rename = (p: Project, name: string) => workspace.changeProject(p.id, (x) => ({ ...x, name }), (now) => api.renameProject(now, name));
	const move = (p: Project, parentID: string | null) => attempt(async () => workspace.adoptProject(await api.moveProject(p, parentID)), reload);
	const addSub = (parentID: string, name: string) =>
		attempt(async () => workspace.adoptProject(await api.createProject(name, parentID)));
	const favorite = (p: Project) => workspace.toggleFavorite(p.id);
	/** Own order only unless the parent changes (then `manage` is needed and the project version is sent). */
	const reorder = (p: Project, plan: DropPlan) =>
		attempt(async () => {
			await api.putProjectPosition(p, plan.index, plan.reparent ? plan.parentID : undefined);
			instant.refresh([workspace.refreshProjects]);
		}, reload);
	const remove = (p: Project) =>
		attempt(async () => {
			await api.deleteProject(p.id);
			workspace.projects = workspace.projects.filter((x) => x.id !== p.id);
			instant.refresh([workspace.refreshProjects, workspace.refreshTasks]);
		}, reload);
</script>

{#snippet sectionToggle(open: boolean, toggle: () => void, label: string)}
	<Button variant="ghost" size="icon-xs" class="hit-area tactile-row text-muted-foreground aria-expanded:bg-transparent {open ? quiet : ''}" aria-label={t('common.toggleSection', { name: label })} aria-expanded={open} onclick={toggle}>
		<ChevronDown class={['size-4 transition-transform', !open && '-rotate-90']} aria-hidden="true" />
	</Button>
{/snippet}

{#if !dialogOnly}
{#if favorites.length > 0}
	<section aria-label={t('favorites.title')} data-testid="favorites">
		<div class={sectionHead}>
			<h2 class="label-mono">{t('favorites.title')}</h2>
			{@render sectionToggle(favOpen, () => (favOpen = !favOpen), t('favorites.title'))}
		</div>
		{#if favOpen}
			<ul class={list}>
				{#each favorites as p (p.id)}
					<ProjectItem node={{ project: p, children: [] }} all={workspace.projects} flat {selectedID} onselect={onproject} onrename={rename} onadd={addSub} onmove={move} ondelete={remove} {onshare} onfavorite={favorite} onreorder={reorder} />
				{/each}
			</ul>
		{/if}
	</section>
{/if}

<section aria-label={t('projects.mine')}>
	<div class={sectionHead}>
		<!-- Never wraps: beside both keys it needs a few px of the right padding at the narrowest panel width. -->
		<h2 class="label-mono whitespace-nowrap">{t('projects.mine')}</h2>
		<span class="flex items-center gap-0.5">
			<Button variant="ghost" size="icon-xs" class="hit-area tactile-row {tree.length ? quiet : ''}" aria-label={t('projects.addProject')} data-testid="add-project" onclick={() => openAdd()}>
				<Plus class="size-4" aria-hidden="true" />
			</Button>
			{@render sectionToggle(projectsOpen, () => (projectsOpen = !projectsOpen), t('projects.mine'))}
		</span>
	</div>
	{#if projectsOpen}
		{#if tree.length === 0 && emptyHint}
			<p class="text-muted-foreground px-2.5 text-sm">{t('projects.empty')}</p>
		{/if}
		<ul class={tree.length ? list : ''}>
			{#each tree as node (node.project.id)}
				<ProjectItem {node} all={workspace.projects} {selectedID} onselect={onproject} onrename={rename} onadd={addSub} onmove={move} ondelete={remove} {onshare} onfavorite={favorite} onreorder={reorder} />
			{/each}
		</ul>
	{/if}
</section>

{#if sharedTree.length > 0}
	<section aria-label={t('sidebar.shared')} data-testid="sidebar-shared">
		<div class={sectionHead}>
			<h2 class="label-mono">{t('sidebar.shared')}</h2>
			{@render sectionToggle(sharedOpen, () => (sharedOpen = !sharedOpen), t('sidebar.shared'))}
		</div>
		{#if sharedOpen}
			<ul class={list}>
				{#each sharedTree as node (node.project.id)}
					<ProjectItem {node} all={workspace.projects} {selectedID} onselect={onproject} onrename={rename} onadd={addSub} onmove={move} ondelete={remove} {onshare} onfavorite={favorite} onreorder={reorder} />
				{/each}
			</ul>
		{/if}
	</section>
{/if}

{#if teams && workspace.teams.length > 0}
	<section aria-label={t('sidebar.teams')} data-testid="sidebar-teams">
		<div class={sectionHead}>
			<h2 class="label-mono">{t('sidebar.teams')}</h2>
			{@render sectionToggle(teamsOpen, () => (teamsOpen = !teamsOpen), t('sidebar.teams'))}
		</div>
		{#if teamsOpen}
			<ul class={list}>
				{#each workspace.teams as team (team.id)}
					<li>
						<Button variant="ghost" class="tactile-row h-auto min-h-[42px] w-full justify-start gap-3 px-[9px] font-medium" onclick={() => onteams(team.id)}>
							<Users class="text-muted-foreground size-[18px] shrink-0" aria-hidden="true" /><span class="truncate">{team.name}</span>
						</Button>
					</li>
				{/each}
			</ul>
		{/if}
	</section>
{/if}

{/if}

<Dialog bind:open={addOpen} title={t('projects.addProject')} testid="add-project-dialog">
	<form class="flex flex-col gap-3" onsubmit={createProject}>
		<Input data-autofocus bind:value={addName} placeholder={t('projects.newPlaceholder')} aria-label={t('projects.newPlaceholder')} class="h-10" />
		<label class="flex flex-col gap-1 text-xs font-medium">
			{t('projects.parent')}
			<Select bind:value={addParent}>
				<option value="">{t('projects.root')}</option>
				{#each parents as p (p.project.id)}<option value={p.project.id}>{'  '.repeat(p.depth)}{p.project.name}</option>{/each}
			</Select>
		</label>
		{#if addGroups.length}<ProjectGroupChecks groups={addGroups} bind:selected={addGroupIDs} testid="add-project-groups" />{/if}
		{#if addAccess.length}<NewProjectAccess choices={addAccess} bind:selected={addAccessIDs} />{/if}
		<div class="flex justify-end gap-2">
			<Button type="button" variant="ghost" onclick={() => (addOpen = false)}>{t('common.cancel')}</Button>
			<Button type="submit" disabled={!addName.trim()}>{t('projects.add')}</Button>
		</div>
	</form>
</Dialog>

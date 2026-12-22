<script lang="ts">
	import { api, type Project } from '#lib/api.js';
	import { t } from '#lib/i18n/index.js';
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
	}
	let { selectedID, onproject, onshare, onteams, emptyHint = true, dialogOnly = false }: Props = $props();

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
	let addAccess = $state<AccessChoice[]>([]);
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

	const row =
		'flex min-h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-sm font-medium text-foreground/85 transition-colors hover:bg-accent';
	const sectionHead = 'text-muted-foreground flex items-center justify-between px-2.5 pb-1 text-[13px] font-semibold';

	export function openAdd(parentID = '') {
		addName = '';
		addParent = parentID;
		addOpen = true;
		addGroupIDs = [];
		api.listProjectGroups().then(
			(g) => (addGroups = g),
			() => (addGroups = [])
		);
		addAccess = [];
		addAccessIDs = [];
		Promise.all([api.listOAuthGrants(), api.listBrainMandates()]).then(
			([grants, mandates]) => {
				addAccess = accessChoices(grants, mandates);
				addAccessIDs = checkedByDefault(addAccess, rememberedAccess());
			},
			() => (addAccess = [])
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
			workspace.projects = [...workspace.projects, project];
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
		const plan = sharePlan(projectID, checked, grants, mandates, projects.map((p) => p.id));
		for (const grantID of plan.connect) await api.addProjectConnection(projectID, grantID);
		for (const m of plan.mandates) await api.putBrainMandateSelection(m.grantID, m.selection);
	}

	const patch = (updated: Project) => (workspace.projects = workspace.projects.map((p) => (p.id === updated.id ? updated : p)));
	const reload = () => workspace.reloadProjects();
	const rename = (p: Project, name: string) => attempt(async () => patch(await api.renameProject(p, name)), reload);
	const move = (p: Project, parentID: string | null) => attempt(async () => patch(await api.moveProject(p, parentID)), reload);
	const addSub = (parentID: string, name: string) =>
		attempt(async () => (workspace.projects = [...workspace.projects, await api.createProject(name, parentID)]));
	const favorite = (p: Project) => attempt(() => workspace.toggleFavorite(p.id));
	/** Own order only unless the parent changes (then `manage` is needed and the project version is sent). */
	const reorder = (p: Project, plan: DropPlan) =>
		attempt(async () => {
			await api.putProjectPosition(p, plan.index, plan.reparent ? plan.parentID : undefined);
			await workspace.reloadProjects();
		}, reload);
	const remove = (p: Project) =>
		attempt(async () => {
			await api.deleteProject(p.id);
			await Promise.all([workspace.reloadProjects(), workspace.reloadTasks()]);
		}, reload);
</script>

{#snippet sectionToggle(open: boolean, toggle: () => void, label: string)}
	<button type="button" class="hit-area relative text-muted-foreground hover:bg-accent inline-flex size-6 items-center justify-center rounded" aria-label={t('common.toggleSection', { name: label })} aria-expanded={open} onclick={toggle}>
		<ChevronDown class={['size-4 transition-transform', !open && '-rotate-90']} aria-hidden="true" />
	</button>
{/snippet}

{#if !dialogOnly}
{#if favorites.length > 0}
	<section aria-label={t('favorites.title')} data-testid="favorites">
		<div class={sectionHead}>
			<h2>{t('favorites.title')}</h2>
			{@render sectionToggle(favOpen, () => (favOpen = !favOpen), t('favorites.title'))}
		</div>
		{#if favOpen}
			<ul>
				{#each favorites as p (p.id)}
					<ProjectItem node={{ project: p, children: [] }} all={workspace.projects} flat {selectedID} onselect={onproject} onrename={rename} onadd={addSub} onmove={move} ondelete={remove} {onshare} onfavorite={favorite} onreorder={reorder} />
				{/each}
			</ul>
		{/if}
	</section>
{/if}

<section aria-label={t('projects.mine')}>
	<div class={sectionHead}>
		<h2>{t('projects.mine')}</h2>
		<span class="flex items-center gap-0.5">
			<button type="button" class="hit-area relative hover:bg-accent inline-flex size-6 items-center justify-center rounded" aria-label={t('projects.addProject')} data-testid="add-project" onclick={() => openAdd()}>
				<Plus class="size-4" aria-hidden="true" />
			</button>
			{@render sectionToggle(projectsOpen, () => (projectsOpen = !projectsOpen), t('projects.mine'))}
		</span>
	</div>
	{#if projectsOpen}
		{#if tree.length === 0 && emptyHint}
			<p class="text-muted-foreground px-2.5 text-sm">{t('projects.empty')}</p>
		{/if}
		<ul>
			{#each tree as node (node.project.id)}
				<ProjectItem {node} all={workspace.projects} {selectedID} onselect={onproject} onrename={rename} onadd={addSub} onmove={move} ondelete={remove} {onshare} onfavorite={favorite} onreorder={reorder} />
			{/each}
		</ul>
	{/if}
</section>

{#if sharedTree.length > 0}
	<section aria-label={t('sidebar.shared')} data-testid="sidebar-shared">
		<div class={sectionHead}>
			<h2>{t('sidebar.shared')}</h2>
			{@render sectionToggle(sharedOpen, () => (sharedOpen = !sharedOpen), t('sidebar.shared'))}
		</div>
		{#if sharedOpen}
			<ul>
				{#each sharedTree as node (node.project.id)}
					<ProjectItem {node} all={workspace.projects} {selectedID} onselect={onproject} onrename={rename} onadd={addSub} onmove={move} ondelete={remove} {onshare} onfavorite={favorite} onreorder={reorder} />
				{/each}
			</ul>
		{/if}
	</section>
{/if}

{#if workspace.teams.length > 0}
	<section aria-label={t('sidebar.teams')} data-testid="sidebar-teams">
		<div class={sectionHead}>
			<h2>{t('sidebar.teams')}</h2>
			{@render sectionToggle(teamsOpen, () => (teamsOpen = !teamsOpen), t('sidebar.teams'))}
		</div>
		{#if teamsOpen}
			<ul>
				{#each workspace.teams as team (team.id)}
					<li>
						<button class={row} onclick={() => onteams(team.id)}>
							<Users class="text-ui-accent-ink size-[18px] shrink-0" aria-hidden="true" /><span class="truncate">{team.name}</span>
						</button>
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

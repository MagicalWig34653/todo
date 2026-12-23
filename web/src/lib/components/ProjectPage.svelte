<script lang="ts">
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	import { onDestroy, onMount, untrack } from 'svelte';
	import { sameList, startLiveRefresh } from '#lib/liveRefresh.js';
	import { forgetView, rememberView, seenView, viewStamp } from '#lib/viewCache.js';
	import { api, ApiError, type BoardResponse, type CommandCard, type Project, type ProjectMode, type Task } from '#lib/api.js';
	import type { DeployTarget } from '#lib/deploy.js';
	import { type Display, type Grouping, type Sort } from '#lib/listLogic.js';
	import { PROJECT_COLORS, withDescriptions } from '#lib/boardLogic.js';
	import { can, isOwner, missingRole, roleOf } from '#lib/access.js';
	import RoleChip from './RoleChip.svelte';
	import ShareButton from './ShareButton.svelte';
	import ProjectNotifyButton from './ProjectNotifyButton.svelte';
	import { t, type MessageKey } from '#lib/i18n/index.js';
	import { attempt, attemptLoad, notice } from '#lib/notice.svelte.js';
	import type { ProjectSub } from '#lib/routing.js';
	import { initialProjectTab, rememberProjectTab, type ProjectTab } from '#lib/projectTabs.js';
	import { ui } from '#lib/ui.svelte.js';
	import { workspace } from '#lib/workspace.svelte.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Segmented } from '#lib/components/ui/segmented/index.js';
	import { Status } from '#lib/components/ui/status/index.js';
	import { Textarea } from '#lib/components/ui/textarea/index.js';
	import { doneSummary, waitingForYou } from '#lib/projectHead.js';
	import { Checkbox } from '#lib/components/ui/checkbox/index.js';
	import { Select } from '#lib/components/ui/select/index.js';
	import { cardDetail } from '#lib/cardDetail.svelte.js';
	import { MAX_LIST_LIMIT, mineOnly } from '#lib/assignment.js';
	import { auth } from '#lib/auth.svelte.js';
	import Dialog from './app/Dialog.svelte';
	import MenuItem from './app/MenuItem.svelte';
	import Popover from './app/Popover.svelte';
	import CardSkeleton from './app/CardSkeleton.svelte';
	import CommandCenter from './CommandCenter.svelte';
	import MilestonesPanel from './MilestonesPanel.svelte';
	import ProjectChat from './ProjectChat.svelte';
	import NewMark from './chat/NewMark.svelte';
	import ProjectPipelineSettings from './ProjectPipelineSettings.svelte';
	import ProjectGroupsDialog from './ProjectGroupsDialog.svelte';
	import ProjectBoard from './ProjectBoard.svelte';
	import TaskGraph from './TaskGraph.svelte';
	import Workflow from '@lucide/svelte/icons/workflow';
	import TaskPanel from './TaskPanel.svelte';
	import Columns3 from '@lucide/svelte/icons/columns-3';
	import List from '@lucide/svelte/icons/list';
	import Ellipsis from '@lucide/svelte/icons/ellipsis';
	import Eye from '@lucide/svelte/icons/eye';
	import Star from '@lucide/svelte/icons/star';
	import PanelLeft from '@lucide/svelte/icons/panel-left';

	interface Props {
		/** URL state (see routing.ts): sub path and open task, reported back through `onroute`. */
		sub?: ProjectSub;
		deployPlan?: { target: string; plan?: string };
		/** `?thread=` of the chat address: the conversation to open. */
		thread?: string;
		onroute?: (sub: ProjectSub | undefined) => void;
		project: Project;
		/** Names and ids of the ancestors, outermost first. */
		trail: { id: string; name: string }[];
		onselect: (id: string) => void;
		onshare: (p: Project) => void;
	}
	let { project, trail, onselect, onshare, sub, thread, deployPlan, onroute }: Props = $props();

	/** `chat` = project chat and card conversations (card 1E22D7E9), `tasks` = list/board of the project, `overview` = command center of the project (ADR 0014), `deploy` = compare with the server (card E3A96243). */
	let tab = $state<ProjectTab>('tasks');
	const tabScope = () => ({ accountID: auth.user?.id, projectID: project.id });
	function selectTab(next: ProjectTab) {
		tab = next;
		rememberProjectTab(tabScope(), next);
	}
	/** Task graph (git-log style) instead of list/board; route `/project/<id>/graph`. */
	let graphOpen = $state(false);
	/** Classic = plain todo list/board; management = overview, agents, sync, milestones (per project and account). */
	const mode = $derived(workspace.modeOf(project.id));
	const management = $derived(mode === 'management');
	const subprojects = $derived(workspace.subprojectsForMode(project.id));
	const role = $derived(roleOf(project));
	const canEditTasks = $derived(can(role, 'addTask'));
	const canEditProject = $derived(can(role, 'editProject'));
	const needText = (action: 'addTask' | 'editProject') => t('access.need', { role: t(`sharing.role.${missingRole(role, action) ?? 'manage'}` as MessageKey) });
	/** Primitive on purpose: a live refresh replaces the object, the effects below must only rerun for another id. */
	const projectKey = $derived(project.id);
	$effect(() => {
		void projectKey;
		// Not again right after the cold start read them: that second answer cost two extra reads (card 73582398).
		void workspace.refreshPrefs(5_000);
	});
	$effect(() => {
		if (!management && tab === 'overview') tab = 'tasks';
	});

	// ---- deploy tab (card E3A96243) ----------------------------------------
	/** `null` = not asked yet (after the first content, so the cold start keeps its few calls; at once on `/deploy`). */
	let deployTargets = $state<DeployTarget[] | null>(null);
	let deployTargetsFailed = $state(false);
	let deployHistoryTarget = $state('');
	let createDeployTarget = $state(false);
	let deployAsked = '';
	async function loadDeployTargets() {
		const id = project.id;
		try {
			const items = await api.listDeployTargets(id);
			if (id === project.id) { deployTargets = items; deployTargetsFailed = false; }
		} catch {
			if (id === project.id) { deployTargets = []; deployTargetsFailed = true; }
		}
	}
	$effect(() => {
		if (deployAsked === projectKey || !(loaded || sub === 'deploy')) return;
		deployAsked = projectKey;
		deployTargets = null;
		deployTargetsFailed = false;
		// A link to one plan opens that target's history, a link to a target alone its comparison (card 6F74579B).
		deployHistoryTarget = deployPlan?.plan ? deployPlan.target : '';
		// On the route `/deploy` at once; otherwise once the first screen's reads are done (card 2DAB7BBE: no extra call before the first content).
		if (sub === 'deploy') void loadDeployTargets();
		else void api.whenQuiet().then(() => (projectKey === project.id ? loadDeployTargets() : undefined));
	});
	// Targets may have been added or deleted in the dialog.
	let deployWasOpen = false;
	$effect(() => {
		if (deployOpen) deployWasOpen = true;
		else if (deployWasOpen) {
			deployWasOpen = false;
			void loadDeployTargets();
		}
	});
	type View = 'list' | 'board' | 'graph';
	const viewOptions: { value: View; label: string }[] = [
		{ value: 'list', label: t('view.list') },
		{ value: 'board', label: t('view.board') },
		{ value: 'graph', label: t('graph.view') }
	];
	function setView(view: View) {
		graphOpen = view === 'graph';
		if (view !== 'graph') setDisplay({ view });
	}
	const tabs = $derived((['tasks', ...(management ? ['overview'] : []), 'chat', 'deploy'] as ProjectTab[]));

	// ---- data -------------------------------------------------------------------------------------------------
	let tasks = $state<Task[]>([]);
	let board = $state<BoardResponse | null>(null);
	let labelsByTask = $state<Record<string, string[]>>({});
	let loaded = $state(false);
	/** The first load failed: no placeholder any more (the notice says what happened); a retry clears it. */
	let loadFailed = $state(false);
	let seq = 0;

	const labelsOf = (ts: Task[]) => Object.fromEntries(ts.filter((t) => t.labels?.length).map((t) => [t.id, t.labels!]));
	// Labels of the account load after the first content, so the board always asks for the label names of its cards.
	const wantLabels = () => display.view === 'board';
	async function reload() {
		const my = ++seq;
		const id = project.id;
		const withLabels = wantLabels();
		const stamp = viewStamp();
		let ts: Task[], b: BoardResponse;
		try {
			[ts, b] = await Promise.all([api.listTasks(id, withLabels), api.projectBoard(id)]);
		} catch (e) {
			// Access is gone: what was kept from the last visit must not stay on screen.
			if (my === seq && e instanceof ApiError && (e.status === 403 || e.status === 404)) {
				forgetView(`project:${id}`);
				tasks = [];
				board = null;
				loaded = false;
			}
			throw e;
		}
		if (my !== seq) return;
		tasks = ts;
		board = withDescriptions(b, ts);
		labelsByTask = withLabels ? labelsOf(ts) : {};
		loaded = true;
		keep(id, stamp);
	}
	type Shown = { tasks: Task[]; board: BoardResponse; labelsByTask: Record<string, string[]> };
	const keep = (id: string, stamp: number) => {
		if (board) rememberView(`project:${id}`, { tasks, board, labelsByTask } satisfies Shown, stamp);
	};

	/** Live refresh: refetch silently and replace only what changed (no label reload, no flicker, scroll position stays). */
	async function refreshQuiet() {
		if (!loaded) return;
		const my = seq;
		const id = project.id;
		const was = tasks;
		const withLabels = wantLabels();
		const stamp = viewStamp();
		const [ts, lean] = await Promise.all([api.listTasks(id, withLabels), api.projectBoard(id)]);
		if (my !== seq || id !== project.id || tasks !== was) return;
		const b = withDescriptions(lean, ts);
		if (!sameList(tasks, ts)) {
			tasks = ts;
			labelsByTask = withLabels ? labelsOf(ts) : {};
		}
		if (JSON.stringify(board) !== JSON.stringify(b)) board = b;
		keep(id, stamp);
		if (tab === 'tasks') void loadCards();
	}
	onMount(() => startLiveRefresh(refreshQuiet, { guardEditing: true }));
	$effect(() => {
		void projectKey;
		void ui.changeTick;
		void viewMode;
		// Also runs when data changed behind an open card: a reload must not remove the message of that action (card B48A82D3).
		// Untracked: `reload` reads the display prefs, and a re-read of the same prefs must not load the cards a second time.
		untrack(() => attemptLoad(reload)).then((ok) => (loadFailed = !ok && !loaded));
	});
	$effect(() => {
		// A different project: its own last answer if it was seen before (`viewCache`, card 0923C344), otherwise a clean state
		// (never the previous project's tasks). The load above replaces it.
		const seen = seenView<Shown>(`project:${projectKey}`);
		notice.clear();
		loaded = !!seen;
		loadFailed = false;
		tasks = seen?.tasks ?? [];
		cards = {};
		cardsFailed = false;
		board = seen?.board ?? null;
		labelsByTask = seen?.labelsByTask ?? {};
		editingTitle = false;
		setOnlyMine(false);
	});
	/** Filter "Meine" (this page only, not stored): offered as soon as a card of the project has a responsible person. */
	let onlyMine = $state(false);
	/** Cards added through a quick-add line since the filter was last switched: shown despite "Meine", assigned to nobody. */
	let added = $state<ReadonlySet<string>>(new Set());
	function setOnlyMine(on: boolean) {
		onlyMine = on;
		added = new Set();
	}
	const keepVisible = (id: string) => (added = new Set(added).add(id));
	const mineOffered = $derived(onlyMine || tasks.some((x) => !!x.assigneeID));
	/** The line above the name: how far the project is and what waits for the person. */
	const done = $derived(loaded ? doneSummary(tasks) : '');
	const waiting = $derived(waitingForYou(workspace.projectAttention.get(project.id)));
	const listTasks = $derived(onlyMine ? mineOnly(tasks, auth.user?.id, added) : tasks);

	// ---- progress and questions on the board cards ---------------------------------------------------------------
	/** Per task, from the command center; read after the first content and only for the task views. */
	let cards = $state<Record<string, CommandCard>>({});
	let seqCards = 0;
	/** Said on the page: without this the board would look as if nothing waited. */
	let cardsFailed = $state(false);
	async function loadCards() {
		const my = ++seqCards;
		const id = project.id;
		await api.whenQuiet();
		if (my !== seqCards || id !== project.id || tab !== 'tasks') return;
		try {
			const center = await api.commandCenter({ scope: 'project', projectID: id, view: 'list', includeSubtasks: true, includeSubprojects: false, limit: MAX_LIST_LIMIT });
			if (my !== seqCards || id !== project.id) return;
			const next = Object.fromEntries((center.items ?? []).map((c) => [c.task.id, c]));
			if (JSON.stringify(next) !== JSON.stringify(cards)) cards = next;
			cardsFailed = false;
		} catch {
			if (my === seqCards && id === project.id) cardsFailed = true;
		}
	}
	$effect(() => {
		void tasks;
		if (loaded && tab === 'tasks') untrack(() => void loadCards());
	});

	// ---- display (per project and account, server-side via /v1/me/project-prefs) --------------------------------
	const display = $derived<Display>(workspace.displayOf(project.id));
	/** Primitive on purpose: effects that depend on the view must not rerun when only the revision changes. */
	const viewMode = $derived(display.view);
	function setMode(next: ProjectMode) {
		attempt(() => workspace.setMode(project.id, next));
	}
	function applyModeToSubprojects() {
		attempt(() => workspace.setModeWithSubprojects(project.id, mode));
	}
	function setDisplay(changes: Partial<Display>) {
		// A view picked by the person ends the second application of the link.
		if (changes.view) again = null;
		attempt(() => workspace.setDisplay(project.id, changes));
	}

	// ---- title and description --------------------------------------------------------------------------------
	let editingTitle = $state(false);
	let titleDraft = $state('');
	function startTitle() {
		titleDraft = project.name;
		editingTitle = true;
	}
	async function saveTitle() {
		const name = titleDraft.trim();
		editingTitle = false;
		if (!name || name === project.name) return;
		await attempt(async () => {
			const updated = await api.renameProject(project, name);
			workspace.projects = workspace.projects.map((p) => (p.id === updated.id ? updated : p));
		}, () => workspace.reloadProjects());
	}
	let descDraft = $state('');
	let descFocused = $state(false);
	$effect(() => {
		// Follow the server value (other device, reload) unless the user is typing.
		const server = project.description ?? '';
		if (!descFocused) descDraft = server;
	});
	let descEl = $state<HTMLTextAreaElement | null>(null);
	function fitHeight(el: HTMLTextAreaElement) {
		// Where the browser sizes a field by its content itself, a measured height would only go stale.
		if (CSS.supports('field-sizing', 'content')) return;
		el.style.height = 'auto';
		el.style.height = `${el.scrollHeight}px`;
	}
	$effect(() => {
		void descDraft;
		if (descEl) fitHeight(descEl);
	});
	/** Saves on blur only when the text changed; an empty text clears the description. */
	async function saveDescription() {
		descFocused = false;
		const text = descDraft.trim();
		if (text === (project.description ?? '').trim()) {
			descDraft = project.description ?? '';
			return;
		}
		const ok = await attempt(async () => {
			const updated = await api.updateProject(project, { description: text });
			workspace.projects = workspace.projects.map((x) => (x.id === updated.id ? updated : x));
		}, () => workspace.reloadProjects());
		if (!ok) descDraft = project.description ?? '';
	}
	async function setColor(color: string) {
		await attempt(async () => {
			await api.updateProject(project, { color });
			await workspace.reloadProjects();
		}, () => workspace.reloadProjects());
	}

	// ---- dialogs ----------------------------------------------------------------------------------------------
	let milestonesOpen = $state(false);
	/** Pipeline settings of the project (card B926E7D8); route `/project/<id>/pipeline`. */
	let pipelineOpen = $state(false);
	/** Deploy targets and read-only sync view (card 354ADE12); route `/project/<id>/deploy`. */
	let deployOpen = $state(false);
	let colorOpen = $state(false);
	let groupsOpen = $state(false);
	// ---- URL state: /project/<id>/<list|board|overview|chat> (cards open in the card window, ?card=) -------------------------------------
	let routeApplied = $state(false);
	/**
	 * A link applied while only the preferences restored from the device were known is applied once more with the server's,
	 * unless the person has chosen something else in the meantime.
	 */
	let again = $state<{ sub: ProjectSub | undefined; chosen: string } | null>(null);
	const chosen = () => `${tab} ${pipelineOpen} ${graphOpen}`;
	function applyRoute(wanted: ProjectSub | undefined) {
		tab = initialProjectTab(tabScope(), management, wanted);
		if (wanted === 'pipeline') pipelineOpen = true;
		else if (wanted === 'deploy') tab = 'deploy';
		else if (wanted === 'graph') graphOpen = true;
		else if ((wanted === 'board' || wanted === 'list') && (wanted === 'board') !== (display.view === 'board')) setDisplay({ view: wanted });
	}
	$effect(() => {
		if (routeApplied || !workspace.prefsLoaded) return;
		routeApplied = true;
		untrack(() => {
			const wanted = sub;
			applyRoute(wanted);
			if (!workspace.prefsFresh) again = { sub: wanted, chosen: chosen() };
		});
	});
	$effect(() => {
		if (!again || !workspace.prefsFresh) return;
		const pending = again;
		again = null;
		untrack(() => {
			if (pending.chosen === chosen()) applyRoute(pending.sub);
		});
	});
	$effect(() => {
		if (!routeApplied) return;
		const current: ProjectSub = tab === 'chat' ? 'chat' : pipelineOpen ? 'pipeline' : deployOpen || tab === 'deploy' ? 'deploy' : graphOpen && !(management && tab === 'overview') ? 'graph' : tab === 'overview' ? 'overview' : display.view === 'board' ? 'board' : 'list';
		onroute?.(current);
	});
	const fav = $derived(!!project.isFavorite);

	// The header toolbar belongs to this page.
	$effect(() => {
		ui.toolbar = toolbar;
	});
	onDestroy(() => (ui.toolbar = null));
</script>

{#snippet toolbar()}
	<nav class="text-muted-foreground @container flex min-w-0 flex-1 items-center gap-1 overflow-hidden text-sm" aria-label={t('project.breadcrumb')} data-testid="breadcrumb">
		<!-- Phone: about 70 px are left here, every name would be cut off mid-word (card 2759A4CB): only the way up, as an arrow.
		     Where not even the arrow fits (320 px, wide fonts at 360 px) it goes: it follows the room, not the screen. -->
		{#if trail.length}
			{@const parent = trail[trail.length - 1]}
			<Button variant="ghost" size="icon-sm" class="hit-area hidden shrink-0 border-0 @min-[32px]:max-sm:inline-flex" aria-label={t('project.toParent', { name: parent.name })} onclick={() => onselect(parent.id)}>
					<ChevronLeft class="size-5" aria-hidden="true" />
				</Button>
		{/if}
		<span class="hidden sm:inline shrink-0">{isOwner(project) ? t('projects.mine') : t('sidebar.shared')}</span>
		{#each trail as a (a.id)}
			<span class="hidden sm:inline" aria-hidden="true">/</span>
			<Button variant="ghost" size="xs" class="text-muted-foreground hidden min-w-0 shrink px-1 text-sm font-normal sm:block sm:truncate" onclick={() => onselect(a.id)}>{a.name}</Button>
		{/each}
		<span class="hidden sm:inline" aria-hidden="true">/</span>
	</nav>
	<div class="flex shrink-0 items-center gap-0.5">
		<Popover
			label={t('display.title')}
			align="end"
			testid="display-menu"
			class="hover:bg-accent inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[0.8rem] font-medium"
			panelClass="w-72"
		>
			{#snippet trigger()}
				{#if graphOpen}<Workflow class="size-3.5" aria-hidden="true" />{:else if display.view === 'board'}<Columns3 class="size-3.5" aria-hidden="true" />{:else}<List class="size-3.5" aria-hidden="true" />{/if}
				<span class="hidden sm:inline">{t('display.title')}</span>
				{#if onlyMine && !graphOpen}<span class="bg-ui-accent-soft text-foreground rounded-full px-1.5 text-xs" data-testid="filter-mine-on">{t('assign.mine')}</span>{/if}
			{/snippet}
			{#snippet children()}
				<div class="flex flex-col gap-3 p-1.5 text-sm">
					<div role="group" aria-label={t('mode.title')} data-testid="mode-switch">
						<p class="text-muted-foreground mb-1 text-xs font-semibold">{t('mode.title')}</p>
						<div class="grid grid-cols-2 gap-1">
							<Button size="sm" variant={mode === 'classic' ? 'default' : 'outline'} aria-pressed={mode === 'classic'} data-testid="mode-classic" onclick={() => setMode('classic')}>
								{t('mode.classic')}
							</Button>
							<Button size="sm" variant={mode === 'management' ? 'default' : 'outline'} aria-pressed={mode === 'management'} data-testid="mode-management" onclick={() => setMode('management')}>
								{t('mode.management')}
							</Button>
						</div>
						<p class="text-muted-foreground mt-1 text-xs" data-testid="mode-hint">{t(mode === 'classic' ? 'mode.classic.hint' : 'mode.management.hint')}</p>
						{#if subprojects && subprojects.length > 0}
							<Button variant="link" size="xs" class="text-foreground mt-1 h-auto min-h-9 justify-start p-0 text-left font-normal whitespace-normal underline" data-testid="mode-apply-sub" onclick={applyModeToSubprojects}>
									{t('mode.applySub', { count: subprojects.length })}
								</Button>
						{/if}
					</div>
										{#if display.view === 'list'}
						<label class="flex flex-col gap-1 text-xs font-semibold">
							<span class="text-muted-foreground">{t('display.sort')}</span>
							<Select value={display.sort} onchange={(e) => setDisplay({ sort: e.currentTarget.value as Sort })}>
								<option value="manual">{t('display.sort.manual')}</option>
								<option value="title">{t('display.sort.title')}</option>
								<option value="due">{t('display.sort.due')}</option>
								<option value="priority">{t('display.sort.priority')}</option>
							</Select>
						</label>
						<label class="flex flex-col gap-1 text-xs font-semibold">
							<span class="text-muted-foreground">{t('display.group')}</span>
							<Select value={display.grouping} onchange={(e) => setDisplay({ grouping: e.currentTarget.value as Grouping })}>
								<option value="none">{t('display.group.none')}</option>
								<option value="column">{t('display.group.column')}</option>
								<option value="priority">{t('display.group.priority')}</option>
								<option value="due">{t('display.group.due')}</option>
							</Select>
						</label>
					{/if}
					{#if mineOffered && !graphOpen}
						<label class="flex items-center gap-2">
							<Checkbox checked={onlyMine} onchange={(e) => { setOnlyMine(e.currentTarget.checked); tab = 'tasks'; }} data-testid="filter-mine" />
							{t('assign.mine')}
						</label>
					{/if}
					<label class="flex items-center gap-2">
						<Checkbox checked={display.showDone} onchange={(e) => setDisplay({ showDone: e.currentTarget.checked })} data-testid="show-done" />
						{t('display.showDone')}
					</label>
				</div>
			{/snippet}
		</Popover>
		<Popover label={t('project.more')} align="end" class="hover:bg-accent inline-flex size-8 items-center justify-center rounded-lg" testid="project-more">
			{#snippet trigger()}<Ellipsis class="size-4" aria-hidden="true" />{/snippet}
			{#snippet children(close)}
				<MenuItem onclick={() => { attempt(() => workspace.toggleFavorite(project.id)); close(); }}>
					<Star class="size-4" aria-hidden="true" />{fav ? t('projects.unfavorite') : t('projects.favorite')}
				</MenuItem>
				<MenuItem disabled={!canEditProject} title={canEditProject ? undefined : needText('editProject')} onclick={() => { close(); startTitle(); }}>{t('common.rename')}</MenuItem>
				<MenuItem testid="project-color-open" disabled={!canEditProject} title={canEditProject ? undefined : needText('editProject')} onclick={() => { close(); colorOpen = true; }}>{t('project.color')}</MenuItem>
				{#if management}
					<MenuItem testid="milestones-open" onclick={() => { close(); milestonesOpen = true; }}>{t('view.milestones')}</MenuItem>
				{/if}
				<MenuItem testid="project-groups-open" onclick={() => { close(); groupsOpen = true; }}>{t('projectGroups.ofProject')}</MenuItem>
				<MenuItem testid="pipeline-settings-open" onclick={() => { close(); pipelineOpen = true; }}>{t('pipeline.settings.title')}</MenuItem>
				<MenuItem testid="deploy-targets-open" onclick={() => { close(); createDeployTarget = false; deployOpen = true; }}>{t('deploy.title')}</MenuItem>
			{/snippet}
		</Popover>
	</div>
{/snippet}

<div class={display.view === 'board' || graphOpen || tab !== 'tasks' ? '' : 'mx-auto max-w-3xl'}>
	<header class="mb-4">
		<div class="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
			<div class="min-w-0 flex-1 basis-64">
				<!-- The line keeps its height while the cards load; appearing later would push the page down. -->
				<p class="text-text-2 flex min-h-5 flex-wrap items-center gap-x-2 text-sm" data-testid="project-summary">
					{#if done}<span>{done}</span>{/if}
					{#if done && waiting}<span aria-hidden="true">·</span>{/if}
					{#if waiting}<Status state="waiting" plain>{waiting}</Status>{/if}
				</p>
				<h2 class="text-[2rem] leading-[1.1] font-light tracking-[-0.035em] [overflow-wrap:anywhere] sm:text-[2.625rem]" data-testid="task-heading">
					{#if editingTitle}
						<Input
							class="h-auto rounded-lg px-2 py-0.5 text-[28px] font-light sm:text-[36px]"
							aria-label={t('project.title')}
							bind:value={titleDraft}
							autofocus
							onkeydown={(e: KeyboardEvent) => {
								if (e.key === 'Enter') saveTitle();
								else if (e.key === 'Escape') editingTitle = false;
							}}
							onblur={saveTitle}
						/>
					{:else}
						<Button variant="link" class="text-foreground block h-auto max-w-full p-0 text-left text-[length:inherit] leading-[1.1] font-light tracking-[-0.035em] whitespace-normal [overflow-wrap:anywhere] hover:no-underline disabled:not-aria-busy:opacity-100 disabled:pointer-events-auto" title={canEditProject ? t('project.renameHint') : needText('editProject')} disabled={!canEditProject} onclick={startTitle}>{project.name}</Button>
					{/if}
				</h2>
			</div>
		</div>
		<Textarea
			{@attach (el: HTMLTextAreaElement) => {
				descEl = el;
				// The lines change with the width (phone, rotation, assistant column) and once the font has loaded.
				const observer = new ResizeObserver(() => fitHeight(el));
				observer.observe(el);
				// A project painted from the last view can be on screen before its font is even asked for (card 2ECC9F8C).
				void document.fonts.ready.then(() => fitHeight(el));
				const refit = () => fitHeight(el);
				document.fonts.addEventListener('loadingdone', refit);
				return () => {
					observer.disconnect();
					document.fonts.removeEventListener('loadingdone', refit);
				};
			}}
			rows={1}
			class="field-sizing-content bg-transparent! shadow-none! border-0 rounded-none mt-1 min-h-0 max-w-3xl resize-none px-0 py-0.5 text-[15px] hover:border-transparent"
			placeholder={t('tasks.descriptionPlaceholder')}
			aria-label={t('project.description')}
			data-testid="project-description"
			maxlength={10000}
			readonly={!canEditProject}
			title={canEditProject ? undefined : needText('editProject')}
			bind:value={descDraft}
			onfocus={() => (descFocused = true)}
			onblur={saveDescription}
		/>
		<div class="mt-2 flex flex-wrap items-center gap-2" data-testid="project-access">
			<ShareButton {project} onshare={onshare} />
			<RoleChip {project} />
			<ProjectNotifyButton projectID={project.id} name={project.name} />
		</div>
	</header>

	{#if !canEditTasks}
		<div class="surface-well mb-4 flex max-w-3xl items-start gap-2 rounded-xl p-3 text-sm" data-testid="access-banner">
			<Eye class="text-muted-foreground mt-0.5 size-4 shrink-0" aria-hidden="true" />
			<p>
				{t('access.banner', { role: t(`sharing.role.${role}` as MessageKey), help: t(`access.roleHelp.${role}` as MessageKey) })}
				{t('access.bannerShare')}
			</p>
		</div>
	{/if}

	{#if routeApplied}
	<div class="mb-4 flex flex-wrap items-center justify-between gap-3">
	<div class="surface-well flex w-full gap-1 rounded-2xl p-[5px] sm:w-fit" role="tablist" aria-label={t('cc.projectTabs')} data-testid="project-tabs">
		{#each tabs as id (id)}
			<Button
				variant={tab === id ? 'secondary' : 'ghost'}
				role="tab"
				aria-selected={tab === id}
				data-testid="project-tab-{id}"
				class={['h-[38px] min-w-0 flex-auto px-2 sm:flex-none sm:px-4', tab !== id && 'text-text-2 font-medium']}
				onclick={() => selectTab(id)}
			>
				{t(id === 'tasks' ? 'cc.tab.tasks' : id === 'overview' ? 'cc.tab.overview' : id === 'chat' ? 'chat.tab' : 'cc.tab.deploy')}
				{#if id === 'chat'}<NewMark class="ml-1.5" count={workspace.chatUnreadOf(project.id)} testid="project-chat-tab-new" />{/if}
			</Button>
		{/each}
	</div>
		<!-- Belongs to the "Aufgaben" tab, so it follows the tabs. -->
		{#if tab === 'tasks'}
			<div data-testid="view-switch">
				<Segmented options={viewOptions} value={graphOpen ? 'graph' : display.view} label={t('display.view')} onchange={setView} />
			</div>
		{/if}
	</div>
	{/if}

	{#if cardsFailed && tab === 'tasks'}
		<div class="text-muted-foreground mb-3 flex flex-wrap items-center gap-2 text-sm" role="status" data-testid="cards-failed">
			<span>{t('project.cardsFailed')}</span>
			<Button variant="outline" size="sm" onclick={() => void loadCards()}>{t('common.retry')}</Button>
		</div>
	{/if}

	{#key `${tab === 'deploy' ? 'deploy' : tab === 'chat' ? 'chat' : management && tab === 'overview' ? 'overview' : graphOpen ? 'graph' : display.view}`}
	<div class="motion-view" data-testid="project-content">
	{#if tab === 'chat'}
			<ProjectChat {project} {thread} />
		{:else if tab === 'deploy'}
		{#await import('./deploy/DeployTab.svelte') then m}<m.default targets={deployTargets} projectName={project.name} targetsFailed={deployTargetsFailed} onretry={loadDeployTargets} bind:historyTarget={deployHistoryTarget} focusPlan={deployPlan?.plan} startTarget={deployPlan?.target} onmanage={() => { createDeployTarget = deployTargets?.length === 0; deployOpen = true; }} canEdit={can(role, 'editTask')} canDeploy={can(role, 'deploy')} canManage={canEditProject} />{/await}
	{:else if management && tab === 'overview'}
		<CommandCenter projectID={project.id} />
	{:else if graphOpen}
		<TaskGraph {project} />
	{:else if display.view === 'board'}
		{#if board}
			<ProjectBoard {project} {board} {tasks} {cards} {onlyMine} {added} oncreated={keepVisible} {labelsByTask} showDone={display.showDone} {reload} onopen={(task, siblings) => cardDetail.open({ type: 'task', id: task.id }, (siblings ?? [task]).map((x) => ({ type: 'task' as const, id: x.id })))} />
		{:else}
			{#if !loadFailed}<CardSkeleton variant="board" />{/if}
		{/if}
	{:else}
		<TaskPanel {project} tasks={listTasks} {board} {display} {loaded} failed={loadFailed} {reload} oncreated={keepVisible} emptyTitle={onlyMine ? t('assign.emptyMine') : undefined} />
	{/if}
	</div>
	{/key}
</div>

<Dialog bind:open={pipelineOpen} title={t('pipeline.settings.title')} class="max-w-2xl" testid="pipeline-settings-dialog">
	<ProjectPipelineSettings {project} />
</Dialog>
<Dialog bind:open={deployOpen} title={t('deploy.title')} class="max-w-2xl" testid="deploy-targets-dialog">
	{#if deployOpen}
		{#await import('./deploy/DeployTargets.svelte') then m}<m.default {project} startCreate={createDeployTarget} onhistory={(target) => { deployHistoryTarget = target; tab = 'deploy'; deployOpen = false; }} />{/await}
	{/if}
</Dialog>
<Dialog bind:open={groupsOpen} title={t('projectGroups.ofProject')} testid="project-groups-dialog">
	{#if groupsOpen}<ProjectGroupsDialog projectID={project.id} onclose={() => (groupsOpen = false)} />{/if}
</Dialog>
<Dialog bind:open={colorOpen} title={t('project.colorTitle')} testid="project-color-dialog">
	<div class="flex flex-wrap gap-2" role="group" aria-label={t('project.colorTitle')}>
		{#each PROJECT_COLORS as c, i (c)}
			<Button
				variant="outline"
				size="icon"
				class={['rounded-full border-2', project.color?.toUpperCase() === c ? 'border-foreground' : 'border-transparent']}
				style="background: {c}"
				aria-label={t('project.colorPick', { name: t(`project.color.${i}` as MessageKey) })}
				aria-pressed={project.color?.toUpperCase() === c}
				data-testid="color-swatch"
				onclick={() => { setColor(c); colorOpen = false; }}
			/>
		{/each}
		<Button variant="outline" data-testid="color-auto" aria-pressed={!project.color} onclick={() => { setColor(''); colorOpen = false; }}>{t('project.colorAuto')}</Button>
	</div>
</Dialog>
{#if management}
	<Dialog bind:open={milestonesOpen} title={t('view.milestones')} class="max-w-2xl">
		<MilestonesPanel {project} />
	</Dialog>
{/if}

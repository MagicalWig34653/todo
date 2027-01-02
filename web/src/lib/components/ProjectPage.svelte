<script lang="ts">
	import { LockNote } from '#lib/components/ui/lock-note/index.js';
	import { needSentence, whoSentence } from '#lib/lockSentences.js';
	import LoadFailed from './app/LoadFailed.svelte';
	import { Card } from '#lib/components/ui/card/index.js';
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	import { onDestroy, onMount, untrack } from 'svelte';
	import { sameList, startLiveRefresh } from '#lib/liveRefresh.js';
	import { forgetView, rememberView, seenView, viewStamp } from '#lib/viewCache.js';
	import { api, ApiError, type BoardResponse, type CommandCard, type Project, type ProjectMode, type Task } from '#lib/api.js';
	import type { DeployTarget } from '#lib/deploy.js';
	import { type Display, type Grouping, type Sort } from '#lib/listLogic.js';
	import { PROJECT_COLORS } from '#lib/boardLogic.js';
	import { hiddenDone, loadProject } from '#lib/projectLoad.js';
	import { can, missingRole, roleOf } from '#lib/access.js';
	import RoleChip from './RoleChip.svelte';
	import ProjectNotifyDialog from './ProjectNotifyDialog.svelte';
	import ShareItem from './ShareItem.svelte';
	import { sideAssistant } from '#lib/sideAssistant.svelte.js';
	import { t, type MessageKey } from '#lib/i18n/index.js';
	import { attempt, attemptLoad, notice } from '#lib/notice.svelte.js';
	import type { ProjectSub } from '#lib/routing.js';
	import { initialProjectTab, rememberProjectTab, type ProjectTab } from '#lib/projectTabs.js';
	import { showProject } from '#lib/taskChanges.js';
	import { ui } from '#lib/ui.svelte.js';
	import { workspace } from '#lib/workspace.svelte.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { doneSummary, fitViews, waitingForYou } from '#lib/projectHead.js';
	import { Checkbox } from '#lib/components/ui/checkbox/index.js';
	import { Select } from '#lib/components/ui/select/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Textarea } from '#lib/components/ui/textarea/index.js';
	import { Segmented } from '#lib/components/ui/segmented/index.js';
	import { Swatch } from '#lib/components/ui/swatch/index.js';
	import { MAX_LIST_LIMIT } from '#lib/assignment.js';
	import { cardDetail } from '#lib/cardDetail.svelte.js';
	import { mineOnly } from '#lib/assignment.js';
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
	import UnsentText from './UnsentText.svelte';
	import TaskPanel from './TaskPanel.svelte';
	import Bell from '@lucide/svelte/icons/bell';
	import Columns3 from '@lucide/svelte/icons/columns-3';
	import Ellipsis from '@lucide/svelte/icons/ellipsis';
	import Eye from '@lucide/svelte/icons/eye';
	import Flag from '@lucide/svelte/icons/flag';
	import Folder from '@lucide/svelte/icons/folder';
	import Gauge from '@lucide/svelte/icons/gauge';
	import MessageSquare from '@lucide/svelte/icons/message-square';
	import Palette from '@lucide/svelte/icons/palette';
	import Pencil from '@lucide/svelte/icons/pencil';
	import Rocket from '@lucide/svelte/icons/rocket';
	import Server from '@lucide/svelte/icons/server';
	import SlidersHorizontal from '@lucide/svelte/icons/sliders-horizontal';
	import Star from '@lucide/svelte/icons/star';
	import Text from '@lucide/svelte/icons/text-align-start';
	import Workflow from '@lucide/svelte/icons/workflow';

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
		if (next !== 'deploy') deployHistoryTarget = '';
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
	const needText = (action: 'addTask' | 'editProject') => needSentence(project, missingRole(role, action) ?? 'manage');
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
	/** Whether the project had a target at the last visit, so the switch is complete before the targets are read again. */
	const hasTargetKey = (id: string) => `deploy-targets:${id}`;
	async function loadDeployTargets() {
		const id = project.id;
		const stamp = viewStamp();
		try {
			const items = await api.listDeployTargets(id);
			rememberView(hasTargetKey(id), items.length > 0, stamp);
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

	// ---- data -------------------------------------------------------------------------------------------------
	/** As read from the server; `tasks` and `board` show the changes of this tab over it (`instant`). */
	let readTasks = $state.raw<Task[]>([]);
	let readBoard = $state.raw<BoardResponse | null>(null);
	const shown = $derived(showProject(readTasks, readBoard));
	const tasks = $derived(shown.tasks);
	const board = $derived(shown.board);
	const labelsByTask = $derived(Object.fromEntries(readTasks.filter((x) => x.labels?.length).map((x) => [x.id, x.labels!])));
	let loaded = $state(false);
	/** The first load failed: no placeholder any more (the notice says what happened); a retry clears it. */
	let loadFailed = $state(false);
	let seq = 0;
	/** Every finished card was asked for (button, or filter "Meine"); otherwise only the last ones travel. */
	let allDoneFor = '';
	async function loadAll() {
		allDoneFor = project.id;
		try {
			await reload();
		} catch (e) {
			allDoneFor = '';
			throw e;
		}
	}

	/** An answer overtaken by a newer read waits for that one: whoever reloads can rely on the page being fresh. */
	let newest: Promise<void> = Promise.resolve();
	const reload = (): Promise<void> => (newest = readProject());
	async function readProject() {
		const my = ++seq;
		const id = project.id;
		const stamp = viewStamp();
		let ts: Task[], b: BoardResponse;
		try {
			[ts, b] = await loadProject(id, allDoneFor === id);
		} catch (e) {
			// Access is gone: what was kept from the last visit must not stay on screen.
			if (my === seq && e instanceof ApiError && (e.status === 403 || e.status === 404)) {
				forgetView(`project:${id}`);
				readTasks = [];
				readBoard = null;
				loaded = false;
			}
			throw e;
		}
		if (my !== seq) return newest;
		readTasks = ts;
		readBoard = b;
		loaded = true;
		keep(id, stamp);
	}
	type Kept = { tasks: Task[]; board: BoardResponse };
	const keep = (id: string, stamp: number) => {
		if (readBoard) rememberView(`project:${id}`, { tasks: readTasks, board: readBoard } satisfies Kept, stamp);
	};

	/** Live refresh: refetch silently and replace only what changed (no label reload, no flicker, scroll position stays). */
	async function refreshQuiet() {
		if (!loaded) return;
		const my = seq;
		const id = project.id;
		const was = readTasks;
		const stamp = viewStamp();
		const [ts, b] = await loadProject(id, allDoneFor === id);
		if (my !== seq || id !== project.id || readTasks !== was) return;
		if (!sameList(readTasks, ts)) readTasks = ts;
		if (JSON.stringify(readBoard) !== JSON.stringify(b)) readBoard = b;
		keep(id, stamp);
		if (tab === 'tasks') void loadCards();
	}
	onMount(() => startLiveRefresh(refreshQuiet, { guardEditing: true }));
	onMount(() => {
		workspace.openProject = reload;
		return () => {
			if (workspace.openProject === reload) workspace.openProject = null;
		};
	});
	$effect(() => {
		void projectKey;
		void ui.changeTick;
		// Also runs when data changed behind an open card: a reload must not remove the message of that action (card B48A82D3).
		// Untracked: `reload` reads the display prefs, and a re-read of the same prefs must not load the cards a second time.
		untrack(() => attemptLoad(reload)).then((ok) => (loadFailed = !ok && !loaded));
	});
	$effect(() => {
		// A different project: its own last answer if it was seen before (`viewCache`, card 0923C344), otherwise a clean state
		// (never the previous project's tasks). The load above replaces it.
		// Untracked: what the account dealt with is read on the way; a saved tap must not reset the page and its message.
		const seen = untrack(() => seenView<Kept>(`project:${projectKey}`));
		notice.clear();
		loaded = !!seen;
		loadFailed = false;
		readTasks = seen?.tasks ?? [];
		cards = {};
		cardsFailed = false;
		readBoard = seen?.board ?? null;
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
		// Own finished cards may be older than the ones that travelled.
		if (on) void attempt(loadAll);
	}
	const keepVisible = (id: string) => (added = new Set(added).add(id));
	const mineOffered = $derived(onlyMine || tasks.some((x) => !!x.assigneeID));
	/** The line above the name: how far the project is and what waits for the person. */
	const moreDone = $derived(hiddenDone(readBoard, readTasks));
	const done = $derived(loaded ? doneSummary(tasks, moreDone) : '');
	const waiting = $derived(waitingForYou(workspace.projectAttention.get(project.id), can(role, 'comment')));
	const chatNew = $derived(workspace.chatUnreadOf(project.id));
	const listTasks = $derived(onlyMine ? mineOnly(tasks, auth.user?.id, added) : tasks);

	// ---- progress, questions, reviews ----------------------------------------------------------------------------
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
		void readTasks;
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

	/**
	 * What the page shows. The switch in the head has board, list, overview (project management), chat and, with a deploy
	 * target, deploy; on the phone board, list and chat (card 021B3BA3). What is not in the switch is in the menu beside the
	 * name and joins the switch as long as it is open.
	 */
	type View = 'board' | 'list' | 'graph' | 'overview' | 'chat' | 'deploy';
	const VIEW_LABEL: Record<View, MessageKey> = { board: 'view.board', list: 'view.list', graph: 'graph.view', overview: 'cc.tab.overview', chat: 'chat.tab', deploy: 'cc.tab.deploy' };
	const VIEW_ICON = { graph: Workflow, overview: Gauge, chat: MessageSquare, deploy: Rocket };
	const shownView = $derived<View>(tab !== 'tasks' ? tab : graphOpen ? 'graph' : display.view === 'board' ? 'board' : 'list');
	// The overview's tabs carry the numbers of what waits; the head does not say them a second time (card 7A066404).
	const summary = $derived([done, shownView === 'overview' ? '' : waiting].filter(Boolean).join(' · '));
	/** `undefined` = not known yet (first visit of this project). */
	const hasTarget = $derived(deployTargets && !deployTargetsFailed ? deployTargets.length > 0 : (seenView<boolean>(hasTargetKey(projectKey)) ?? (deployTargetsFailed ? false : undefined)));
	/** Until that is known the switch keeps the place of deploy and is not drawn: it must not move under the pointer. */
	const switchPending = $derived(ui.wide && hasTarget === undefined && !loadFailed);
	const everyday = $derived<View[]>(
		ui.wide
			? ['board', 'list', ...(management ? (['overview'] as const) : []), 'chat', ...(hasTarget || switchPending ? (['deploy'] as const) : [])]
			: ['board', 'list', 'chat']
	);
	/** Width of the head; the widest label ("Überblick") with its padding sets the width of every segment (10 px for the well). */
	let headWidth = $state(0);
	const SEGMENT_WIDTH = 92;
	/** Larger browser text needs wider segments; the views that do not fit move into the menu. */
	const textScale = $derived(headWidth ? parseFloat(getComputedStyle(document.documentElement).fontSize) / 16 : 1);
	const room = $derived(ui.wide && headWidth ? Math.max(3, Math.floor((headWidth - 10) / (SEGMENT_WIDTH * textScale))) : Infinity);
	/** An opened view that joins the switch takes its desktop place, not the end (card 64F20CC2). */
	const VIEW_ORDER: View[] = ['board', 'list', 'overview', 'chat', 'deploy', 'graph'];
	const switchViews = $derived(fitViews(everyday, shownView, room).sort((a, b) => VIEW_ORDER.indexOf(a) - VIEW_ORDER.indexOf(b)));
	const menuViews = $derived((['graph', ...(management ? ['overview'] : []), 'chat', 'deploy'] as (keyof typeof VIEW_ICON)[]).filter((v) => !switchViews.includes(v)));
	function chooseView(next: View) {
		if (next === 'overview' || next === 'chat' || next === 'deploy') return selectTab(next);
		graphOpen = next === 'graph';
		selectTab('tasks');
		if (next !== 'graph') setDisplay({ view: next });
	}

	// ---- title and description --------------------------------------------------------------------------------
	let editingTitle = $state(false);
	let titleDraft = $state('');
	function startTitle() {
		titleDraft = project.name;
		editingTitle = true;
	}
	function saveTitle() {
		// Enter and Escape close the field, and closing it blurs it: only the first of the two counts.
		if (!editingTitle) return;
		const name = titleDraft.trim();
		editingTitle = false;
		if (!name || name === project.name) return;
		void workspace.changeProject(project.id, (p) => ({ ...p, name }), (now) => api.renameProject(now, name), { key: unsentTitle, value: name }, saidHere(project.id));
	}
	/** While this project is open the box with the kept text says it; otherwise the notice of the page does. */
	let gone = false;
	onDestroy(() => (gone = true));
	const saidHere = (id: string) => () => !gone && project.id === id;
	const unsentTitle = $derived(`project-name:${project.id}`);
	const unsentText = $derived(`project-text:${project.id}`);
	let descOpen = $state(false);
	let descDraft = $state('');
	function openDescription() {
		descDraft = project.description ?? '';
		descOpen = true;
	}
	function saveDescription(e: Event) {
		e.preventDefault();
		const text = descDraft.trim();
		if (text === (project.description ?? '').trim()) return void (descOpen = false);
		descOpen = false;
		void workspace.changeProject(project.id, (p) => ({ ...p, description: text }), (now) => api.updateProject(now, { description: text }), { key: unsentText, value: text }, saidHere(project.id));
	}
	const setColor = (color: string) => void workspace.changeProject(project.id, (p) => ({ ...p, color }), (now) => api.updateProject(now, { color }));

	// ---- dialogs ----------------------------------------------------------------------------------------------
	let milestonesOpen = $state(false);
	/** Pipeline settings of the project (card B926E7D8); route `/project/<id>/pipeline`. */
	let pipelineOpen = $state(false);
	/** Deploy targets and read-only sync view (card 354ADE12); route `/project/<id>/deploy`. */
	let deployOpen = $state(false);
	let colorOpen = $state(false);
	let groupsOpen = $state(false);
	let displayOpen = $state(false);
	let notifyDialog = $state<ReturnType<typeof ProjectNotifyDialog>>();
	let notifyText = $state('…');
	let boardRef = $state<ReturnType<typeof ProjectBoard>>();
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
</script>

{#snippet viewMark(view: View)}
	{#if view === 'chat'}<NewMark class="ml-1" count={chatNew} testid="project-chat-tab-new" compact />{/if}
{/snippet}

{#snippet projectMenu(close: () => void)}
	{@const then = (fn: () => void) => () => { close(); fn(); }}
	{@const manage = canEditProject ? undefined : needText('editProject')}
	{#if !ui.wide}
		{#if summary}<p class="text-muted-foreground px-2.5 pt-1 pb-2 text-xs" data-testid="project-menu-summary">{summary}</p>{/if}
	{/if}
	<div role="group" aria-label={t('nav.views')}>
		{#each menuViews as v (v)}
			{@const Icon = VIEW_ICON[v]}
			<MenuItem testid="project-tab-{v}" active={shownView === v} onclick={then(() => chooseView(v))}>
				<Icon class="size-4" aria-hidden="true" />{t(VIEW_LABEL[v])}
				{#if v === 'chat'}<NewMark class="ml-auto" count={chatNew} testid="project-chat-tab-new" />{/if}
			</MenuItem>
		{/each}
	</div>
	<div class="my-1 border-t"></div>
	<MenuItem testid="display-menu" onclick={then(() => (displayOpen = true))}>
		<SlidersHorizontal class="size-4" aria-hidden="true" />{t('display.title')}
		{#if onlyMine && !graphOpen}<span class="bg-muted text-foreground ml-auto rounded-tag px-1.5 text-xs" data-testid="filter-mine-on">{t('assign.mine')}</span>{/if}
	</MenuItem>
	{#if shownView === 'board'}
		<MenuItem testid="add-column" disabled={!canEditTasks} title={canEditTasks ? undefined : needText('addTask')} onclick={then(() => boardRef?.addColumnHere())}><Columns3 class="size-4" aria-hidden="true" />{t('board.addColumn')}</MenuItem>
	{/if}
	<div class="my-1 border-t"></div>
	<ShareItem {project} onshare={then(() => onshare(project))} />
	<MenuItem testid="project-notify-open" onclick={then(() => notifyDialog?.show())}><Bell class="size-4" aria-hidden="true" />{t('pnotify.button', { label: notifyText })}</MenuItem>
	<MenuItem testid="project-description-open" onclick={then(openDescription)}><Text class="size-4" aria-hidden="true" />{t('card.description')}</MenuItem>
	<div class="my-1 border-t"></div>
	<MenuItem onclick={then(() => void workspace.toggleFavorite(project.id))}><Star class="size-4" aria-hidden="true" />{fav ? t('projects.unfavorite') : t('projects.favorite')}</MenuItem>
	{#if manage}<LockNote class="px-2.5 py-1.5" sentence={manage} testid="project-menu-lock" />{/if}
	<MenuItem disabled={!canEditProject} title={manage} onclick={then(startTitle)}><Pencil class="size-4" aria-hidden="true" />{t('common.rename')}</MenuItem>
	<MenuItem testid="project-color-open" disabled={!canEditProject} title={manage} onclick={then(() => (colorOpen = true))}><Palette class="size-4" aria-hidden="true" />{t('project.color')}</MenuItem>
	{#if management}
		<MenuItem testid="milestones-open" onclick={then(() => (milestonesOpen = true))}><Flag class="size-4" aria-hidden="true" />{t('view.milestones')}</MenuItem>
	{/if}
	<MenuItem testid="project-groups-open" onclick={then(() => (groupsOpen = true))}><Folder class="size-4" aria-hidden="true" />{t('projectGroups.ofProject')}</MenuItem>
	<MenuItem testid="pipeline-settings-open" onclick={then(() => (pipelineOpen = true))}><Workflow class="size-4" aria-hidden="true" />{t('pipeline.settings.title')}</MenuItem>
	<MenuItem testid="deploy-targets-open" onclick={then(() => { createDeployTarget = false; deployOpen = true; })}><Server class="size-4" aria-hidden="true" />{t('deploy.title')}</MenuItem>
	<div class="px-2.5 pt-2 pb-1"><RoleChip {project} /></div>
{/snippet}

<!-- The board fills the window (its columns scroll); every other view is as long as its content. -->
<div class="flex min-h-0 flex-1 flex-col" data-fill={shownView === 'board' ? '' : undefined}>
	<header bind:clientWidth={headWidth} data-testid="project-page-head" class="mb-2 menu:mb-3.5 flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
		<!-- Its own width first: the switch moves below the name before the name breaks. -->
		<div class="min-w-0 flex-auto">
			{#if trail.length || ui.wide}
				{@const parent = trail[trail.length - 1]}
				<!-- The line keeps its height while the cards load; appearing later would push the page down. -->
				<p class="text-text-2 flex min-h-[1.125rem] flex-wrap items-center gap-x-2 text-[0.8125rem] leading-[1.125rem] font-medium">
					{#if parent}
						<Button variant="link" size="xs" class="text-text-2 hit-area h-[1.125rem] min-w-0 shrink border-0 px-0 text-[0.8125rem] font-medium" aria-label={t('project.toParent', { name: parent.name })} data-testid="project-parent" onclick={() => onselect(parent.id)}>
							<ChevronLeft class="size-4" aria-hidden="true" /><span class="truncate">{parent.name}</span>
						</Button>
					{/if}
					{#if ui.wide}<span data-testid="project-summary">{summary}</span>{/if}
				</p>
			{/if}
			<div class="flex items-center gap-1.5 menu:my-[3px]">
				<!-- On a narrow phone and beside the assistant the name takes a smaller size before it breaks into two lines. -->
				<h2 class={['min-w-0 text-[clamp(1.75rem,min(9.95vw,14vw_-_1rem),2.5rem)] leading-[1.08] font-light tracking-[-0.035em] [overflow-wrap:anywhere] menu:text-[2.625rem] menu:leading-[1.1] menu:max-[64rem]:text-[2.25rem]', sideAssistant.open && 'menu:max-[100rem]:text-[2rem]']} data-testid="task-heading">
					{#if editingTitle}
						<Input
							class="h-auto rounded-lg px-2 py-0.5 text-[1.75rem] font-light sm:text-[2.25rem]"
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
						<Button variant="link" class="text-foreground block h-auto max-w-full border-0 p-0 text-left text-[length:inherit] leading-[inherit] font-light tracking-[-0.035em] whitespace-normal [overflow-wrap:anywhere] hover:no-underline disabled:not-aria-busy:opacity-100 disabled:pointer-events-auto" title={canEditProject ? t('project.renameHint') : needText('editProject')} disabled={!canEditProject} onclick={startTitle}>{project.name}</Button>
					{/if}
				</h2>
				<Popover
					label={t('project.more')}
					testid="project-more"
					class="hit-area tactile-flat text-text-2 hover:bg-accent hover:text-foreground relative inline-flex size-8 shrink-0 items-center justify-center rounded-lg"
					panelClass="w-72"
				>
					{#snippet trigger()}
						<Ellipsis class="size-5" aria-hidden="true" />
						{#if chatNew > 0 && menuViews.includes('chat')}<span class="bg-signal absolute top-0.5 right-0.5 size-2.5 rounded-full" title={t('chat.tab')} data-testid="project-more-dot"></span>{/if}
					{/snippet}
					{#snippet children(close)}{@render projectMenu(close)}{/snippet}
				</Popover>
			</div>
		</div>
		<div class="flex max-w-full items-center gap-3 max-menu:w-full">
			{#if routeApplied}
				<div class={['max-menu:flex-1', switchPending && 'invisible']} data-testid="view-switch">
					<Segmented class="max-menu:w-full max-[26rem]:[&_button]:px-1" label={t('display.view')} value={shownView} options={switchViews.map((v) => ({ value: v, label: t(VIEW_LABEL[v]) }))} extra={viewMark} onchange={chooseView} />
				</div>
			{/if}
		</div>
	</header>

	{#if !canEditTasks}
		<Card class="mb-3.5 flex max-w-3xl items-start gap-2 p-3 text-sm" data-testid="access-banner">
			<Eye class="text-muted-foreground mt-0.5 size-4 shrink-0" aria-hidden="true" />
			<p>
				{t('access.banner', { role: t(`sharing.role.${role}` as MessageKey), help: t(`access.roleHelp.${role}` as MessageKey) })}
				{whoSentence('access.bannerShare', project)}
			</p>
		</Card>
	{/if}

	<!-- Over the page, above the dock: a refused name or description must not push the list away from under the finger. -->
	<div class="fixed inset-x-4 bottom-[calc(6rem+var(--tabbar-extra)+var(--safe-bottom))] z-30 mx-auto flex max-h-[50dvh] max-w-lg flex-col gap-2 overflow-y-auto empty:hidden menu:bottom-4 [&>*]:shrink-0 [&>*]:shadow-md">
		<UnsentText name={unsentTitle} reasons onrestore={(text) => { titleDraft = text; editingTitle = true; }} />
		<UnsentText name={unsentText} reasons onrestore={(text) => { descDraft = text; descOpen = true; }} />
	</div>
	{#if cardsFailed && tab === 'tasks'}
		<LoadFailed text={t('project.cardsFailed')} onretry={loadCards} testid="cards-failed" class="mb-3" />
	{/if}

	{#if loadFailed}
		<LoadFailed text={t('common.loadFailed')} onretry={async () => { loadFailed = false; loadFailed = !(await attemptLoad(reload)) && !loaded; }} testid="project-failed" class="mb-3" />
	{/if}

	{#key `${tab === 'deploy' ? 'deploy' : tab === 'chat' ? 'chat' : management && tab === 'overview' ? 'overview' : graphOpen ? 'graph' : display.view}`}
	<div class={['motion-view', shownView === 'board' && 'flex min-h-0 flex-1 flex-col', shownView === 'list' && 'w-full max-w-4xl']} data-testid="project-content">
	{#if tab === 'chat'}
			<ProjectChat {project} {thread} />
		{:else if tab === 'deploy'}
		{#await import('./deploy/DeployTab.svelte') then m}<m.default targets={deployTargets} projectName={project.name} targetsFailed={deployTargetsFailed} {project} onretry={loadDeployTargets} bind:historyTarget={deployHistoryTarget} focusPlan={deployPlan?.plan} startTarget={deployPlan?.target} onmanage={() => { createDeployTarget = deployTargets?.length === 0; deployOpen = true; }} canEdit={can(role, 'editTask')} canDeploy={can(role, 'deploy')} canManage={canEditProject} />{/await}
	{:else if management && tab === 'overview'}
		<CommandCenter projectID={project.id} />
	{:else if graphOpen}
		<TaskGraph {project} />
	{:else if display.view === 'board'}
		{#if board}
			<ProjectBoard bind:this={boardRef} {project} {board} {tasks} {cards} {onlyMine} {added} oncreated={keepVisible} {labelsByTask} showDone={display.showDone} {reload} {loadAll} onopen={(task, siblings) => cardDetail.open({ type: 'task', id: task.id }, (siblings ?? [task]).map((x) => ({ type: 'task' as const, id: x.id })))} />
		{:else}
			{#if !loadFailed}<CardSkeleton variant="board" />{/if}
		{/if}
	{:else}
		<TaskPanel {project} tasks={listTasks} {board} {display} {loaded} failed={loadFailed} {reload} {loadAll} moreDone={display.showDone && !onlyMine ? moreDone : 0} oncreated={keepVisible} emptyTitle={onlyMine ? t('assign.emptyMine') : undefined} />
	{/if}
	</div>
	{/key}
</div>

<ProjectNotifyDialog bind:this={notifyDialog} bind:text={notifyText} projectID={project.id} name={project.name} />
<Dialog bind:open={displayOpen} title={t('display.title')} testid="display-dialog">
	<div class="flex flex-col gap-4 text-sm">
		<div data-testid="mode-switch">
			<p class="mb-1.5 font-medium">{t('mode.title')}</p>
			<Segmented
				class="w-full"
				label={t('mode.title')}
				value={mode}
				options={[{ value: 'classic', label: t('mode.classic'), testid: 'mode-classic' }, { value: 'management', label: t('mode.management'), testid: 'mode-management' }]}
				onchange={(next: ProjectMode) => setMode(next)}
			/>
			<p class="text-muted-foreground mt-2 text-xs" data-testid="mode-hint">{t(mode === 'classic' ? 'mode.classic.hint' : 'mode.management.hint')}</p>
			{#if subprojects && subprojects.length > 0}
				<Button variant="outline" size="sm" class="mt-2 h-auto min-h-9 text-left whitespace-normal" data-testid="mode-apply-sub" onclick={applyModeToSubprojects}>
					{t('mode.applySub', { count: subprojects.length })}
				</Button>
			{/if}
		</div>
		{#if display.view === 'list'}
			<label class="flex flex-col gap-1.5 font-medium">
				{t('display.sort')}
				<Select value={display.sort} onchange={(e) => setDisplay({ sort: e.currentTarget.value as Sort })}>
					<option value="manual">{t('display.sort.manual')}</option>
					<option value="title">{t('display.sort.title')}</option>
					<option value="due">{t('display.sort.due')}</option>
					<option value="priority">{t('display.sort.priority')}</option>
				</Select>
			</label>
			<label class="flex flex-col gap-1.5 font-medium">
				{t('display.group')}
				<Select value={display.grouping} onchange={(e) => setDisplay({ grouping: e.currentTarget.value as Grouping })}>
					<option value="none">{t('display.group.none')}</option>
					<option value="column">{t('display.group.column')}</option>
					<option value="priority">{t('display.group.priority')}</option>
					<option value="due">{t('display.group.due')}</option>
				</Select>
			</label>
		{/if}
		{#if mineOffered && !graphOpen}
			<label class="flex min-h-9 items-center gap-2">
				<Checkbox checked={onlyMine} onchange={(e) => { setOnlyMine(e.currentTarget.checked); tab = 'tasks'; }} data-testid="filter-mine" />
				{t('assign.mine')}
			</label>
		{/if}
		<label class="flex min-h-9 items-center gap-2">
			<Checkbox checked={display.showDone} onchange={(e) => setDisplay({ showDone: e.currentTarget.checked })} data-testid="show-done" />
			{t('display.showDone')}
		</label>
	</div>
</Dialog>
<Dialog bind:open={descOpen} title={t('card.description')} testid="project-description-dialog">
	<form class="flex flex-col gap-3" onsubmit={saveDescription}>
		<Textarea class="min-h-32" bind:value={descDraft} readonly={!canEditProject} title={canEditProject ? undefined : needText('editProject')} aria-label={t('card.description')} placeholder={t('project.descriptionPlaceholder')} data-testid="project-description" />
		{#if canEditProject}
			<div class="flex justify-end gap-2">
				<Button type="button" variant="ghost" onclick={() => (descOpen = false)}>{t('common.cancel')}</Button>
				<Button type="submit" data-testid="project-description-save">{t('common.save')}</Button>
			</div>
		{:else}
			<p class="text-muted-foreground text-xs">{needText('editProject')}</p>
		{/if}
	</form>
</Dialog>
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
			<Swatch
				color={c}
				selected={project.color?.toUpperCase() === c}
				aria-label={t('project.colorPick', { name: t(`project.color.${i}` as MessageKey) })}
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

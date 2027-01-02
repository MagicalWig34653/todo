<script lang="ts">
	import { ownsMachines } from '#lib/ownMachines.svelte.js';
	import { Message } from '#lib/components/ui/message/index.js';
	import { PRELOAD_PAUSE_MS, preloadPages } from '#lib/pagePreload.js';
	import { onDestroy, onMount } from 'svelte';
	import { api, type Project } from '#lib/api.js';
	import { t } from '#lib/i18n/index.js';
	import { auth } from '#lib/auth.svelte.js';
	import { liveRefresh } from '#lib/liveRefresh.js';
	import { overviewFilters } from '#lib/overviewFilters.svelte.js';
	import { cardDetail } from '#lib/cardDetail.svelte.js';
	import { attempt, notice } from '#lib/notice.svelte.js';
	import { buildPath, parseRoute, ROUTE_TITLES, type ProjectSub, type Route, type RouteView } from '#lib/routing.js';
	import { AREA_START } from '#lib/areas.js';
	import { rememberRecent } from '#lib/recentProjects.js';
	import { ui } from '#lib/ui.svelte.js';
	import { workspace } from '#lib/workspace.svelte.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import Dialog from './app/Dialog.svelte';
	import EmptyState from './app/EmptyState.svelte';
	import Sidebar from './Sidebar.svelte';
	import TasksView from './TasksView.svelte';
	import QuickAdd from './QuickAdd.svelte';
	import ProjectPage from './ProjectPage.svelte';
	import DashboardView from './dashboard/DashboardView.svelte';
	import ForYouView from './ForYouView.svelte';
	import CardDetailDialog from './card/CardDetailDialog.svelte';
	import ReviewUndoToast from './overview/ReviewUndoToast.svelte';
	import ShortcutList from './help/ShortcutList.svelte';
	import FolderOpen from '@lucide/svelte/icons/folder-open';
	import AssistantPanel from './assistant/AssistantPanel.svelte';
	import { sideAssistant } from '#lib/sideAssistant.svelte.js';
	import { innerWidth } from 'svelte/reactivity/window';
	import { sidebarFit } from '#lib/sidebarWidth.js';
	import PhoneDock from './PhoneDock.svelte';
	import PhoneEntryHost from './PhoneEntryHost.svelte';

	// Start on the view named by the URL: mounting "Für dich" first (and fetching its feed) just to replace it was wasted work.
	const initialRoute = parseRoute(location.pathname, location.search, location.hash);
	let view = $state<RouteView | 'notfound'>(initialRoute.view);
	let routeSub = $state<ProjectSub | undefined>(initialRoute.sub);
	/** `?thread=` of `/project/<id>/chat`: the conversation the chat tab opens with. */
	let routeThread = $state<string | undefined>(initialRoute.thread);
	/** `?plan=` of `/project/<id>/deploy` (card 6F74579B). */
	let routeDeployPlan = $state<Route['deployPlan']>(initialRoute.deployPlan);
	let routeArea = $state<string | undefined>(initialRoute.area);
	let routeTimeline = $state<string | undefined>(initialRoute.timeline);
	let projectVisit = $state(0);
	let selectedID = $state<string | null>(initialRoute.view === 'project' ? (initialRoute.projectID ?? null) : null);
	let searchInitial = $state<{ labelID?: string; filterID?: string; q?: string }>({});
	let searchKey = $state(0);
	let shareProject = $state<Project | null>(null);
	let shareOpen = $state(false);
	let shortcutsOpen = $state(false);

	const selected = $derived(workspace.projects.find((p) => p.id === selectedID) ?? null);
	/** Ancestors of the selected project, outermost first, for the breadcrumb. */
	const trail = $derived.by(() => {
		const out: { id: string; name: string }[] = [];
		let p = selected;
		while (p?.parentID) {
			p = workspace.projects.find((x) => x.id === p!.parentID) ?? null;
			if (p) out.unshift({ id: p.id, name: p.name });
		}
		return out;
	});

	function applyRoute(r: Route) {
		view = r.view;
		selectedID = r.view === 'project' ? (r.projectID ?? null) : selectedID;
		routeSub = r.sub;
		routeThread = r.thread;
		routeDeployPlan = r.deployPlan;
		routeArea = r.area;
		routeTimeline = r.timeline;
		cardDetail.apply(r.card, r.cardInvalid, r.cardTab);
		overviewFilters.fromRoute(r);
		if (r.view === 'search') {
			searchInitial = { labelID: r.labelID, filterID: r.filterID };
			searchKey++;
		}
	}
	const currentRoute = (): Route => ({
		view: view === 'notfound' ? 'forYou' : view,
		projectID: view === 'project' ? (selectedID ?? undefined) : undefined,
		sub: view === 'project' ? routeSub : undefined,
		thread: view === 'project' && routeSub === 'chat' ? routeThread : undefined,
		deployPlan: view === 'project' && routeSub === 'deploy' ? routeDeployPlan : undefined,
		overviewFilter: view === 'project' && routeSub === 'overview' ? overviewFilters.query(selectedID) : undefined,
		card: cardDetail.ref ?? undefined,
		cardTab: cardDetail.ref ? cardDetail.tab : undefined,
		area: view === 'account' ? routeArea : undefined,
		timeline: view === 'timeline' ? routeTimeline : undefined,
		labelID: view === 'search' ? searchInitial.labelID : undefined,
		filterID: view === 'search' ? searchInitial.filterID : undefined
	});
	/** push = new history entry (navigation); replace = state change within the same view. */
	function syncUrl(push: boolean) {
		if (push) cardDetail.leave();
		const path = buildPath(currentRoute());
		if (path === location.pathname + location.search + location.hash) return;
		if (push) history.pushState(null, '', path);
		else history.replaceState(null, '', path);
	}
	/** Called by the project page when its tab or layout changes. */
	function projectRoute(sub: ProjectSub | undefined) {
		if (sub !== 'deploy') routeDeployPlan = undefined;
		routeSub = sub;
		syncUrl(false);
	}
	$effect(() => {
		const name = view === 'project' ? (selected?.name ?? ROUTE_TITLES.project) : view === 'machines' && ownsMachines() !== true ? t('running.title') : ROUTE_TITLES[view];
		document.title = `${name} · Todolino`;
	});
	// "Zuletzt" in the area "Projekte": every project shown counts, also one reached by link or history.
	$effect(() => {
		if (view === 'project' && selected) rememberRecent(selected.id);
	});

	// Phone: the line "Zahlen nicht aktuell" above the tabs (44 px + border) also moves the page end, the undo notice and the
	// review bar up, so nothing hides behind it (acceptance round 4). The notice lives outside this tree, hence the root.
	$effect(() => {
		document.documentElement.style.setProperty('--tabbar-extra', workspace.attentionStale ? 'calc(var(--dock-extra) + 2.75rem + 1px)' : 'var(--dock-extra)');
		return () => document.documentElement.style.removeProperty('--tabbar-extra');
	});
	onMount(() => {
		const initial = initialRoute;
		applyRoute(initial);
		if (initial.view !== 'notfound') syncUrl(false);
		const pop = () => {
			const route = parseRoute(location.pathname, location.search, location.hash);
			// A tab route can change within the same project. Card-only history keeps the current page mounted.
			if (
				route.view === 'project' && view === 'project' && route.projectID === selectedID &&
				(route.sub !== routeSub || route.deployPlan?.plan !== routeDeployPlan?.plan || route.deployPlan?.target !== routeDeployPlan?.target)
			) projectVisit++;
			applyRoute(route);
		};
		window.addEventListener('popstate', pop);
		onDestroy(() => window.removeEventListener('popstate', pop));
		// Rarely used views are separate chunks; once the first data is in and the browser is idle, fetch them so the first visit is instant, too.
		const idle = (fn: () => void) => ('requestIdleCallback' in window ? window.requestIdleCallback(fn, { timeout: 4000 }) : setTimeout(fn, 1500));
		const account = auth.user?.id;
		let readAhead: ReturnType<typeof setTimeout> | undefined;
		void attempt(() => workspace.reloadAll()).then(async () => {
			// The main pages are read ahead once per account: only when the first screen is through and nothing else runs.
			await api.whenQuiet(60_000);
			readAhead = setTimeout(() => idle(async () => {
				// Their code too: "read ahead" means the first call needs neither.
				await Promise.all([preloadPages(api, () => !!account && auth.user?.id === account), import('./NowView.svelte'), import('./ProjectsView.svelte')]).catch(() => undefined);
				document.documentElement.dataset.pagesRead = 'true';
			}), PRELOAD_PAUSE_MS);
		}).then(() => idle(() => {
			for (const load of [() => import('./SettingsView.svelte'), () => import('./TeamsView.svelte'), () => import('./AgentsView.svelte'),
				() => import('./ActivityView.svelte'), () => import('./SearchView.svelte'), () => import('./CalendarView.svelte'), () => import('./timeline/TimelineView.svelte'), () => import('./SharingPanel.svelte')]) void load().catch(() => undefined);
		}));
		// Central live refresh (long-poll with hints, 5 s polling as fallback): sidebar counters, lists and the badge.
		const unsubscribe = liveRefresh.subscribe(() => workspace.refreshLive());
		liveRefresh.onUnauthorized = () => {
			auth.user = null;
		};
		// The handshake (capabilities, sync/head, sync/wait) starts once the first screen's reads are done (card 2DAB7BBE).
		liveRefresh.primeBaseline();
		let stopped = false;
		void api.whenQuiet().then(() => {
			if (!stopped) liveRefresh.start();
		});
		return () => {
			stopped = true;
			clearTimeout(readAhead);
			delete document.documentElement.dataset.pagesRead;
			unsubscribe();
			liveRefresh.stop();
		};
	});

	function go(v: RouteView) {
		if (v !== 'search') searchInitial = {};
		view = v;
		routeSub = undefined;
		routeArea = undefined;
		syncUrl(true);
	}
	/** From the search field of the side panel: the search page, with the word typed there. */
	function openSearch(q: string) {
		searchInitial = q ? { q } : {};
		searchKey++;
		go('search');
	}
	function openProject(id: string) {
		if (view === 'project' && id === selectedID) projectVisit++;
		selectedID = id;
		view = 'project';
		routeSub = undefined;
		routeDeployPlan = undefined;
		syncUrl(true);
	}
	/** "Gespräch öffnen" in "Für dich": the tab Chat of that project with the conversation open. */
	function openChat(projectID: string, key: string) {
		selectedID = projectID;
		view = 'project';
		routeSub = 'chat';
		routeThread = key;
		projectVisit++;
		syncUrl(true);
	}
	/** "Aufgaben" uses the same column as the list of a project. */
	const taskLists = $derived(['today', 'upcoming', 'upNext', 'inbox', 'calendar'].includes(view));
	function openAccountArea(area?: string) {
		view = 'account';
		routeSub = undefined;
		routeArea = area;
		syncUrl(true);
	}
	/** A team row in the project tree opens that team in "Einstellungen › Teams" (not the bare list, B6). */
	function openTeam(teamID: string) {
		workspace.focusTeamID = teamID;
		openAccountArea('teams');
	}
	function timelineRoute(query: string) {
		routeTimeline = query || undefined;
		syncUrl(true);
	}
	function accountArea(area: string | undefined) {
		routeArea = area;
		syncUrl(true);
	}
	const side = $derived(sidebarFit(ui.sidebarWidth, innerWidth.current ?? 1280, sideAssistant.open));

	function share(p: Project) {
		shareProject = p;
		shareOpen = true;
	}

	/** `q` opens quick add unless the user is typing or a dialog is open; ⌘K (Ctrl K) jumps into the search from everywhere but a dialog. */
	function onkeydown(e: KeyboardEvent) {
		if (e.key.toLowerCase() === 'k' && (e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey) {
			if (e.defaultPrevented || document.querySelector('[aria-modal="true"]')) return;
			e.preventDefault();
			// With the side panel the field is right there; phones have the search page.
			if (ui.wide) {
				if (ui.sidebarCollapsed) ui.toggleSidebar();
				ui.searchFocus = true;
			} else go(AREA_START.search);
			return;
		}
		if ((e.key !== 'q' && e.key !== '?') || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
		const el = e.target as HTMLElement | null;
		if (el && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName))) return;
		if (document.querySelector('[aria-modal="true"]')) return;
		e.preventDefault();
		if (e.key === '?') shortcutsOpen = true;
		else ui.quickAdd = true;
	}
</script>

<svelte:window {onkeydown} />

<div class="min-h-dvh" style:--side-panel-width={ui.wide && ui.sidebarWidth !== null ? `${side.value}px` : undefined}>
	{#if ui.wide}<Sidebar {side} {view} {selectedID} onview={go} onproject={openProject} onshare={share} onsettings={openAccountArea} onteam={openTeam} onsearch={openSearch} />{/if}

	<div>
	<div class={['page-column flex min-h-dvh min-w-0 flex-col menu:pr-2', ui.sidebarCollapsed ? 'menu:pl-[4.5rem] xl:pl-28' : 'menu:pl-[calc(var(--side-panel-width,13.5rem)+4.5rem)] xl:pl-[calc(var(--side-panel-width,14.75rem)+7.75rem)]', sideAssistant.open ? 'lg:pr-[388px] xl:pr-[396px]' : 'xl:pr-4']}>
		<div data-testid="page-body" class="page-body flex min-h-0 min-w-0 flex-1 flex-col">
		<main class={['w-full min-w-0 flex-1 pb-[calc(6rem+var(--tabbar-extra)+var(--safe-bottom))]', view === 'project' ? 'flex min-h-0 flex-col px-3.5 pt-3.5 menu:px-5 menu:pt-[18px] menu:pb-[18px]' : view === 'machines' ? 'px-4 pt-3.5 menu:px-5 menu:pt-4 menu:pb-12' : taskLists ? 'px-4 pt-6 menu:px-5 menu:pt-[18px] menu:pb-12' : 'px-4 pt-6 menu:px-8 menu:pt-8 menu:pb-12']}>
			{#if view === 'project'}
				{#if selected}
					{#key `${selected.id}:${projectVisit}`}
						<ProjectPage project={selected} {trail} onselect={openProject} onshare={share} sub={routeSub} thread={routeThread} deployPlan={routeDeployPlan} onroute={projectRoute} />
					{/key}
				{:else if selectedID && !workspace.projectsLoaded && !workspace.projectsFailed}
					<div class="skeleton-wait mx-auto flex w-full max-w-3xl flex-col gap-3" data-testid="project-loading" role="status" aria-busy="true" aria-label={t('common.loading')}>
						<div class="bg-muted h-9 w-1/2 animate-pulse rounded-lg"></div>
						<div class="bg-muted h-24 animate-pulse rounded-xl"></div>
						<div class="bg-muted h-24 animate-pulse rounded-xl"></div>
					</div>
				{:else if selectedID && workspace.projectsFailed && !workspace.projectsLoaded}
					<div class="mx-auto w-full max-w-3xl" data-testid="project-load-failed">
						<EmptyState title={t('route.loadFailed')} icon={FolderOpen}>
							<p>{t('route.loadFailedHint')}</p>
							<Button class="mt-3" onclick={() => attempt(() => workspace.reloadAll())}>{t('route.retry')}</Button>
						</EmptyState>
					</div>
				{:else}
					<div class="mx-auto w-full max-w-3xl" data-testid="not-found">
						<EmptyState title={selectedID && workspace.projects.length > 0 ? t('route.projectMissing') : t('nav.noProjectTitle')} icon={FolderOpen}>
							<p>{selectedID && workspace.projects.length > 0 ? t('route.projectMissingHint') : t('nav.noProjectHint')}</p>
						</EmptyState>
					</div>
				{/if}
			{:else if view === 'notfound'}
				<div class="mx-auto w-full max-w-3xl" data-testid="not-found">
					<EmptyState title={t('route.notFound')} icon={FolderOpen}>
						<p>{t('route.notFoundHint')}</p>
						<Button class="mt-3" onclick={() => go('today')}>{t('area.tasks')}</Button>
					</EmptyState>
				</div>
			{:else}
				<!-- Its own box per layout: kept across them it would move with the new padding and count as a jump. -->
				{#key taskLists}
				<div class={['mx-auto', taskLists ? 'max-w-none' : view === 'home' || view === 'timeline' ? 'max-w-[1460px]' : view === 'machines' ? 'max-w-[1460px]' : view === 'costs' ? 'max-w-5xl' : 'max-w-4xl']}>
					{#if view === 'forYou'}
						<ForYouView onview={go} onchat={openChat} />
					{:else if view === 'today' || view === 'upcoming' || view === 'upNext' || view === 'inbox' || view === 'calendar'}
						<TasksView mode={view} onmode={go} />
					{:else if view === 'trash'}
						{#await import('./TrashView.svelte')}{@render viewSkeleton()}{:then m}<m.default onback={() => go('today')} />{/await}
					{:else if view === 'projects'}
						{#await import('./ProjectsView.svelte')}{@render viewSkeleton()}{:then m}<m.default onproject={openProject} onshare={share} onteams={openTeam} />{/await}
					{:else if view === 'home'}
						<DashboardView onproject={openProject} />
					{:else if view === 'now'}
						{#await import('./NowView.svelte')}{@render viewSkeleton()}{:then m}<m.default />{/await}
					{:else if view === 'timeline'}
						{#await import('./timeline/TimelineView.svelte')}{@render viewSkeleton()}{:then m}<m.default query={routeTimeline} onquery={timelineRoute} ontasks={() => go(AREA_START.tasks)} />{/await}
					{:else if view === 'machines'}
						{#await import('./machines/MachinesView.svelte')}{@render viewSkeleton()}{:then m}<m.default />{/await}
					{:else if view === 'costs'}
						{#await import('./CostsView.svelte')}{@render viewSkeleton()}{:then m}<m.default />{/await}
					{:else if view === 'search'}
						{#key searchKey}
							{#await import('./SearchView.svelte')}{@render viewSkeleton()}{:then m}<m.default projects={workspace.projects} onopen={openProject} initial={searchInitial} />{/await}
						{/key}
					{:else if view === 'brain'}
						{#await import('./BrainView.svelte')}{@render viewSkeleton()}{:then m}<m.default />{/await}
					{:else if view === 'activity'}
						{#await import('./ActivityView.svelte')}{@render viewSkeleton()}{:then m}<m.default onopen={openProject} />{/await}
					{:else if view === 'account'}
						{#await import('./SettingsView.svelte')}{@render viewSkeleton()}{:then m}<m.default area={routeArea} onarea={accountArea} onproject={openProject} />{/await}
					{/if}
				</div>
				{/key}
			{/if}
		</main>
		{#if notice.text && notice.dialogs === 0}
			<!-- Without height, at the lower edge: it lies over the page, the next tap still hits the same entry and the page head stays usable (card AC2D6402). -->
			<div class="sticky bottom-[calc(6rem+var(--tabbar-extra)+var(--safe-bottom))] z-30 h-0 menu:bottom-4">
			<Message tone={notice.conflict ? 'note' : 'error'} title={notice.conflict ? t('conflict.title') : undefined} class="absolute inset-x-4 bottom-0 shadow-md menu:inset-x-8" data-testid="notice">
				{notice.text}
				{#snippet action()}<Button variant="ghost" size="sm" class="hit-area" onclick={() => notice.clear()}>{t('common.close')}</Button>{/snippet}
			</Message>
			</div>
		{/if}
		</div>
	</div>

	{#if !ui.wide}<PhoneDock {view} onview={go} onsettings={openAccountArea} />{/if}
	</div>
</div>

{#snippet viewSkeleton()}
	<div class="skeleton-wait flex flex-col gap-3" role="status" aria-busy="true" aria-label={t('common.loading')} data-testid="view-loading">
		<div class="bg-muted h-9 w-1/2 motion-safe:animate-pulse rounded-lg"></div>
		<div class="bg-muted h-24 motion-safe:animate-pulse rounded-xl"></div>
		<div class="bg-muted h-24 motion-safe:animate-pulse rounded-xl"></div>
	</div>
{/snippet}

{#if sideAssistant.open}
	<AssistantPanel currentProjectID={view === 'project' ? selectedID : null} onprojectchat={(id) => (id ? openChat(id, 'project') : go('projects'))} />
{/if}

<QuickAdd currentProjectID={view === 'project' ? selectedID : null} {view} />

<ReviewUndoToast />
<CardDetailDialog onopenproject={openProject} currentProjectID={view === 'project' ? selectedID : null} />
<!-- After the card window: the consent, the explanation and the call (z above the dialogs) come up on top of an open card (card 18ADA170). -->
<PhoneEntryHost onview={go} />

<Dialog bind:open={shortcutsOpen} title={t('help.keys.overlay')} testid="shortcuts-overlay">
	<ShortcutList />
</Dialog>

<Dialog bind:open={shareOpen} title={t('share.dialogTitle', { name: shareProject?.name ?? '' })} class="max-w-2xl" testid="share-dialog">
	{#if shareProject}
		{@const p = workspace.projects.find((x) => x.id === shareProject!.id) ?? shareProject}
		{#await import('./SharingPanel.svelte')}{@render viewSkeleton()}{:then m}<m.default project={p} onchanged={() => workspace.reloadProjects()} onopen={openProject} onsettings={openAccountArea} onclose={() => (shareOpen = false)} />{/await}
	{/if}
</Dialog>

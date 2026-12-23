<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import { api, type Project } from '#lib/api.js';
	import { t } from '#lib/i18n/index.js';
	import { auth } from '#lib/auth.svelte.js';
	import { liveRefresh } from '#lib/liveRefresh.js';
	import { overviewFilters } from '#lib/overviewFilters.svelte.js';
	import { cardDetail } from '#lib/cardDetail.svelte.js';
	import { attempt, notice } from '#lib/notice.svelte.js';
	import { buildPath, parseRoute, ROUTE_TITLES, type ProjectSub, type Route, type RouteView } from '#lib/routing.js';
	import CirclePlus from '@lucide/svelte/icons/circle-plus';
	import Search from '@lucide/svelte/icons/search';
	import { AREAS, AREA_START, areaOf, type Area } from '#lib/areas.js';
	import { primeArea } from '#lib/areaPrime.js';
	import { rememberRecent } from '#lib/recentProjects.js';
	import { ui } from '#lib/ui.svelte.js';
	import { workspace } from '#lib/workspace.svelte.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import Dialog from './app/Dialog.svelte';
	import EmptyState from './app/EmptyState.svelte';
	import Sidebar from './Sidebar.svelte';
	import TasksView from './TasksView.svelte';
	import { AREA_ICONS } from './areaIcons.js';
	import QuickAdd from './QuickAdd.svelte';
	import ProjectPage from './ProjectPage.svelte';
	import DashboardView from './dashboard/DashboardView.svelte';
	import ForYouView from './ForYouView.svelte';
	import CardDetailDialog from './card/CardDetailDialog.svelte';
	import ReviewUndoToast from './overview/ReviewUndoToast.svelte';
	import UserMenu from './UserMenu.svelte';
	import AttentionMark from './AttentionMark.svelte';
	import NewMark from './chat/NewMark.svelte';
	import type { Mark } from '#lib/sidebarAttention.js';
	import ShortcutList from './help/ShortcutList.svelte';
	import CloudOff from '@lucide/svelte/icons/cloud-off';
	import FolderOpen from '@lucide/svelte/icons/folder-open';
	import PanelLeft from '@lucide/svelte/icons/panel-left';
	import Plus from '@lucide/svelte/icons/plus';
	import Sparkles from '@lucide/svelte/icons/sparkles';
	import AssistantPanel from './assistant/AssistantPanel.svelte';
	import { sideAssistant } from '#lib/sideAssistant.svelte.js';
	import PhoneEntryButton from './PhoneEntryButton.svelte';
	import DayMeter from './DayMeter.svelte';
	import PhoneEntryHost from './PhoneEntryHost.svelte';

	// Start on the view named by the URL: mounting "Für dich" first (and fetching its feed) just to replace it was wasted work.
	const initialRoute = parseRoute(location.pathname, location.search, location.hash);
	let view = $state<RouteView | 'notfound'>(initialRoute.view);
	let routeSub = $state<ProjectSub | undefined>(initialRoute.sub);
	/** `?thread=` of `/project/<id>/chat`: the conversation the chat tab opens with. */
	let routeThread = $state<string | undefined>(initialRoute.thread);
	/** `?plan=` of `/project/<id>/deploy` (card 6F74579B). */
	let routeDeployPlan = $state<Route['deployPlan']>();
	let routeArea = $state<string | undefined>(initialRoute.area);
	let projectVisit = $state(0);
	let selectedID = $state<string | null>(initialRoute.view === 'project' ? (initialRoute.projectID ?? null) : null);
	let searchInitial = $state<{ labelID?: string; filterID?: string }>({});
	let searchKey = $state(0);
	let shareProject = $state<Project | null>(null);
	let shareOpen = $state(false);
	let shortcutsOpen = $state(false);

	const selected = $derived(workspace.projects.find((p) => p.id === selectedID) ?? null);
	const projectToolbar = $derived(view === 'project' && !!selected && !!ui.toolbar);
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
		const name = view === 'project' ? (selected?.name ?? ROUTE_TITLES.project) : ROUTE_TITLES[view];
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
		void attempt(() => workspace.reloadAll()).then(() => idle(() => {
			for (const load of [() => import('./SettingsView.svelte'), () => import('./TeamsView.svelte'), () => import('./AgentsView.svelte'),
				() => import('./ActivityView.svelte'), () => import('./SearchView.svelte'), () => import('./CalendarView.svelte'), () => import('./SharingPanel.svelte')]) void load().catch(() => undefined);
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
	function accountArea(area: string | undefined) {
		routeArea = area;
		syncUrl(true);
	}
	function share(p: Project) {
		shareProject = p;
		shareOpen = true;
	}

	/** `q` opens quick add unless the user is typing or a dialog is open. */
	function onkeydown(e: KeyboardEvent) {
		if ((e.key !== 'q' && e.key !== '?') || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
		const el = e.target as HTMLElement | null;
		if (el && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName))) return;
		if (document.querySelector('[aria-modal="true"]')) return;
		e.preventDefault();
		if (e.key === '?') shortcutsOpen = true;
		else ui.quickAdd = true;
	}
	/** Phone tab bar: without search, which sits top right (too tight with it). */
	const PHONE_TABS = AREAS.filter((a) => a !== 'search');
</script>

<svelte:window {onkeydown} />

{#snippet tabButton(a: Area, mark?: Mark, chatNew = 0)}
	{@const active = areaOf(view) === a}
	{@const Ic = AREA_ICONS[a]}
	<button
		type="button"
		class={[
			'flex min-h-15 flex-col items-center justify-center gap-1 px-1 text-[11px] font-medium transition-colors',
			active ? 'text-ui-accent-ink' : 'text-muted-foreground'
		]}
		aria-current={active ? 'page' : undefined}
		data-testid="tab-{a}"
		onpointerdown={() => primeArea(a, api)}
		onclick={() => go(AREA_START[a])}
	>
		<span class="relative">
			<Ic class="size-5" aria-hidden="true" />
			<!-- Beside the icon with a small gap, not on it (acceptance rounds 1 and 2). -->
			{#if mark}
				<!-- Numbers not current: the icon goes left of the tab icon, where there is room; on the right it would run into the next tab. -->
				{#if workspace.attentionStale}<CloudOff class="text-muted-foreground absolute top-0 right-[calc(100%+3px)] size-3.5" aria-hidden="true" data-icon="stale" />{/if}
				<AttentionMark class="absolute -top-2 left-[calc(100%+2px)]" {mark} testid="tab-attention" all small />
			{/if}
			<!-- "Projekte": the sum of the new chat messages over all projects (concept 10.10). -->
			<NewMark class="absolute -top-2 left-[calc(100%+2px)]" count={chatNew} testid="tab-chat-new" compact />

		</span>
		<span>{t(`area.${a}`)}</span>
	</button>
{/snippet}

<div class="min-h-dvh">
	{#if ui.wide}<Sidebar {view} {selectedID} onview={go} onproject={openProject} onshare={share} onsettings={openAccountArea} onteam={openTeam} />{/if}

	<div>
	<div class={['flex min-h-dvh min-w-0 flex-col', ui.sidebarCollapsed ? 'menu:pl-[4.5rem] xl:pl-28' : 'menu:pl-72 xl:pl-[25.25rem]', sideAssistant.open && 'menu:pr-[380px]']}>
		<!-- Phone: "+" and the avatar. Desktop: only the project toolbar or "Seitenleiste einblenden"; otherwise no second head area (UX concept §3). -->
		<header
			class={['flex h-12 items-center gap-[min(0.25rem,4px)] px-[min(0.75rem,12px)] menu:px-5', (projectToolbar || ui.sidebarCollapsed) && 'menu:bg-background/85 menu:sticky menu:top-0 menu:z-20 menu:border-b menu:backdrop-blur']}
			data-testid="app-header"
		>
			{#if ui.sidebarCollapsed}
				<Button variant="ghost" size="icon-sm" class="hidden menu:inline-flex" aria-label={t('nav.expandSidebar')} onclick={() => ui.toggleSidebar()}>
					<PanelLeft aria-hidden="true" />
				</Button>
			{/if}
			{#if projectToolbar && ui.toolbar}
				{@render ui.toolbar()}
			{:else}
				<span class="flex-1"></span>
			{/if}
			<!-- Phone header, one line also at 320 px with 200 % text (a taller sticky header leaves no room for the page): frames and gaps
			     stop at their normal pixel size, only the word "Assistent" grows with the text. -->
			<div class="ml-auto flex shrink-0 items-center gap-[min(0.25rem,4px)]">
				<!-- Phone: "Assistent" opens the column full screen (concept 10.4); desktop has the switch in the sidebar. Always with the word (the
				     sparkles alone are "Für dich" in the tab bar): where the project toolbar or a screen below 375 px needs the room, the symbol goes. -->
				<!-- Phone: search moved out of the tab bar, which was too tight (Lino 23.12.). -->
				<button
					type="button"
					class="text-foreground focus-visible:ring-ring/60 hover:bg-accent inline-flex size-[min(2.5rem,40px)] items-center justify-center rounded-full outline-none focus-visible:ring-2 menu:hidden"
					aria-label={t('area.search')}
					aria-current={areaOf(view) === 'search' ? 'page' : undefined}
					data-testid="header-search"
					onclick={() => go(AREA_START.search)}
				>
					<Search class="size-5" aria-hidden="true" />
				</button>
				<button
					type="button"
					class={['text-ui-accent-ink focus-visible:ring-ring/60 hover:bg-ui-accent-soft inline-flex min-h-[min(2.5rem,40px)] min-w-[min(2.5rem,40px)] items-center justify-center gap-1.5 rounded-full border text-sm font-semibold outline-none focus-visible:ring-2', projectToolbar ? 'px-[min(0.625rem,10px)]' : 'px-[min(0.75rem,12px)] max-[374px]:px-[min(0.625rem,8px)]', !ui.sidebarCollapsed && 'menu:hidden']}
					data-testid="assistant-open-phone"
					aria-pressed={sideAssistant.open}
					onclick={() => sideAssistant.toggle()}
				>
					<Sparkles class={['size-4', projectToolbar ? 'hidden' : 'max-[374px]:hidden']} aria-hidden="true" />{t('assistantChat.open')}
				</button>
				<!-- Phone: "+" lives in the header (UX step 1), a floating button would cover cards, buttons and text. -->
				<button
					type="button"
					class="bg-ui-accent text-ui-accent-foreground focus-visible:ring-ring/60 inline-flex size-[min(2.5rem,40px)] items-center justify-center rounded-full outline-none focus-visible:ring-2 menu:hidden"
					aria-label={t('draft.open')}
					data-testid="fab"
					onclick={() => cardDetail.openDraft()}
				>
					<Plus class="size-5" aria-hidden="true" />
				</button>
				<!-- Desktop: "Neue Aufgabe" top right of the page (Lino 23.12.). -->
				<Button class="hidden menu:inline-flex" data-testid="create-task-open" title={t('draft.openHint')} onclick={() => cardDetail.openDraft()}>
					<CirclePlus aria-hidden="true" />{t('draft.open')}
				</Button>
				<!-- Phone: help stays in the account menu, the header keeps "+" and the avatar (UX concept §3). -->
				{#if !ui.wide}<UserMenu onsettings={openAccountArea} active={view === 'account'} />{/if}
			</div>
		</header>

		{#if notice.text && notice.dialogs === 0}
			<div
				role={notice.conflict ? 'status' : 'alert'}
				class="border-warning/30 bg-warning-soft text-foreground mx-4 mt-4 flex items-start justify-between gap-2 rounded-lg border px-3 py-2 text-sm menu:mx-8"
				data-testid="notice"
			>
				<span>
					{#if notice.conflict}<strong>{t('conflict.title')}.</strong>{/if}
					{notice.text}
				</span>
				<Button variant="ghost" size="xs" onclick={() => notice.clear()}>{t('common.close')}</Button>
			</div>
		{/if}

		<main class={['w-full min-w-0 flex-1 px-4 pt-2 pb-[calc(6rem+var(--tabbar-extra)+var(--safe-bottom))] menu:pb-12', view === 'pipeline' ? 'menu:px-5 menu:pt-1' : 'menu:px-8 menu:pt-3']}>
			{#if view === 'project'}
				{#if selected}
					{#key `${selected.id}:${projectVisit}`}
						<ProjectPage project={selected} {trail} onselect={openProject} onshare={share} sub={routeSub} thread={routeThread} deployPlan={routeDeployPlan} onroute={projectRoute} />
					{/key}
				{:else if selectedID && !workspace.projectsLoaded && !workspace.projectsFailed}
					<div class="skeleton-wait mx-auto flex max-w-3xl flex-col gap-3" data-testid="project-loading" role="status" aria-busy="true" aria-label={t('common.loading')}>
						<div class="bg-muted h-9 w-1/2 animate-pulse rounded-lg"></div>
						<div class="bg-muted h-24 animate-pulse rounded-xl"></div>
						<div class="bg-muted h-24 animate-pulse rounded-xl"></div>
					</div>
				{:else if selectedID && workspace.projectsFailed && !workspace.projectsLoaded}
					<div class="mx-auto max-w-3xl" data-testid="project-load-failed">
						<EmptyState title={t('route.loadFailed')} icon={FolderOpen}>
							<p>{t('route.loadFailedHint')}</p>
							<Button class="mt-3" onclick={() => attempt(() => workspace.reloadAll())}>{t('route.retry')}</Button>
						</EmptyState>
					</div>
				{:else}
					<div class="mx-auto max-w-3xl" data-testid="not-found">
						<EmptyState title={selectedID && workspace.projects.length > 0 ? t('route.projectMissing') : t('nav.noProjectTitle')} icon={FolderOpen}>
							<p>{selectedID && workspace.projects.length > 0 ? t('route.projectMissingHint') : t('nav.noProjectHint')}</p>
						</EmptyState>
					</div>
				{/if}
			{:else if view === 'notfound'}
				<div class="mx-auto max-w-3xl" data-testid="not-found">
					<EmptyState title={t('route.notFound')} icon={FolderOpen}>
						<p>{t('route.notFoundHint')}</p>
						<Button class="mt-3" onclick={() => go('today')}>{t('area.tasks')}</Button>
					</EmptyState>
				</div>
			{:else}
				<div class={['mx-auto', view === 'calendar' ? 'max-w-none' : view === 'home' ? 'max-w-[1460px]' : view === 'pipeline' ? 'max-w-[1460px]' : view === 'costs' ? 'max-w-5xl' : 'max-w-4xl']}>
					{#if view === 'forYou'}
						<ForYouView onview={go} onchat={openChat} />
					{:else if view === 'today' || view === 'upcoming' || view === 'upNext' || view === 'inbox' || view === 'calendar'}
						<TasksView mode={view} onmode={go} />
					{:else if view === 'projects'}
						{#await import('./ProjectsView.svelte')}{@render viewSkeleton()}{:then m}<m.default onproject={openProject} onshare={share} onteams={openTeam} />{/await}
					{:else if view === 'home'}
						<DashboardView onproject={openProject} />
					{:else if view === 'now'}
						{#await import('./NowView.svelte')}{@render viewSkeleton()}{:then m}<m.default />{/await}
					{:else if view === 'pipeline'}
						{#await import('./pipeline/PipelineOverview.svelte')}{@render viewSkeleton()}{:then m}<m.default />{/await}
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
			{/if}
		</main>
	</div>

	<!-- Phone: two floating bodies, the day strip and the bar with the talk key in its middle (accepted proposal, Lino 22.12.). -->
	<nav
		class="phone-dock fixed inset-x-1 bottom-[calc(0.5rem+var(--safe-bottom))] z-30 flex flex-col gap-3 menu:hidden"
		aria-label={t('nav.main')}
	>
		{#if !ui.wide}
			<div class="device phone-dock-day p-1.5"><DayMeter strip /></div>
		{/if}
		<div class="device flex flex-col py-2">
			{#if workspace.attentionStale}
				<!-- Phone: what is wrong and "Neu laden" right above the tabs, without opening the menu (acceptance round 3). -->
				<div class="text-muted-foreground flex h-11 items-center justify-center gap-1.5 border-b px-4 text-xs" data-testid="attention-stale-tab">
					<CloudOff class="size-3.5 shrink-0" aria-hidden="true" />
					<span role="status" title={t('sidebar.attention.staleTitle')}>{t('sidebar.attention.stale')}</span>
					<!-- Finger-sized (44 px, acceptance round 4). --><button type="button" class="text-ui-accent-ink min-h-11 min-w-11 px-2 font-medium hover:underline" onclick={() => workspace.reloadAttention()}>{t('sidebar.attention.reload')}</button>
				</div>
			{/if}
			<div class="grid auto-cols-fr grid-flow-col items-end">
				<!-- One tab per area (UX concept §3), the talk key in the middle. -->
				{#each PHONE_TABS as a, i (a)}
					{#if i === Math.ceil(PHONE_TABS.length / 2)}
						<div class="flex min-w-0 justify-center">{#if !ui.wide}<PhoneEntryButton variant="bar" />{/if}</div>
					{/if}
					{@render tabButton(a, a === 'forYou' ? { count: workspace.forYouCount, blocking: workspace.blockingCount, reviews: 0 } : undefined, a === 'projects' ? workspace.chatUnread?.total ?? 0 : 0)}
				{/each}
			</div>
		</div>
	</nav>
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

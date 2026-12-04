<script lang="ts">
	import { onDestroy, onMount, tick } from 'svelte';
	import type { Component } from 'svelte';
	import { api, type Project } from '#lib/api.js';
	import { t } from '#lib/i18n/index.js';
	import { auth } from '#lib/auth.svelte.js';
	import { liveRefresh } from '#lib/liveRefresh.js';
	import { cardDetail } from '#lib/cardDetail.svelte.js';
	import { attempt, notice } from '#lib/notice.svelte.js';
	import { buildPath, parseRoute, ROUTE_TITLES, type ProjectSub, type Route } from '#lib/routing.js';
	import { ui } from '#lib/ui.svelte.js';
	import { workspace } from '#lib/workspace.svelte.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import Dialog from './app/Dialog.svelte';
	import EmptyState from './app/EmptyState.svelte';
	import Sidebar, { type View } from './Sidebar.svelte';
	import QuickAdd from './QuickAdd.svelte';
	import ProjectPage from './ProjectPage.svelte';
	import InboxView from './InboxView.svelte';
	import CommandCenter from './CommandCenter.svelte';
	import ForYouView from './ForYouView.svelte';
	import CardDetailDialog from './card/CardDetailDialog.svelte';
	import ReviewUndoToast from './overview/ReviewUndoToast.svelte';
	import PlanningView from './PlanningView.svelte';
	import HelpMenu from './HelpMenu.svelte';
	import UserMenu from './UserMenu.svelte';
	import AttentionMark from './AttentionMark.svelte';
	import type { Mark } from '#lib/sidebarAttention.js';
	import ShortcutList from './help/ShortcutList.svelte';
	import Sparkles from '@lucide/svelte/icons/sparkles';
	import CloudOff from '@lucide/svelte/icons/cloud-off';
	import CalendarCheck from '@lucide/svelte/icons/calendar-check';
	import CalendarClock from '@lucide/svelte/icons/calendar-clock';
	import FolderOpen from '@lucide/svelte/icons/folder-open';
	import LayoutList from '@lucide/svelte/icons/layout-list';
	import PanelLeft from '@lucide/svelte/icons/panel-left';
	import Plus from '@lucide/svelte/icons/plus';
	import Search from '@lucide/svelte/icons/search';

	type Icon = Component<{ class?: string; 'aria-hidden'?: 'true' | boolean }>;

	// Start on the view named by the URL: mounting "Für dich" first (and fetching its feed) just to replace it was wasted work.
	const initialRoute = parseRoute(location.pathname, location.search);
	let view = $state<View | 'notfound'>(initialRoute.view);
	let routeSub = $state<ProjectSub | undefined>(initialRoute.sub);
	let routeArea = $state<string | undefined>(initialRoute.area);
	let projectVisit = $state(0);
	let selectedID = $state<string | null>(initialRoute.view === 'project' ? (initialRoute.projectID ?? null) : null);
	let drawerOpen = $state(false);
	let searchInitial = $state<{ labelID?: string; filterID?: string }>({});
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
		routeArea = r.area;
		cardDetail.apply(r.card, r.cardInvalid, r.cardTab);
		if (r.view === 'search') {
			searchInitial = { labelID: r.labelID, filterID: r.filterID };
			searchKey++;
		}
		drawerOpen = false;
	}
	const currentRoute = (): Route => ({
		view: view === 'notfound' ? 'forYou' : view,
		projectID: view === 'project' ? (selectedID ?? undefined) : undefined,
		sub: view === 'project' ? routeSub : undefined,
		card: cardDetail.ref ?? undefined,
		cardTab: cardDetail.ref ? cardDetail.tab : undefined,
		area: view === 'account' || view === 'help' ? routeArea : undefined,
		labelID: view === 'search' ? searchInitial.labelID : undefined,
		filterID: view === 'search' ? searchInitial.filterID : undefined
	});
	/** push = new history entry (navigation); replace = state change within the same view. */
	function syncUrl(push: boolean) {
		if (push) cardDetail.leave();
		const path = buildPath(currentRoute());
		if (path === location.pathname + location.search) return;
		if (push) history.pushState(null, '', path);
		else history.replaceState(null, '', path);
	}
	/** Called by the project page when its tab or layout changes. */
	function projectRoute(sub: ProjectSub | undefined) {
		routeSub = sub;
		syncUrl(false);
	}
	$effect(() => {
		const name = view === 'project' ? (selected?.name ?? ROUTE_TITLES.project) : ROUTE_TITLES[view];
		document.title = `${name} · Todolino`;
	});

	// Phone: the line "Zahlen nicht aktuell" above the tabs (44 px + border) also moves the page end, the undo notice and the
	// review bar up, so nothing hides behind it (acceptance round 4). The notice lives outside this tree, hence the root.
	$effect(() => {
		document.documentElement.style.setProperty('--tabbar-extra', workspace.attentionStale ? 'calc(2.75rem + 1px)' : '0px');
		return () => document.documentElement.style.removeProperty('--tabbar-extra');
	});
	onMount(() => {
		const initial = initialRoute;
		applyRoute(initial);
		if (initial.view !== 'notfound') syncUrl(false);
		const pop = () => {
			const route = parseRoute(location.pathname, location.search);
			// A tab route can change within the same project. Card-only history keeps the current page mounted.
			if (
				route.view === 'project' && view === 'project' && route.projectID === selectedID &&
				route.sub !== routeSub
			) projectVisit++;
			applyRoute(route);
		};
		window.addEventListener('popstate', pop);
		onDestroy(() => window.removeEventListener('popstate', pop));
		// Rarely used views are separate chunks; once the first data is in and the browser is idle, fetch them so the first visit is instant, too.
		const idle = (fn: () => void) => ('requestIdleCallback' in window ? window.requestIdleCallback(fn, { timeout: 4000 }) : setTimeout(fn, 1500));
		void attempt(() => workspace.reloadAll()).then(() => idle(() => {
			for (const load of [() => import('./SettingsView.svelte'), () => import('./HelpView.svelte'), () => import('./TeamsView.svelte'), () => import('./AgentsView.svelte'),
				() => import('./ActivityView.svelte'), () => import('./SearchView.svelte'), () => import('./FiltersLabelsView.svelte'), () => import('./SharingPanel.svelte')]) void load().catch(() => undefined);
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

	function go(v: View) {
		if (v !== 'search') searchInitial = {};
		view = v;
		routeSub = undefined;
		routeArea = undefined;
		drawerOpen = false;
		syncUrl(true);
	}
	function openProject(id: string) {
		if (view === 'project' && id === selectedID) projectVisit++;
		selectedID = id;
		view = 'project';
		routeSub = undefined;
		drawerOpen = false;
		syncUrl(true);
	}
	function openSearch(initial: { labelID?: string; filterID?: string }) {
		searchInitial = initial;
		searchKey++;
		view = 'search';
		syncUrl(true);
	}
	function openAccountArea(area?: string) {
		view = 'account';
		routeSub = undefined;
		routeArea = area;
		drawerOpen = false;
		syncUrl(true);
	}
	function accountArea(area: string | undefined) {
		routeArea = area;
		syncUrl(true);
	}
	function openHelp(page?: string) {
		view = 'help';
		routeSub = undefined;
		routeArea = page;
		drawerOpen = false;
		syncUrl(true);
	}
	function accountNav(target: 'teams' | 'agents' | 'general' | 'project', projectID?: string) {
		if (target === 'project' && projectID) openProject(projectID);
		else if (target === 'general') accountArea(undefined);
		else go(target);
	}
	function share(p: Project) {
		shareProject = p;
		shareOpen = true;
		drawerOpen = false;
	}

	// Mobile drawer: behaves like a modal dialog (focus moves in and is trapped, Escape closes, background is inert,
	// focus returns to the opener). On desktop the sidebar is a fixed column and drawerOpen is always false.
	let drawerOpener: HTMLElement | null = null;
	const drawerFocusables = () =>
		Array.from(document.querySelectorAll<HTMLElement>('#main-nav button, #main-nav [href], #main-nav input, #main-nav [tabindex]:not([tabindex="-1"])')).filter(
			(e) => !(e as HTMLButtonElement).disabled && e.offsetParent !== null
		);
	$effect(() => {
		if (!drawerOpen) return;
		drawerOpener = document.activeElement as HTMLElement | null;
		tick().then(() => (drawerFocusables()[0] ?? document.getElementById('main-nav'))?.focus());
		const key = (e: KeyboardEvent) => {
			if (e.key === 'Escape') {
				if (e.defaultPrevented || document.querySelector('[aria-modal="true"]:not(#main-nav)')) return;
				drawerOpen = false;
			} else if (e.key === 'Tab') {
				const nav = document.getElementById('main-nav');
				if (!nav || document.querySelector('[aria-modal="true"]:not(#main-nav)')) return;
				const f = drawerFocusables();
				if (f.length === 0) return;
				const active = document.activeElement;
				if (!nav.contains(active) || (e.shiftKey && active === f[0]) || (!e.shiftKey && active === f[f.length - 1])) {
					e.preventDefault();
					(e.shiftKey ? f[f.length - 1] : f[0]).focus();
				}
			}
		};
		const wide = window.matchMedia('(min-width: 768px)');
		const resized = () => {
			if (wide.matches) drawerOpen = false;
		};
		document.addEventListener('keydown', key);
		wide.addEventListener('change', resized);
		return () => {
			document.removeEventListener('keydown', key);
			wide.removeEventListener('change', resized);
			const opener = drawerOpener;
			tick().then(() => {
				if (opener?.isConnected && opener.offsetParent !== null) opener.focus();
			});
		};
	});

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
</script>

<svelte:window {onkeydown} />

{#snippet tabButton(label: string, Ic: Icon, active: boolean, onclick: () => void, expanded?: boolean, controls?: string, mark?: Mark)}
	<button
		type="button"
		class={[
			'flex min-h-14 flex-col items-center justify-center gap-0.5 px-1 text-[11px] font-medium transition-colors',
			active ? 'text-ui-accent-ink' : 'text-muted-foreground'
		]}
		aria-current={active && expanded === undefined ? 'page' : undefined}
		aria-expanded={expanded}
		aria-controls={controls}
		{onclick}
	>
		<span class="relative">
			<Ic class="size-5" aria-hidden="true" />
			<!-- Beside the icon with a small gap, not on it (acceptance rounds 1 and 2). -->
			{#if mark}
				<!-- Numbers not current: the icon goes left of the tab icon, where there is room; on the right it would run into the next tab. -->
				{#if workspace.attentionStale}<CloudOff class="text-muted-foreground absolute top-0 right-[calc(100%+3px)] size-3.5" aria-hidden="true" data-icon="stale" />{/if}
				<AttentionMark class="absolute -top-2 left-[calc(100%+2px)]" {mark} testid="tab-attention" all small />
			{/if}
		</span>
		<span>{label}</span>
	</button>
{/snippet}

<div class="min-h-dvh">
	{#if drawerOpen}
		<button
			type="button"
			class="fixed inset-0 z-40 bg-black/50 backdrop-blur-[2px] menu:hidden"
			aria-label={t('nav.closeNav')}
			tabindex="-1"
			onclick={() => (drawerOpen = false)}
		></button>
	{/if}

	<Sidebar view={view === 'notfound' ? 'forYou' : view} {selectedID} {drawerOpen} onview={go} onproject={openProject} onshare={share} onclose={() => (drawerOpen = false)} />

	<!-- While the mobile drawer is open everything behind it is inert (not focusable, hidden from assistive technology). -->
	<div inert={drawerOpen}>
	<div class={['flex min-h-dvh min-w-0 flex-col', !ui.sidebarCollapsed && 'menu:pl-72']}>
		<header class="bg-background/85 sticky top-0 z-20 flex h-12 items-center gap-1 border-b px-3 backdrop-blur menu:px-5" data-testid="app-header">
			<Button
				variant="ghost"
				size="icon-sm"
				class="menu:hidden"
				aria-label={t('nav.openDrawer')}
				aria-expanded={drawerOpen}
				aria-controls="main-nav"
				onclick={() => (drawerOpen = !drawerOpen)}
			>
				<LayoutList aria-hidden="true" />
			</Button>
			{#if ui.sidebarCollapsed}
				<Button variant="ghost" size="icon-sm" class="hidden menu:inline-flex" aria-label={t('nav.expandSidebar')} onclick={() => ui.toggleSidebar()}>
					<PanelLeft aria-hidden="true" />
				</Button>
			{/if}
			{#if view === 'project' && selected && ui.toolbar}
				{@render ui.toolbar()}
			{:else}
				<span class="flex-1"></span>
			{/if}
			<div class="ml-auto flex shrink-0 items-center gap-1">
				<!-- Phone: "+" lives in the header (UX step 1), a floating button would cover cards, buttons and text. -->
				<button
					type="button"
					class="bg-ui-accent text-ui-accent-foreground focus-visible:ring-ring/60 inline-flex size-10 items-center justify-center rounded-full outline-none focus-visible:ring-2 menu:hidden"
					aria-label={t('draft.open')}
					data-testid="fab"
					onclick={() => cardDetail.openDraft()}
				>
					<Plus class="size-5" aria-hidden="true" />
				</button>
				<!-- Phone: help stays in the account menu, the header keeps "+" and the avatar (UX concept §3). -->
				<div class="hidden menu:contents"><HelpMenu onpage={openHelp} onall={() => openHelp()} /></div>
				<UserMenu onsettings={openAccountArea} onhelp={() => openHelp()} />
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
				<Button variant="ghost" size="xs" onclick={() => notice.clear()}>{t('common.cancel')}</Button>
			</div>
		{/if}

		<main class="w-full min-w-0 flex-1 px-4 pt-6 pb-[calc(6rem+var(--tabbar-extra)+var(--safe-bottom))] menu:px-8 menu:pt-8 menu:pb-12">
			{#if view === 'project'}
				{#if selected}
					{#key `${selected.id}:${projectVisit}`}
						<ProjectPage project={selected} {trail} onselect={openProject} onshare={share} sub={routeSub} onroute={projectRoute} />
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
						<Button class="mt-3" onclick={() => go('today')}>{t('nav.today')}</Button>
					</EmptyState>
				</div>
			{:else}
				<div class={['mx-auto', view === 'overview' || view === 'calendar' ? 'max-w-none' : view === 'costs' ? 'max-w-5xl' : 'max-w-4xl']}>
					{#if view === 'forYou'}
						<ForYouView onnow={() => go('now')} />
					{:else if view === 'today' || view === 'upcoming' || view === 'upNext'}
						<PlanningView mode={view} />
					{:else if view === 'calendar'}
						{#await import('./CalendarView.svelte')}{@render viewSkeleton()}{:then m}<m.default />{/await}
					{:else if view === 'overview'}
						<CommandCenter />
					{:else if view === 'now'}
						{#await import('./NowView.svelte')}{@render viewSkeleton()}{:then m}<m.default />{/await}
					{:else if view === 'seats'}
						{#await import('./seats/SeatsView.svelte')}{@render viewSkeleton()}{:then m}<m.default />{/await}
					{:else if view === 'costs'}
						{#await import('./CostsView.svelte')}{@render viewSkeleton()}{:then m}<m.default />{/await}
					{:else if view === 'inbox'}
						<InboxView />
					{:else if view === 'search'}
						{#key searchKey}
							{#await import('./SearchView.svelte')}{@render viewSkeleton()}{:then m}<m.default projects={workspace.projects} onopen={openProject} initial={searchInitial} />{/await}
						{/key}
					{:else if view === 'filters'}
						{#await import('./FiltersLabelsView.svelte')}{@render viewSkeleton()}{:then m}<m.default onsearch={openSearch} />{/await}
					{:else if view === 'teams'}
						{#await import('./TeamsView.svelte')}{@render viewSkeleton()}{:then m}<m.default />{/await}
					{:else if view === 'agents'}
						{#await import('./AgentsView.svelte')}{@render viewSkeleton()}{:then m}<m.default />{/await}
					{:else if view === 'brain'}
						{#await import('./BrainView.svelte')}{@render viewSkeleton()}{:then m}<m.default />{/await}
					{:else if view === 'activity'}
						{#await import('./ActivityView.svelte')}{@render viewSkeleton()}{:then m}<m.default onopen={openProject} />{/await}
					{:else if view === 'account'}
						{#await import('./SettingsView.svelte')}{@render viewSkeleton()}{:then m}<m.default area={routeArea} onarea={accountArea} onnav={accountNav} />{/await}
					{:else if view === 'help'}
						{#await import('./HelpView.svelte')}{@render viewSkeleton()}{:then m}<m.default area={routeArea} onarea={openHelp} onsettings={() => openAccountArea()} />{/await}
					{/if}
				</div>
			{/if}
		</main>
	</div>

	<nav
		class="bg-background/95 fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t pb-[var(--safe-bottom)] backdrop-blur menu:hidden"
		aria-label={t('nav.main')}
	>
		{#if workspace.attentionStale}
			<!-- Phone: what is wrong and "Neu laden" right above the tabs, without opening the menu (acceptance round 3). -->
			<div class="text-muted-foreground col-span-5 flex h-11 items-center justify-center gap-1.5 border-b px-4 text-xs" data-testid="attention-stale-tab">
				<CloudOff class="size-3.5 shrink-0" aria-hidden="true" />
				<span role="status" title={t('sidebar.attention.staleTitle')}>{t('sidebar.attention.stale')}</span>
				<!-- Finger-sized (44 px, acceptance round 4). --><button type="button" class="text-ui-accent-ink min-h-11 min-w-11 px-2 font-medium hover:underline" onclick={() => workspace.reloadAttention()}>{t('sidebar.attention.reload')}</button>
			</div>
		{/if}
		{@render tabButton(t('nav.forYou'), Sparkles, view === 'forYou', () => go('forYou'), undefined, undefined, { count: workspace.attentionCount, blocking: workspace.blockingCount, reviews: 0 })}
		{@render tabButton(t('nav.today'), CalendarCheck, view === 'today', () => go('today'))}
		{@render tabButton(t('nav.upcoming'), CalendarClock, view === 'upcoming', () => go('upcoming'))}
		{@render tabButton(t('nav.search'), Search, view === 'search', () => go('search'))}
		{@render tabButton(t('nav.openMenu'), LayoutList, drawerOpen, () => (drawerOpen = !drawerOpen), drawerOpen, 'main-nav')}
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

<QuickAdd currentProjectID={view === 'project' ? selectedID : null} {view} />

<ReviewUndoToast />
<CardDetailDialog onopenproject={openProject} currentProjectID={view === 'project' ? selectedID : null} />

<Dialog bind:open={shortcutsOpen} title={t('help.keys.overlay')} testid="shortcuts-overlay">
	<ShortcutList />
</Dialog>

<Dialog bind:open={shareOpen} title={t('share.dialogTitle', { name: shareProject?.name ?? '' })} class="max-w-2xl" testid="share-dialog">
	{#if shareProject}
		{@const p = workspace.projects.find((x) => x.id === shareProject!.id) ?? shareProject}
		{#await import('./SharingPanel.svelte')}{@render viewSkeleton()}{:then m}<m.default project={p} onchanged={() => workspace.reloadProjects()} onopen={openProject} onsettings={openAccountArea} onclose={() => (shareOpen = false)} />{/await}
	{/if}
</Dialog>

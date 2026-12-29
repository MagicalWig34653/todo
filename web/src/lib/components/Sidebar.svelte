<script lang="ts">
	import type { Component } from 'svelte';
	import { auth } from '#lib/auth.svelte.js';
	import { api, type Project, type TeamMembership } from '#lib/api.js';
	import { t } from '#lib/i18n/index.js';
	import { attempt } from '#lib/notice.svelte.js';
	import { AREAS, AREA_START, areaOf, type Area } from '#lib/areas.js';
	import { primeArea } from '#lib/areaPrime.js';
	import type { RouteView } from '#lib/routing.js';
	import { initialsOf } from '#lib/access.js';
	import { avatars } from '#lib/avatars.svelte.js';
	import AvatarPicture from './app/AvatarPicture.svelte';
	import { ui } from '#lib/ui.svelte.js';
	import { workspace } from '#lib/workspace.svelte.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import NewTaskKey from './app/NewTaskKey.svelte';
	import Popover from './app/Popover.svelte';
	import DayMeter from './DayMeter.svelte';
	import SidebarSearch from './SidebarSearch.svelte';
	import AttentionMark from './AttentionMark.svelte';
	import PhoneEntryButton from './PhoneEntryButton.svelte';
	import ProjectSections from './ProjectSections.svelte';
	import UserMenu from './UserMenu.svelte';
	import { AREA_ICONS } from './areaIcons.js';
	import PanelLeft from '@lucide/svelte/icons/panel-left';
	import Sparkles from '@lucide/svelte/icons/sparkles';
	import { sideAssistant } from '#lib/sideAssistant.svelte.js';
	import { ResizeHandle } from '#lib/components/ui/resize-handle/index.js';
	import type { sidebarFit } from '#lib/sidebarWidth.js';

	type Icon = Component<{ class?: string; 'aria-hidden'?: 'true' | boolean }>;

	/**
	 * Desktop navigation (UX concept §3; card 2BBC71DF): a narrow device rail (logo, speaker holes, talk key, new
	 * task, day gauge, which the person can switch to the seats, settings) and beside it the side panel: who is signed in, the search, a quiet list of areas and the projects. Collapsing hides the panel; the rail stays and takes the keys that bring back the panel
	 * and the assistant. Phones use the bar at the bottom instead (PhoneDock).
	 */
	interface Props {
		view: RouteView | 'notfound';
		selectedID: string | null;
		onview: (v: RouteView) => void;
		onproject: (id: string) => void;
		onshare: (p: Project) => void;
		onsettings: (area?: string) => void;
		/** A team row opens that team in the settings. */
		onteam: (teamID: string) => void;
		/** The filter key of the search field: the search page, with the typed word. */
		onsearch: (q: string) => void;
		/** Width of the side panel in this window and its limits (`sidebarFit`). */
		side: ReturnType<typeof sidebarFit>;
	}
	let { view, selectedID, onview, onproject, onshare, onsettings, onteam, onsearch, side }: Props = $props();

	let bellOpen = $state(false);
	const current = $derived(areaOf(view));

	const openCount = $derived(workspace.tasks.filter((x) => x.status !== 'done').length);
	const counts = $derived<Partial<Record<Area, { count: number; title: string }>>>({
		tasks: { count: openCount, title: openCount === 1 ? t('sidebar.openTasks.one') : t('sidebar.openTasks', { count: openCount }) },
		projects: { count: workspace.projects.length, title: t('nav.projectCount', { count: workspace.projects.length }) }
	});
	const row = 'nav-row tactile-row flex min-h-[42px] w-full items-center gap-3 rounded-[0.75rem] px-3 text-left text-sm font-medium hover:bg-accent';
	/** Controls that only matter on the way there: shown on hover and focus, always on touch screens. */
	const quiet = 'opacity-0 transition-opacity group-hover/head:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100';
	const railKey = 'surface-key tactile inline-flex size-11 shrink-0 items-center justify-center rounded-[0.8125rem]';
	/* Speaker holes of the rail: a round field of 7 x 7 dots. */
	const holes = Array.from({ length: 49 }, (_, i) => [i % 7, Math.floor(i / 7)]).filter(([x, y]) => Math.hypot(x - 3, y - 3) < 3.7);

	const assistantHint = $derived(sideAssistant.open ? t('assistantChat.closeHint') : t('assistantChat.openHint'));
	const teams = $derived(workspace.teams.length === 1 ? t('sidebar.team', { name: workspace.teams[0].name }) : workspace.teams.map((x) => x.name).join(', '));

	const accept = (m: TeamMembership) =>
		attempt(async () => {
			await api.acceptTeam(m.teamID);
			await workspace.reloadTeams();
		});
</script>

{#snippet areaRow(a: Area, Ic: Icon)}
	<li>
		<button class={row} aria-current={current === a ? 'page' : undefined} data-testid="area-{a}" onpointerenter={() => primeArea(a, api)} onfocus={() => primeArea(a, api)} onpointerdown={() => primeArea(a, api)} onclick={() => onview(AREA_START[a])}>
			<Ic class="size-[18px] shrink-0 [stroke-width:1.75]" aria-hidden="true" />
			<span class="truncate">{t(`area.${a}`)}</span>
			{#if a === 'forYou' && workspace.forYouCount > 0}
				<AttentionMark class="ml-auto" mark={{ count: workspace.forYouCount, blocking: workspace.blockingCount, reviews: 0 }} testid="nav-mark-forYou" all />
			{:else if counts[a]?.count}
				<span class="text-text-2 ml-auto font-mono text-[0.8125rem]" title={counts[a].title} aria-hidden="true" data-testid="nav-count-{a}">{counts[a].count}</span>
			{/if}
		</button>
	</li>
{/snippet}

<nav
	id="main-nav"
	class="text-foreground fixed inset-y-2 left-2 z-30 hidden gap-1 menu:flex xl:inset-y-4 xl:left-4 xl:gap-3"
	aria-label={t('nav.sidebar')}
>
	<div class="device flex w-14 flex-col items-center gap-3 px-0.5 pt-3 pb-3 [@media(max-height:560px)]:gap-1.5! xl:w-21 xl:gap-3.5 xl:px-2.5 xl:pt-3.5 xl:pb-4.5" data-testid="device-rail">
		<img src="/logo.svg?v=4" alt={t('app.name')} width="54" height="54" class="size-12 shrink-0 xl:size-[3.375rem]" />
		{#if ui.sidebarCollapsed}
			<button type="button" class={railKey} aria-label={t('nav.expandSidebar')} title={t('nav.expandSidebar')} onclick={() => ui.toggleSidebar()}>
				<PanelLeft class="size-[18px]" aria-hidden="true" />
			</button>
			<button type="button" class={railKey} aria-label={t('assistantChat.open')} title={assistantHint} aria-pressed={sideAssistant.open} data-testid="assistant-toggle" onclick={() => sideAssistant.toggle()}>
				<Sparkles class="size-[18px]" aria-hidden="true" />
			</button>
		{:else}
			<svg class="size-12 shrink-0 xl:mt-2 xl:size-[3.375rem] [@media(max-height:640px)]:hidden" viewBox="0 0 54 54" aria-hidden="true">
				{#each holes as [x, y] (`${x}-${y}`)}
					<circle cx={5 + x * 7.3} cy={5 + y * 7.3} r="2.1" fill="var(--device-hole)" />
				{/each}
			</svg>
		{/if}
		<PhoneEntryButton variant="rail" />
		<NewTaskKey />
		<DayMeter />
		<div data-testid="sidebar-account">
			<UserMenu {onsettings} active={view === 'account'} rail />
		</div>
	</div>

	{#if !ui.sidebarCollapsed}
	<!-- Below xl rail and panel together take what the old sidebar took (288 px); from xl the measures of the draft. -->
	<!-- A chosen width arrives as --side-panel-width from the shell, which moves the page by the same amount. -->
	<div class="device flex w-[var(--side-panel-width,13.5rem)] min-w-0 flex-col px-3 pt-3.5 pb-3 max-xl:px-1.5 xl:w-[var(--side-panel-width,14.75rem)]" data-testid="side-panel">
	<!-- Who is signed in: the key opens the notifications. The panel key shows on hover. -->
	<div class="group/head relative flex items-center gap-[11px] px-1.5 pt-[3px] pb-[17px]">
		<Popover
			label={t('notifications.title')}
			bind:open={bellOpen}
			testid="notifications"
			class="surface-key tactile text-foreground relative inline-flex h-[38px] w-10 shrink-0 items-center justify-center rounded-[0.75rem] text-[0.8125rem] font-semibold"
			panelClass="w-72"
		>
			{#snippet trigger()}
				{initialsOf(auth.user?.displayName ?? '?')}
				{#if avatars.url(auth.user?.id)}<AvatarPicture src={avatars.url(auth.user?.id)!} class="rounded-[inherit]" />{/if}
				{#if workspace.invitations.length > 0}
					<span class="bg-signal ring-background absolute -top-1 -right-1 size-2.5 rounded-full ring-2" data-testid="notifications-dot"></span>
				{/if}
			{/snippet}
			{#snippet children(close)}
				<h3 class="px-2.5 py-1.5 text-sm font-semibold">{t('notifications.title')}</h3>
				{#if workspace.invitations.length === 0}
					<p class="text-muted-foreground px-2.5 pb-2 text-sm">{t('notifications.empty')}</p>
				{/if}
				{#each workspace.invitations as m (m.id)}
					<div class="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-sm" data-testid="notification-invitation">
						<span class="min-w-0 flex-1">{t('teams.invitedTo', { name: m.teamName ?? t('teams.unknownTeam') })}</span>
						<Button size="sm" waits onclick={async () => { await accept(m); if (workspace.invitations.length === 0) close(); }}>{t('teams.accept')}</Button>
					</div>
				{/each}
			{/snippet}
		</Popover>
		<span class="flex min-w-0 flex-1 flex-col leading-[1.4]">
			<span class="truncate text-sm font-semibold" data-testid="signed-in-as">{auth.user?.displayName ?? ''}</span>
			{#if teams}
				<button type="button" class="text-text-2 hover:text-foreground hit-area relative truncate text-left text-[0.8125rem]" title={t('sidebar.teamsOpen')} data-testid="sidebar-teams" onclick={() => (workspace.teams.length === 1 ? onteam(workspace.teams[0].id) : onsettings('teams'))}>{teams}</button>
			{/if}
		</span>
		<Button variant="ghost" size="icon-sm" class={[quiet, '[@media(hover:hover)]:bg-muted [@media(hover:hover)]:absolute [@media(hover:hover)]:right-0']} aria-label={t('nav.collapseSidebar')} aria-pressed={ui.sidebarCollapsed} onclick={() => ui.toggleSidebar()}>
			<PanelLeft aria-hidden="true" />
		</Button>
	</div>

	<SidebarSearch active={current === 'search'} onadvanced={onsearch} {onproject} />

	<div class="-mx-3 flex min-h-0 flex-1 flex-col overflow-y-auto px-3 pt-[3px] pb-3">
		<ul class="flex flex-col gap-[3px]" aria-label={t('nav.areas')}>
			{#each AREAS.filter((x) => x !== 'search') as a (a)}
				{@render areaRow(a, AREA_ICONS[a])}
				{#if a === 'forYou' && workspace.attentionStale}
					<!-- Acceptance round 1: a failed reload is said quietly instead of leaving old marks without a word. -->
					<li class="text-muted-foreground flex items-center gap-1.5 px-3 pb-1 pl-10 text-xs" data-testid="attention-stale">
						<span role="status" title={t('sidebar.attention.staleTitle')}>{t('sidebar.attention.stale')}</span>
						<button type="button" class="text-foreground px-1 underline underline-offset-2" onclick={() => workspace.reloadAttention()}>{t('sidebar.attention.reload')}</button>
					</li>
				{/if}
			{/each}
			<!-- A switch, not a place (concept 10.4): the project or area stays the marked place. -->
			<li>
				<button
					type="button"
					class={[row, 'aria-pressed:bg-accent']}
					aria-pressed={sideAssistant.open}
					title={assistantHint}
					data-testid="assistant-toggle"
					onclick={() => sideAssistant.toggle()}
				>
					<Sparkles class="size-[18px] shrink-0 [stroke-width:1.75]" aria-hidden="true" /><span class="truncate">{sideAssistant.open ? t('assistantChat.openNow') : t('assistantChat.open')}</span>
				</button>
			</li>
		</ul>

		<ProjectSections selectedID={view === 'project' ? selectedID : null} {onproject} {onshare} onteams={onteam} emptyHint={view !== 'projects'} teams={false} />
	</div>
	</div>
	{/if}
</nav>

{#if !ui.sidebarCollapsed}
	<!-- Beside the navigation, not inside it: the handle reaches past the panel and would widen the navigation's scroll area.
	     This empty box stands on the panel's right edge: nav offset + rail + gap (classes of the nav and rail above) + panel. -->
	<div class="fixed inset-y-2 left-[calc(var(--side-panel-width,13.5rem)+4.25rem)] z-[29] hidden w-0 menu:block xl:inset-y-4 xl:left-[calc(var(--side-panel-width,14.75rem)+7rem)]">
		<ResizeHandle
			value={side.value}
			min={side.min}
			max={side.max}
			label={t('sidebar.width')}
			hint={t('sidebar.widthHint')}
			valueText={t('sidebar.widthValue', { count: side.value })}
			onresize={(v) => (ui.sidebarWidth = v)}
			oncommit={() => ui.saveSidebarWidth()}
			onreset={() => {
				ui.sidebarWidth = null;
				ui.saveSidebarWidth();
			}}
		/>
	</div>
{/if}

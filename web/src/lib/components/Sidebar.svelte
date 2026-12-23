<script lang="ts">
	import type { Component } from 'svelte';
	import { auth } from '#lib/auth.svelte.js';
	import { api, type Project, type TeamMembership } from '#lib/api.js';
	import { t } from '#lib/i18n/index.js';
	import { attempt } from '#lib/notice.svelte.js';
	import { AREAS, AREA_START, areaOf, type Area } from '#lib/areas.js';
	import { primeArea } from '#lib/areaPrime.js';
	import type { RouteView } from '#lib/routing.js';
	import { cardDetail } from '#lib/cardDetail.svelte.js';
	import { ui } from '#lib/ui.svelte.js';
	import { workspace } from '#lib/workspace.svelte.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import Avatar from './app/Avatar.svelte';
	import Popover from './app/Popover.svelte';
	import DayMeter from './DayMeter.svelte';
	import AttentionMark from './AttentionMark.svelte';
	import PhoneEntryButton from './PhoneEntryButton.svelte';
	import ProjectSections from './ProjectSections.svelte';
	import UserMenu from './UserMenu.svelte';
	import { AREA_ICONS } from './areaIcons.js';
	import Bell from '@lucide/svelte/icons/bell';
	import CirclePlus from '@lucide/svelte/icons/circle-plus';
	import PanelLeft from '@lucide/svelte/icons/panel-left';
	import Sparkles from '@lucide/svelte/icons/sparkles';
	import { sideAssistant } from '#lib/sideAssistant.svelte.js';

	type Icon = Component<{ class?: string; 'aria-hidden'?: 'true' | boolean }>;

	/**
	 * Desktop navigation (UX concept §3; card 2BBC71DF): a narrow device rail (logo, speaker holes, talk key, day gauge,
	 * settings) and beside it the floating side panel with "Aufgabe erstellen", the areas, favourites and the project tree.
	 * Collapsing hides the panel, the rail stays. Phones use the tab bar of the workspace instead.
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
	}
	let { view, selectedID, onview, onproject, onshare, onsettings, onteam }: Props = $props();

	let bellOpen = $state(false);
	const current = $derived(areaOf(view));

	const row =
		'nav-row tactile-row flex min-h-10 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-medium hover:bg-accent';
	/* Speaker holes of the rail: a round field of 7 x 7 dots. */
	const holes = Array.from({ length: 49 }, (_, i) => [i % 7, Math.floor(i / 7)]).filter(([x, y]) => Math.hypot(x - 3, y - 3) < 3.7);

	const accept = (m: TeamMembership) =>
		attempt(async () => {
			await api.acceptTeam(m.teamID);
			await workspace.reloadTeams();
		});
</script>

{#snippet areaRow(a: Area, Ic: Icon)}
	<li>
		<button class={row} aria-current={current === a ? 'page' : undefined} data-testid="area-{a}" onpointerenter={() => primeArea(a, api)} onfocus={() => primeArea(a, api)} onpointerdown={() => primeArea(a, api)} onclick={() => onview(AREA_START[a])}>
			<Ic class="size-[18px] shrink-0 opacity-80" aria-hidden="true" />
			<span class="truncate">{t(`area.${a}`)}</span>
			{#if a === 'forYou' && workspace.forYouCount > 0}
				<AttentionMark class="ml-auto" mark={{ count: workspace.forYouCount, blocking: workspace.blockingCount, reviews: 0 }} testid="nav-mark-forYou" all />
			{/if}
		</button>
	</li>
{/snippet}

<nav
	id="main-nav"
	class="text-foreground fixed inset-y-2 left-2 z-30 hidden gap-1 menu:flex xl:inset-y-4 xl:left-4 xl:gap-3"
	aria-label={t('nav.sidebar')}
>
	<div class="device flex w-14 flex-col items-center gap-3 px-0.5 pt-3 pb-3 xl:w-21 xl:gap-3.5 xl:px-2.5 xl:pt-3.5 xl:pb-4.5" data-testid="device-rail">
		<img src="/favicon.svg?v=3" alt={t('app.name')} width="48" height="48" class="size-12 shrink-0" />
		<svg class="size-12 shrink-0 [@media(max-height:640px)]:hidden" viewBox="0 0 54 54" aria-hidden="true">
			{#each holes as [x, y] (`${x}-${y}`)}
				<circle cx={5 + x * 7.3} cy={5 + y * 7.3} r="2.1" fill="var(--device-hole)" />
			{/each}
		</svg>
		<PhoneEntryButton variant="rail" />
		<DayMeter />
		<div data-testid="sidebar-account">
			<UserMenu {onsettings} active={view === 'account'} rail />
		</div>
	</div>

	{#if !ui.sidebarCollapsed}
	<!-- Below xl rail and panel together take what the old sidebar took (288 px); from xl the margins and rail of the design template; the panel stays 280 px (there 236), else project rows with a mark lose their task count. -->
	<div class="device flex w-[13.5rem] min-w-0 flex-col xl:w-70" data-testid="side-panel">
	<!-- Who is signed in, notifications, sidebar toggle -->
	<div class="flex items-center gap-2 px-3 pt-3 pb-2">
		<Avatar name={auth.user?.displayName ?? '?'} />
		<span class="min-w-0 flex-1 truncate text-sm font-semibold" data-testid="signed-in-as">{auth.user?.displayName ?? ''}</span>
		<Popover
			label={t('notifications.title')}
			align="end"
			bind:open={bellOpen}
			testid="notifications"
			class="tactile-row text-muted-foreground hover:bg-accent relative inline-flex size-8 shrink-0 items-center justify-center rounded-lg"
			panelClass="w-72"
		>
			{#snippet trigger()}
				<Bell class="size-[18px]" aria-hidden="true" />
				{#if workspace.invitations.length > 0}
					<span class="bg-ui-accent absolute top-1 right-1 size-2 rounded-full" data-testid="notifications-dot"></span>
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
						<Button size="sm" onclick={async () => { await accept(m); if (workspace.invitations.length === 0) close(); }}>{t('teams.accept')}</Button>
					</div>
				{/each}
			{/snippet}
		</Popover>
		<Button variant="ghost" size="icon-sm" aria-label={t('nav.collapseSidebar')} aria-pressed={ui.sidebarCollapsed} onclick={() => ui.toggleSidebar()}>
			<PanelLeft aria-hidden="true" />
		</Button>
	</div>

	<div class="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-1.5 pt-1 pb-3">
		<button
			type="button"
			class="device-key tactile text-ui-accent-ink flex min-h-11 w-full shrink-0 items-center gap-2.5 rounded-xl px-3 text-left text-sm font-semibold"
			data-testid="create-task-open"
			title={t('draft.openHint')}
			onclick={() => cardDetail.openDraft()}
		>
			<CirclePlus class="size-5 shrink-0" aria-hidden="true" />{t('draft.open')}
		</button>

		<!-- A switch, not a place (concept 10.4): the project or area stays the marked place. -->
		<button
			type="button"
			class={[
				'focus-visible:ring-ring/60 flex min-h-11 w-full shrink-0 items-center gap-2.5 rounded-xl px-3 text-left text-sm font-semibold outline-none focus-visible:ring-2',
				sideAssistant.open ? 'device-well tactile-flat' : 'device-key tactile'
			]}
			aria-pressed={sideAssistant.open}
			title={sideAssistant.open ? t('assistantChat.closeHint') : t('assistantChat.openHint')}
			data-testid="assistant-toggle"
			onclick={() => sideAssistant.toggle()}
		>
			<Sparkles class={['size-5 shrink-0', sideAssistant.open && 'text-ui-accent-ink']} aria-hidden="true" />{sideAssistant.open ? t('assistantChat.openNow') : t('assistantChat.open')}
		</button>
		<!-- Card 18ADA170: what is missing for a conversation (right, limit, Mac); the talk key itself sits in the rail. -->
		<PhoneEntryButton variant="note" />

		<ul class="flex flex-col gap-1" aria-label={t('nav.areas')}>
			{#each AREAS as a (a)}
				{@render areaRow(a, AREA_ICONS[a])}
				{#if a === 'forYou' && workspace.attentionStale}
					<!-- Acceptance round 1: a failed reload is said quietly instead of leaving old marks without a word. -->
					<li class="text-muted-foreground flex items-center gap-1.5 px-3 pb-1 pl-10 text-xs" data-testid="attention-stale">
						<span role="status" title={t('sidebar.attention.staleTitle')}>{t('sidebar.attention.stale')}</span>
						<button type="button" class="text-ui-accent-ink px-1 hover:underline" onclick={() => workspace.reloadAttention()}>{t('sidebar.attention.reload')}</button>
					</li>
				{/if}
			{/each}
		</ul>

		<div class="device-well flex flex-col gap-3 px-0.5 py-2">
			<ProjectSections selectedID={view === 'project' ? selectedID : null} {onproject} {onshare} onteams={onteam} emptyHint={view !== 'projects'} />
		</div>
	</div>
	</div>
	{/if}
</nav>

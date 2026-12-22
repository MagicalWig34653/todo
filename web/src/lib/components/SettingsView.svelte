<script lang="ts">
	import { setContext, untrack } from 'svelte';
	import { auth } from '#lib/auth.svelte.js';
	import { t } from '#lib/i18n/index.js';
	import { findEntry, normalizeArea, searchSettings, SERVER_CATEGORY_BY_ENTRY, slugOfEntry, visibleGroups, settingsPath } from '#lib/settingsNav.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import { workspace } from '#lib/workspace.svelte.js';
	import PageHeader from './app/PageHeader.svelte';
	import AppearanceSettings from './AppearanceSettings.svelte';
	import EmailSettings from './EmailSettings.svelte';
	import NotificationSettings from './NotificationSettings.svelte';
	import AccessOverview from './AccessOverview.svelte';
	import ProfilePage from './settings/ProfilePage.svelte';
	import PasskeysPage from './settings/PasskeysPage.svelte';
	import SessionsPage from './settings/SessionsPage.svelte';
	import RecoveryPage from './settings/RecoveryPage.svelte';
	import ConnectionsPage from './settings/ConnectionsPage.svelte';
	import ProjectGroupsPage from './settings/ProjectGroupsPage.svelte';
	import WebhookPage from './settings/WebhookPage.svelte';
	import GitHubPage from './settings/GitHubPage.svelte';
	import DataPage from './settings/DataPage.svelte';
	import AdminAccounts from './settings/AdminAccounts.svelte';
	import AdminInvitations from './settings/AdminInvitations.svelte';
	import AdminAssistant from './settings/AdminAssistant.svelte';
	import AdminInfo from './settings/AdminInfo.svelte';
	import ServerOverview from './settings/ServerOverview.svelte';
	import ServerSettingsPage from './settings/ServerSettingsPage.svelte';
	import AssistantUsage from './settings/AssistantUsage.svelte';
	import VoiceLocalOnlyProjects from './settings/VoiceLocalOnlyProjects.svelte';
	import ClaudeConnect from './help/ClaudeConnect.svelte';
	import TeamsView from './TeamsView.svelte';
	import AgentsView from './AgentsView.svelte';
	import StartPage from './help/StartPage.svelte';
	import KeysPage from './help/KeysPage.svelte';
	import ManualPage from './help/ManualPage.svelte';
	import AboutPage from './help/AboutPage.svelte';

	/**
	 * Settings hub. `area` is a page or section id (`/settings/<page>#<section>`). Wide screens: page list on the left, page on
	 * the right (landing page = all pages with description). Phones: the list is its own screen, an entry opens the page.
	 * A page shows all its sections below each other; an area naming a section jumps there.
	 * New sections hook in here: add them to lib/settingsNav.ts and one `{:else if}` branch in `body` below.
	 */
	let { area, onarea, onproject }: { area?: string; onarea: (a: string | undefined) => void; onproject: (projectID: string) => void } = $props();

	const isAdmin = $derived(!!auth.user?.isAdmin);
	const groups = $derived(visibleGroups(isAdmin));
	const id = $derived(normalizeArea(area));
	const entry = $derived(findEntry(id));
	const denied = $derived(!!entry?.adminOnly && !isAdmin);
	const unknown = $derived(id !== undefined && !entry);
	/** The section the address names, when it is not simply the page itself. */
	const target = $derived(entry && id !== entry.id && !denied ? id : undefined);
	setContext('settings.sectionTitles', () => entry?.sections.map((s) => t(s.label)) ?? []);
	let query = $state('');
	/** A server-wide warning shows once per page, in its first settings form. */
	const firstServerSection = $derived(entry?.sections.find((s) => SERVER_CATEGORY_BY_ENTRY[s.id] && s.id !== 'verwaltung-claude-api')?.id);
	const found = $derived(searchSettings(groups, query, t));

	function open(e: MouseEvent, to: string | undefined) {
		if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
		e.preventDefault();
		query = '';
		// Same address again (the person scrolled away): jump once more without a new history entry.
		if (to !== undefined && to === id) show(to);
		else onarea(to);
	}

	let root: HTMLElement | undefined = $state();
	let content: HTMLElement | undefined = $state();
	let stopHolding = () => {};
	/**
	 * Jumps to a section (or the top of the page) and keeps it there while the sections above are still loading,
	 * until the person scrolls, taps or types, or the window is resized.
	 */
	function show(area: string) {
		stopHolding();
		const el = content?.querySelector<HTMLElement>(`[data-section="${CSS.escape(area)}"]`);
		if (!content || !el || findEntry(area)?.id === area) {
			root?.scrollIntoView({ block: 'start' });
			return;
		}
		const jump = () => el.scrollIntoView({ block: 'start' });
		jump();
		el.querySelector<HTMLElement>('h3')?.focus({ preventScroll: true });
		const observer = new ResizeObserver(jump);
		observer.observe(content);
		// A resize also ends it: the observer would take the new layout for late content and pull the person back.
		const events = ['wheel', 'touchstart', 'pointerdown', 'keydown', 'resize'] as const;
		const timer = setTimeout(() => stopHolding(), 5000);
		stopHolding = () => {
			clearTimeout(timer);
			observer.disconnect();
			for (const name of events) window.removeEventListener(name, stopHolding, true);
			stopHolding = () => {};
		};
		for (const name of events) window.addEventListener(name, stopHolding, { capture: true, passive: true });
	}
	$effect(() => {
		const area = id;
		if (!area || !content) return;
		untrack(() => show(area));
		return () => stopHolding();
	});
	// Long lists (admins see every group): keep the active entry in view, not below the list's edge (f-b9ea9a80 B6).
	// Until the page scrolls, the list starts lower than where it sticks; the bottom padding lets the last entries scroll up into view.
	let nav: HTMLElement | undefined = $state();
	$effect(() => {
		void entry;
		void groups;
		const el = nav?.querySelector<HTMLElement>('[aria-current="page"]');
		if (!nav || !el || nav.scrollHeight <= nav.clientHeight) return;
		const box = nav.getBoundingClientRect();
		const r = el.getBoundingClientRect();
		// What one sees of the list ends at the window or at a scrolling area around it, whichever is higher.
		let bottom = Math.min(box.bottom, window.innerHeight);
		for (let n = nav.parentElement; n; n = n.parentElement)
			if (getComputedStyle(n).overflowY !== 'visible') bottom = Math.min(bottom, n.getBoundingClientRect().bottom);
		if (r.top < box.top || r.bottom > bottom) nav.scrollTop += r.top - box.top - (bottom - box.top - r.height) / 2;
	});
	const item = 'flex min-h-10 w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-sm transition-colors hover:bg-muted aria-[current=page]:bg-ui-accent-soft aria-[current=page]:text-ui-accent-ink aria-[current=page]:font-medium';
</script>

{#snippet body(id: string)}
	{#if id === 'profil'}
		<ProfilePage />
	{:else if id === 'passkeys'}
		<PasskeysPage />
	{:else if id === 'wiederherstellung'}
		<RecoveryPage />
	{:else if id === 'sitzungen'}
		<SessionsPage />
	{:else if id === 'darstellung'}
		<AppearanceSettings />
	{:else if id === 'benachrichtigungen'}
		<NotificationSettings />
	{:else if id === 'email'}
		<EmailSettings />
	{:else if id === 'berechtigungen'}
		<AccessOverview onopen={onarea} {onproject} />
	{:else if id === 'teams'}
		<TeamsView />
	{:else if id === 'agenten'}
		<AgentsView />
	{:else if id === 'verbindungen'}
		<ConnectionsPage onopen={onarea} />
	{:else if id === 'projektgruppen'}
		<ProjectGroupsPage />
	{:else if id === 'github'}
		<GitHubPage />
	{:else if id === 'webhook'}
		<WebhookPage />
	{:else if id === 'mcp'}
		<ClaudeConnect />
	{:else if id === 'daten'}
		<DataPage />
	{:else if id === 'verwaltung-konten'}
		<AdminAccounts />
	{:else if id === 'verwaltung-einladungen'}
		<AdminInvitations />
	{:else if id === 'verwaltung-assistent'}
		<AdminAssistant />
	{:else if id === 'verwaltung-server'}
		<ServerOverview />
	{:else if id && SERVER_CATEGORY_BY_ENTRY[id]}
		{#if id === 'verwaltung-claude-api'}
			<!-- Projects are released by name here, not as IDs in the generated form (f-b9ea9a80 B1). -->
			<AssistantUsage />
		{:else}
			<ServerSettingsPage category={SERVER_CATEGORY_BY_ENTRY[id]} lastError={id === firstServerSection} />
			{#if id === 'verwaltung-stimme'}<VoiceLocalOnlyProjects />{/if}
		{/if}
	{:else if id === 'verwaltung-system'}
		<AdminInfo kind="system" />
	{:else if id === 'erste-schritte'}
		<StartPage onsettings={() => onarea(undefined)} />
	{:else if id === 'tastaturkuerzel'}
		<KeysPage />
	{:else if id === 'agentenhandbuch'}
		<ManualPage />
	{:else if id === 'ueber'}
		<AboutPage />
	{/if}
{/snippet}

<section bind:this={root} class="flex scroll-mt-20 flex-col gap-4" data-testid="settings-hub">
	<PageHeader
		title={entry && !denied ? t(entry.label) : t('settings.title')}
		description={entry && !denied ? t(entry.description) : t('settings.landing.intro')}
		testid="view-heading"
	/>

	<div class="grid gap-6 lg:grid-cols-[15rem_minmax(0,1fr)]">
		<nav bind:this={nav} class={['flex-col gap-3 lg:sticky lg:top-16 lg:max-h-[calc(100dvh-5rem)] lg:self-start lg:overflow-y-auto lg:pb-32', id !== undefined ? 'hidden lg:flex' : 'flex']} aria-label={t('settings.nav')} data-testid="settings-nav">
			<Input type="search" bind:value={query} placeholder={t('settings.search')} aria-label={t('settings.search')} data-testid="settings-search" />
			{#if query.trim()}
				<ul class="flex flex-col gap-0.5" data-testid="settings-search-results">
					{#each found as e (e.id)}
						<li>
							<a class={item} href={settingsPath(e.id)} onclick={(ev) => open(ev, e.id)}>
								<span class="flex min-w-0 flex-col"><span>{t(e.label)}</span><span class="text-muted-foreground text-xs font-normal">{t(findEntry(e.id)!.label)}</span></span>
							</a>
						</li>
					{:else}
						<li class="text-muted-foreground px-2.5 text-sm">{t('settings.search.empty')}</li>
					{/each}
				</ul>
			{:else}
				{#each groups as g (g.id)}
					<section aria-label={t(g.label)} data-testid="settings-group-{g.id}">
						<h3 class="text-muted-foreground px-2.5 pb-1 text-xs font-semibold tracking-wide uppercase">{t(g.label)}</h3>
						<ul class="flex flex-col gap-0.5">
							{#each g.entries as e (e.id)}
								<li>
									<a class={item} href={settingsPath(e.id)} aria-current={entry?.id === e.id ? 'page' : undefined} data-testid="settings-link-{e.id}" onclick={(ev) => open(ev, e.id)}>
										<span class="flex min-w-0 flex-1 flex-col">
											<span class="truncate">{t(e.label)}{#if e.id === 'teams' && workspace.invitations.length > 0} <span class="bg-ui-accent text-ui-accent-foreground ml-1 rounded-full px-1.5 text-xs font-semibold" data-testid="settings-teams-invitations"  title={t('user.invitations', { count: workspace.invitations.length })}><span aria-hidden="true">{workspace.invitations.length}</span><span class="sr-only">{t('user.invitations', { count: workspace.invitations.length })}</span></span>{/if}</span>
											<span class="text-muted-foreground text-xs font-normal lg:hidden">{t(e.description)}</span>
										</span>
										<ChevronRight class="text-muted-foreground size-4 shrink-0 lg:hidden" aria-hidden="true" />
									</a>
									<!-- Desktop: the sections of the open page are listed right under its entry, so there is only one list to choose from. -->
									{#if entry?.id === e.id && e.sections.length > 1}
										<ul class="mt-0.5 mb-1 ml-3 hidden flex-col gap-0.5 border-l pl-2 lg:flex" data-testid="settings-sub">
											{#each e.sections as sec (sec.id)}
												<li>
													<a class="text-muted-foreground hover:text-foreground aria-[current=location]:text-ui-accent-ink flex min-h-8 items-center rounded-md px-2 text-[13px] aria-[current=location]:font-semibold" href={settingsPath(sec.id)} aria-current={target === sec.id ? 'location' : undefined} data-testid="settings-sub-{sec.id}" onclick={(ev) => open(ev, sec.id)}>{t(sec.label)}</a>
												</li>
											{/each}
										</ul>
									{/if}
								</li>
							{/each}
						</ul>
					</section>
				{/each}
			{/if}
		</nav>

		<div bind:this={content} class={['flex min-w-0 flex-col gap-4', id === undefined && 'hidden lg:flex']} data-testid="settings-content">
			{#if id !== undefined}
				<a class="text-muted-foreground hover:text-foreground inline-flex min-h-11 w-fit items-center gap-1 text-sm lg:hidden" href="/settings" data-testid="settings-back" onclick={(ev) => open(ev, undefined)}>
					<ChevronLeft class="size-4" aria-hidden="true" />{t('settings.back')}
				</a>
			{/if}
			{#if unknown}
				<p class="bg-muted/60 rounded-lg px-3 py-2 text-sm" data-testid="settings-notfound">{t('settings.notFound')}</p>
			{:else if denied}
				<p class="bg-muted/60 rounded-lg px-3 py-2 text-sm" data-testid="admin-denied">{t('settings.denied')}</p>
			{:else if id === undefined}
				<div class="grid gap-6" data-testid="settings-landing">
					{#each groups as g (g.id)}
						<section aria-label={t(g.label)}>
							<h3 class="mb-2 text-sm font-semibold">{t(g.label)}</h3>
							<ul class="grid gap-2 lg:grid-cols-2">
								{#each g.entries as e (e.id)}
									<li>
										<a class="bg-card hover:bg-muted flex h-full flex-col gap-0.5 rounded-xl border p-3 shadow-card transition-colors" href={settingsPath(e.id)} data-testid="settings-card-{e.id}" onclick={(ev) => open(ev, e.id)}>
											<span class="text-sm font-medium">{t(e.label)}</span>
											<span class="text-muted-foreground text-[13px]">{t(e.description)}</span>
										</a>
									</li>
								{/each}
							</ul>
						</section>
					{/each}
				</div>
			{:else if entry}
				{#if entry.sections.length > 1}
					<nav class="flex flex-wrap gap-1.5 lg:hidden" aria-label={t('settings.jump')} data-testid="settings-jump">
						{#each entry.sections as s (s.id)}
							<a class="bg-card hover:bg-muted inline-flex min-h-9 items-center rounded-full border px-3 text-[13px] font-medium transition-colors aria-[current=location]:bg-ui-accent-soft aria-[current=location]:text-ui-accent-ink" href={settingsPath(s.id)} aria-current={target === s.id ? 'location' : undefined} data-testid="settings-jump-{s.id}" onclick={(ev) => open(ev, s.id)}>{t(s.label)}</a>
						{/each}
					</nav>
				{/if}
				{#each entry.sections as s (s.id)}
					<section class="flex min-w-0 scroll-mt-20 flex-col gap-3 not-first-of-type:border-t not-first-of-type:pt-6" aria-labelledby="settings-title-{slugOfEntry(s.id)}" data-section={s.id} data-testid="settings-section-{s.id}">
						<!-- Focused by a jump only, so without the glowing focus box. -->
						<h3 id="settings-title-{slugOfEntry(s.id)}" class="text-lg font-semibold tracking-tight outline-none focus-visible:shadow-none!" tabindex="-1" data-testid="settings-section-title">{t(s.label)}</h3>
						{@render body(s.id)}
					</section>
				{/each}
				<!-- Room below the last section, so that a jump can put any section at the top. -->
				{#if target}<div class="min-h-[60dvh]" aria-hidden="true"></div>{/if}
			{/if}
		</div>
	</div>
</section>

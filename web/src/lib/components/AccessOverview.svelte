<script lang="ts">
	import LoadFailed from '#lib/components/app/LoadFailed.svelte';
	import LoadingPlaceholder from '#lib/components/LoadingPlaceholder.svelte';
	import { api, ApiError, type OAuthGrant, type Passkey, type RunnerDevice, type SessionInfo } from '#lib/api.js';
	import { loadManagedGrants, sharedByMe } from '#lib/accessOverview.js';
	import { sharedWithMe, roleOf } from '#lib/access.js';
	import { auth } from '#lib/auth.svelte.js';
	import { untrack } from 'svelte';
	import { t, type MessageKey } from '#lib/i18n/index.js';
	import { attempt } from '#lib/notice.svelte.js';
	import { ui } from '#lib/ui.svelte.js';
	import { workspace } from '#lib/workspace.svelte.js';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import type { ProjectGrant } from '#lib/api.js';

	/** Account > "Berechtigungen & Zugriff": one place for teams, shared projects, invitations, apps/agents and sign-in. */
	let { onopen, onproject }: { onopen: (area: string) => void; onproject: (projectID: string) => void } = $props();

	let oauth = $state<OAuthGrant[]>([]);
	let devices = $state<RunnerDevice[]>([]);
	let passkeys = $state<Passkey[]>([]);
	let sessions = $state<SessionInfo[]>([]);
	let grants = $state<Map<string, ProjectGrant[]>>(new Map());
	/** Nothing is said about who has access before all of it is known. */
	let loaded = $state(false);
	let failed = $state(false);

	async function load() {
		// This section sits below the team list, which says itself when the teams cannot be read.
		await Promise.all([workspace.reloadTeams().catch(() => undefined), workspace.reloadProjects()]);
		const [o, d, p, s, g] = await Promise.all([api.listOAuthGrants(), api.listDevices(), api.listPasskeys(), api.listSessions(), loadManagedGrants(workspace.projects, { strict: true })]);
		[oauth, devices, passkeys, sessions, grants] = [o, d, p, s, g];
		loaded = true;
		failed = false;
	}
	// A failed first load is said in the section itself; a failed reload keeps what is shown and says so above the page.
	const reload = () =>
		attempt(() =>
			load().catch((e) => {
				if (loaded || (e instanceof ApiError && e.isUnauthorized)) throw e;
				failed = true;
			})
		);
	function retry() {
		failed = false;
		return reload();
	}
	$effect(() => {
		void ui.accessTick;
		untrack(reload);
	});

	const incoming = $derived(sharedWithMe(workspace.projects).filter((p) => !workspace.projects.some((x) => x.id === p.parentID && !x.isOwner)));
	const outgoing = $derived(sharedByMe(workspace.projects, grants));
	const activeOAuth = $derived(oauth.filter((g) => !g.revoked));
	const activeDevices = $derived(devices.filter((d) => !d.revokedAt));
	const activePasskeys = $derived(passkeys.filter((p) => !p.revokedAt));
	const accept = (teamID: string) =>
		attempt(async () => { await api.acceptTeam(teamID); await load(); ui.accessTick++; }, load);
	const decline = (teamID: string) =>
		attempt(async () => { await api.removeTeamMember(teamID, auth.user!.id); await load(); ui.accessTick++; }, load);
	const names = (list: ProjectGrant[]) => list.map((g) => g.principalName?.trim() || g.principalID.slice(0, 8));
</script>

<section class="flex flex-col gap-4" data-testid="access-overview">
	<p class="text-muted-foreground max-w-2xl text-sm">{t('access.intro')} <a class="text-foreground underline underline-offset-2" href="https://magicalwig34653.github.io/todo/berechtigungen.html" target="_blank" rel="noopener noreferrer">{t('access.docs')}</a></p>

	{#if workspace.invitations.length > 0}
		<div class="surface-module flex flex-col gap-2 rounded-2xl p-4 sm:p-5" data-testid="access-invitations">
			<h3 class="label-mono">{t('access.invitations')}</h3>
			{#each workspace.invitations as m (m.id)}
				<div class="flex flex-wrap items-center gap-2 surface-well rounded-xl p-3 text-sm">
					<span class="flex-1">{t('teams.invitedTo', { name: m.teamName ?? t('teams.unknownTeam') })}</span>
					<Button size="sm" waits onclick={() => accept(m.teamID)}>{t('teams.accept')}</Button>
					<Button size="sm" variant="ghost" waits onclick={() => decline(m.teamID)}>{t('teams.decline')}</Button>
				</div>
			{/each}
		</div>
	{/if}

	{#if failed}
		<LoadFailed text={t('common.loadFailed')} onretry={retry} testid="access-overview-failed" />
	{:else if !loaded}
		<LoadingPlaceholder label={t('access.sharedByMe.loading')} testid="access-overview-loading" blocks={['col-span-2 h-20', 'col-span-2 h-20']} />
	{:else}
	<div class="surface-module flex flex-col gap-2 rounded-2xl p-4 sm:p-5" data-testid="access-shared-with-me">
		<h3 class="label-mono">{t('access.sharedWithMe')}</h3>
		{#if incoming.length === 0}<p class="text-muted-foreground text-sm">{t('access.sharedWithMe.empty')}</p>{/if}
		<ul class="flex flex-col gap-1.5">
			{#each incoming as p (p.id)}
				<li class="flex flex-wrap items-center gap-2 text-sm" data-testid="access-incoming">
					<Button variant="link" class="h-auto min-h-8 min-w-0 flex-1 justify-start px-0 underline" onclick={() => onproject(p.id)}><span class="truncate">{p.name}</span></Button>
					{#if p.ownerName}<span class="text-muted-foreground text-xs">{t('access.sharedWithMe.from', { name: p.ownerName })}</span>{/if}
					<Badge variant="accent" title={t(`access.roleHelp.${roleOf(p)}` as MessageKey)}>{t(`sharing.role.${roleOf(p)}` as MessageKey)}</Badge>
				</li>
			{/each}
		</ul>
	</div>

	<div class="surface-module flex flex-col gap-2 rounded-2xl p-4 sm:p-5" data-testid="access-shared-by-me">
		<h3 class="label-mono">{t('access.sharedByMe')}</h3>
		{#if outgoing.length === 0}<p class="text-muted-foreground text-sm">{t('access.sharedByMe.empty')}</p>{/if}
		<ul class="flex flex-col gap-1.5">
			{#each outgoing as o (o.project.id)}
				<li class="flex flex-wrap items-center gap-2 text-sm" data-testid="access-outgoing">
					<Button variant="link" class="h-auto min-h-8 min-w-0 flex-1 basis-40 justify-start px-0 underline" onclick={() => onproject(o.project.id)}><span class="truncate">{o.project.name}</span></Button>
					<span class="text-muted-foreground basis-full text-xs sm:basis-auto">{t('access.sharedByMe.who', { names: names(o.grants).join(', ') })}</span>
				</li>
			{/each}
		</ul>
	</div>

	<div class="surface-module flex flex-col gap-2 rounded-2xl p-4 sm:p-5" data-testid="access-apps">
		<h3 class="label-mono">{t('access.apps')}</h3>
		<p class="text-muted-foreground text-xs">{t('access.apps.hint')}</p>
		<div class="flex flex-wrap items-center gap-2 text-sm">
			<span class="flex-1">{t('access.apps.oauth')}: <strong>{activeOAuth.length === 0 ? t('access.apps.none') : t('access.apps.oauthCount', { count: activeOAuth.length })}</strong></span>
			<Button size="sm" variant="outline" class="h-auto min-h-8 max-w-full whitespace-normal" onclick={() => onopen('verbindungen')}>{t('access.apps.manageOauth')}</Button>
		</div>
		<div class="flex flex-wrap items-center gap-2 text-sm">
			<span class="flex-1">{t('access.apps.runners')}: <strong>{activeDevices.length === 0 ? t('access.apps.none') : t('access.apps.runnersCount', { count: activeDevices.length })}</strong></span>
			<Button size="sm" variant="outline" class="h-auto min-h-8 max-w-full whitespace-normal" onclick={() => onopen('agenten')}>{t('access.apps.manageRunners')}</Button>
		</div>
	</div>

	<div class="surface-module flex flex-col gap-2 rounded-2xl p-4 sm:p-5" data-testid="access-security">
		<h3 class="label-mono">{t('access.security')}</h3>
		<div class="flex flex-wrap items-center gap-2 text-sm">
			<span class="flex-1">{t('access.security.passkeys')}: <strong>{activePasskeys.length}</strong> · {t('access.security.sessions')}: <strong>{sessions.length}</strong></span>
			<Button size="sm" variant="outline" class="h-auto min-h-8 max-w-full whitespace-normal" onclick={() => onopen('anmeldung')}>{t('access.security.manage')}</Button>
		</div>
	</div>
	{/if}
</section>

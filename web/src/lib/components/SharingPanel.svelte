<script lang="ts">
	import { LockNote } from '#lib/components/ui/lock-note/index.js';
	import { whoSentence } from '#lib/lockSentences.js';
	import LoadFailed from './app/LoadFailed.svelte';
	import { untrack } from 'svelte';
	import { Select } from '#lib/components/ui/select/index.js';
	import { api, ApiError, type AgentStartRule, type EffectiveVisibility, type OAuthGrant, type PrincipalType, type Project, type ProjectConnection, type ProjectGrant, type Role, type Team, type TeamMembership } from '#lib/api.js';
	import { accessRows, hasRole, ROLES, whoCanSee, type AccessRow } from '#lib/access.js';
	import { AGENT_START_RULES, agentStartSentence } from '#lib/agentStart.js';
	import { auth } from '#lib/auth.svelte.js';
	import { connectionName, connectionsForProject, scopeList } from '#lib/oauth.js';
	import { t, type MessageKey } from '#lib/i18n/index.js';
	import { instant } from '#lib/instant.svelte.js';
	import { attempt } from '#lib/notice.svelte.js';
	import { ui } from '#lib/ui.svelte.js';
	import { workspace } from '#lib/workspace.svelte.js';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Checkbox } from '#lib/components/ui/checkbox/index.js';
	import { Radio } from '#lib/components/ui/radio/index.js';
	import Avatar from './app/Avatar.svelte';
	import LoadingPlaceholder from './LoadingPlaceholder.svelte';
	import PersonPicker from './PersonPicker.svelte';
	import RoleChip from './RoleChip.svelte';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import CornerLeftUp from '@lucide/svelte/icons/corner-left-up';
	import Bot from '@lucide/svelte/icons/bot';

	/** Share dialog content: who has access with which role, add/change/remove, inheritance, effective visibility, ownership. */
	let { project, onchanged, onopen, onclose, onsettings }: { project: Project; onchanged: () => unknown; onopen?: (id: string) => void; onclose?: () => void; onsettings?: (area: string) => void } = $props();

	const roleName = (r: Role) => t(`sharing.role.${r}` as MessageKey);
	const roleHelp = (r: Role) => t(`access.roleHelp.${r}` as MessageKey);
	const denied = (e: unknown) => e instanceof ApiError && (e.status === 403 || e.status === 404);

	let vis = $state<EffectiveVisibility | null>(null);
	/** Shares of this project and those its parents pass down. */
	let shares = $state<ProjectGrant[]>([]);
	let teams = $state<Team[]>([]);
	let teamMembers = $state<Record<string, TeamMembership[]>>({});
	const canManage = $derived(hasRole(vis?.role, 'manage'));
	let loaded = $state(false);
	/** The first load failed: without this the list would look as if only the owner had access. */
	let failed = $state(false);
	let grants = $state<OAuthGrant[]>([]);
	/** Connections that reach this project, with the person they belong to. */
	let projectConns = $state<ProjectConnection[]>([]);
	let connectionID = $state('');

	/** What the add form adds: a person, a team or one of the viewer's own MCP connections. */
	let type = $state<PrincipalType | 'connection'>('person');
	let personID = $state('');
	let pickerKey = $state(0);
	let teamID = $state('');
	let role = $state<Role>('edit');
	let removingKey = $state<string | null>(null);
	let info = $state<string | null>(null);

	let transferOpen = $state(false);
	let transferType = $state<PrincipalType>('person');
	let transferPerson = $state('');
	let transferTeam = $state('');
	let transferKey = $state(0);

	/** Only the newest load may write: a slower, older one must not bring back data from before a change. */
	let loadSeq = 0;
	async function load() {
		const mine = ++loadSeq;
		failed = false;
		try {
			await read(mine);
		} catch (e) {
			if (mine === loadSeq) failed = true;
			throw e;
		}
	}
	/** A failed first load is said in the list itself; only later failures need the notice. */
	const show = () => (untrack(() => loaded) ? attempt(load) : load().catch(() => {}));
	async function read(mine: number) {
		const stale = () => mine !== loadSeq;
		const [nextVis, nextTeams, nextGrants, nextShares, nextConns] = await Promise.all([
			api.visibility(project.id), api.listTeams(), api.listOAuthGrants().catch(() => [] as OAuthGrant[]), api.listAccess(project.id), api.listProjectConnections(project.id)
		]);
		if (stale()) return;
		vis = nextVis;
		teams = nextTeams;
		grants = nextGrants;
		shares = nextShares;
		projectConns = nextConns;
		await loadMembers();
		if (stale()) return;
		loaded = true;
	}
	/** Members of every team that matters here (owner, grants); teams the viewer is not in stay unknown. */
	async function loadMembers() {
		const ids = new Set<string>();
		if (project.ownerType === 'team' && project.ownerID) ids.add(project.ownerID);
		for (const g of shares) if (g.principalType === 'team') ids.add(g.principalID);
		const next: Record<string, TeamMembership[]> = {};
		await Promise.all([...ids].map(async (id) => {
			try {
				next[id] = await api.teamMembers(id);
			} catch (e) {
				if (!denied(e)) throw e;
			}
		}));
		teamMembers = next;
	}
	/** Primitive on purpose: a live refresh replaces the object, the effects below must only rerun for another id. */
	const projectKey = $derived(project.id);
	$effect(() => {
		void projectKey;
		void ui.accessTick;
		void show();
	});

	const unknownName = (g: ProjectGrant) => `${t(g.principalType === 'team' ? 'share.teamBadge' : 'sharing.person')} ${g.principalID.slice(0, 8)}`;
	const rows = $derived<AccessRow[]>(accessRows(shares, unknownName));
	const owner = $derived(project.ownerID && project.ownerType ? { type: project.ownerType, id: project.ownerID, name: project.ownerName?.trim() || project.ownerID.slice(0, 8) } : undefined);
	const who = $derived(
		whoCanSee({
			owner,
			rows,
			teamMembers,
			labels: { owner: t('share.viaOwner'), direct: t('share.viaDirect'), team: (name) => t('share.viaTeam', { name }), inherited: (name) => t('share.viaInherited', { name: name ?? t('share.inheritedHidden') }) }
		})
	);
	const myID = $derived(auth.user?.id);
	/** Own connections that do not reach this project yet (candidates for the add form). */
	const available = $derived(connectionsForProject(grants, project.id).filter((c) => !c.allowed).map((c) => c.grant));

	/** Rights wait for the server and for the list of this dialog; the lists of the page follow in the background. */
	const changed = () => {
		ui.accessTick++;
		instant.refresh([onchanged]);
	};
	/** What is on its way: the pressed key shows it, and nothing else is sent meanwhile. */
	let busy = $state<string | null>(null);
	async function waitFor(key: string, action: () => Promise<unknown>, refresh: () => Promise<unknown> = load) {
		if (busy) return false;
		busy = key;
		try {
			return await attempt(action, refresh);
		} finally {
			busy = null;
		}
	}
	async function add(e: Event) {
		e.preventDefault();
		info = null;
		const id = type === 'person' ? personID.trim() : type === 'team' ? teamID : connectionID;
		if (!id) return;
		await waitFor('add', async () => {
			if (type === 'connection') {
				await api.addProjectConnection(project.id, id);
				connectionID = '';
				info = t('share.conn.addDone');
				await load();
				changed();
				return;
			}
			await api.putGrant(project.id, type, id, role);
			// Reset the form right away: the reloads below must not wipe what is typed next.
			personID = '';
			teamID = '';
			pickerKey++;
			info = t('share.addDone');
			await load();
			changed();
		});
	}
	async function removeConnection(c: ProjectConnection) {
		if (await waitFor(`conn:${c.grantID}`, async () => { await api.removeProjectConnection(project.id, c.grantID); await load(); changed(); })) removingKey = null;
	}
	const changeRole = (r: AccessRow, next: Role) =>
		waitFor(r.key, async () => { await api.putGrant(project.id, r.principal.type, r.principal.id, next); await load(); changed(); });
	async function remove(r: AccessRow) {
		if (!r.grantID) return;
		if (await waitFor(r.key, async () => { await api.deleteGrant(project.id, r.grantID!); await load(); changed(); })) removingKey = null;
	}
	const toggleInherit = () =>
		waitFor('inherit', async () => {
			if (!vis) return;
			vis = await api.setInheritance(project, !vis.inherits);
			await load();
			changed();
		}, async () => { changed(); await load(); });
	let agentStartSaving = $state(false);
	let agentStartSaved = $state(false);
	async function setAgentStart(rule: AgentStartRule) {
		agentStartSaving = true;
		agentStartSaved = false;
		// Also after a refusal: the choice shown must be the one that counts.
		const again = async () => { changed(); await load(); };
		agentStartSaved = await attempt(async () => { vis = await api.setAgentStart(project, rule); changed(); }, again);
		agentStartSaving = false;
	}
	async function transfer(e: Event) {
		e.preventDefault();
		const id = transferType === 'person' ? transferPerson.trim() : transferTeam;
		if (!id) return;
		if (await waitFor('transfer', async () => { await api.transferOwner(project, transferType, id); changed(); }, async () => { changed(); await load(); })) {
			transferOpen = false;
			onclose?.();
		}
	}
	function openParent(id: string) {
		onopen?.(id);
		onclose?.();
	}
</script>

<section class="flex flex-col gap-5" data-testid="sharing-panel">
	{#if vis}
		<div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm" data-testid="visibility">
			<RoleChip {project} />
			<span class="text-muted-foreground text-xs">
				<span class="sr-only">{t('sharing.yourRole')}:</span>
				<strong class="text-foreground font-medium" data-testid="my-role">{vis.role ? roleName(vis.role) : t('sharing.noRole')}</strong>
				– {vis.role ? roleHelp(vis.role) : ''}
			</span>
		</div>
	{/if}

	<div class="flex flex-col gap-2">
		<h3 class="label-mono">{t('share.people')}</h3>
		<ul class="flex flex-col gap-1.5">
			{#if owner}
				<li class="flex flex-wrap items-center gap-2 surface-well rounded-xl p-3 text-sm" data-testid="owner-row">
					<Avatar name={owner.name} userID={owner.id} team={owner.type === 'team'} />
					<span class="min-w-0 flex-1 truncate font-medium">{owner.name}{#if owner.type === 'person' && owner.id === myID}&nbsp;<span class="text-muted-foreground font-normal">({t('share.you')})</span>{/if}</span>
					<Badge variant="accent">{t('share.owner')}</Badge>
					{#if owner.type === 'team'}<Badge variant="outline">{t('share.teamBadge')}</Badge>{/if}
				</li>
			{/if}
			{#each rows as r (r.key)}
				<li class="flex flex-wrap items-center gap-2 surface-well rounded-xl p-3 text-sm" data-testid={r.inheritedFrom ? 'grant-inherited' : 'grant'}>
					<Avatar name={r.principal.name} userID={r.principal.id} team={r.principal.type === 'team'} />
					<span class="min-w-0 flex-1 basis-32">
						<span class="block truncate font-medium" data-testid="grant-name">{r.principal.name}{#if r.principal.type === 'person' && r.principal.id === myID}&nbsp;<span class="text-muted-foreground font-normal">({t('share.you')})</span>{/if}</span>
						{#if r.inheritedFrom}
							<span class="text-muted-foreground flex flex-wrap items-center gap-1 text-xs" title={t('share.inheritedHint')}>
								{t('share.inheritedFrom')}
								{#if r.inheritedFrom.id}<Button variant="link" size="xs" class="h-auto min-w-0 shrink justify-start gap-0.5 px-0 text-left whitespace-normal underline [overflow-wrap:anywhere]" data-testid="grant-parent-link" aria-label={t('share.openParent', { name: r.inheritedFrom.name ?? '' })} onclick={() => openParent(r.inheritedFrom!.id!)}>
									<CornerLeftUp class="size-3" aria-hidden="true" />{r.inheritedFrom.name}
								</Button>{:else}{t('share.inheritedHidden')}{/if}
							</span>
						{/if}
					</span>
					{#if r.principal.type === 'team'}<Badge variant="outline">{t('share.teamBadge')}</Badge>{/if}
					{#if r.inheritedFrom || !canManage}
						<span class="text-sm" title={r.inheritedFrom ? t('share.inheritedHint') : roleHelp(r.role)} data-testid="grant-role-static">{roleName(r.role)}</span>
					{:else}
						<Select class="w-40" aria-label={t('share.roleOf', { name: r.principal.name })} value={r.role} disabled={busy === r.key} onchange={(e) => changeRole(r, e.currentTarget.value as Role)} data-testid="grant-role">
							{#each ROLES as x (x)}<option value={x}>{roleName(x)}</option>{/each}
						</Select>
						<Button size="icon-sm" variant="ghost" aria-label={t('share.removeTitle', { name: r.principal.name })} title={t('share.remove')} data-testid="grant-remove" onclick={() => (removingKey = r.key)}>
							<Trash2 aria-hidden="true" />
						</Button>
					{/if}
					{#if removingKey === r.key}
						<div class="bg-muted/60 flex basis-full flex-wrap items-center gap-2 rounded-md p-2" data-testid="grant-remove-confirm">
							<span class="flex-1 basis-48">{t('share.removeConfirm', { name: r.principal.name, project: project.name })}</span>
							<Button size="sm" variant="destructive" loading={busy === r.key} onclick={() => remove(r)}>{t('share.removeConfirmYes')}</Button>
							<Button size="sm" variant="ghost" onclick={() => (removingKey = null)}>{t('common.cancel')}</Button>
						</div>
					{/if}
				</li>
			{/each}
			{#each projectConns as c (c.grantID)}
				<li class="flex flex-wrap items-center gap-2 surface-well rounded-xl p-3 text-sm" data-testid="mcp-connection">
					<span class="bg-muted text-muted-foreground inline-flex size-8 shrink-0 items-center justify-center rounded-full" aria-hidden="true"><Bot class="size-4" /></span>
					<span class="min-w-0 flex-1 basis-40">
						<span class="block font-medium [overflow-wrap:anywhere]" data-testid="mcp-connection-name">{t('share.conn.line', { name: c.name })}{#if !c.isOwn}&nbsp;<span class="text-muted-foreground font-normal">{t('share.conn.of', { owner: c.ownerName ?? '' })}</span>{/if}</span>
						{#if c.scopes.length > 0}<span class="text-muted-foreground block text-xs [overflow-wrap:anywhere]">{scopeList(c.scopes)}</span>{/if}
					</span>
					<Badge variant="outline" data-testid="mcp-badge">{t('share.conn.badge')}</Badge>
					{#if c.role}<span class="text-sm" title={t('share.conn.capHint')} data-testid="mcp-role">{roleName(c.role)}</span>{/if}
					{#if canManage || c.isOwn}
						<Button size="icon-sm" variant="ghost" aria-label={t('share.conn.removeTitle', { name: c.name })} title={t('share.remove')} data-testid="mcp-remove" onclick={() => (removingKey = `conn:${c.grantID}`)}>
							<Trash2 aria-hidden="true" />
						</Button>
					{/if}
					{#if removingKey === `conn:${c.grantID}`}
						<div class="bg-muted/60 flex basis-full flex-wrap items-center gap-2 rounded-md p-2" data-testid="mcp-remove-confirm">
							<span class="flex-1 basis-48">{t('share.conn.removeConfirm', { name: c.name, project: project.name })}</span>
							<Button size="sm" variant="destructive" loading={busy === `conn:${c.grantID}`} onclick={() => removeConnection(c)}>{t('share.removeConfirmYes')}</Button>
							<Button size="sm" variant="ghost" onclick={() => (removingKey = null)}>{t('common.cancel')}</Button>
						</div>
					{/if}
				</li>
			{/each}
		</ul>
		{#if !loaded && failed}
			<LoadFailed text={t('share.peopleFailed')} onretry={show} testid="access-failed" />
		{:else if !loaded}
			<LoadingPlaceholder label={t('share.peopleLoading')} testid="access-loading" blocks={['col-span-2 h-14', 'col-span-2 h-14']} />
		{/if}
		{#if loaded && rows.length === 0}<p class="text-muted-foreground text-xs">{t(canManage ? 'share.listEmpty' : 'share.listEmptyReader')}</p>{/if}
		{#if loaded && owner?.type === 'team'}<p class="text-muted-foreground text-xs">{t('share.ownerTeam', { name: owner.name })}</p>{/if}
		{#if loaded && !canManage}<LockNote class="bg-muted/60 rounded-lg px-3 py-2" testid="no-manage" sentence={owner ? t('share.noManageNamed', { name: owner.name }) : t('share.noManage')} />{/if}
	</div>

	{#if canManage}
		<form class="surface-well flex flex-col gap-2 rounded-xl p-3" onsubmit={add} aria-label={t('share.addTitle')}>
			<h3 class="label-mono">{t('share.addTitle')}</h3>
			<div class="flex flex-wrap items-start gap-2">
				<Select class="w-32" aria-label={t('sharing.principalType')} bind:value={type}>
					<option value="person">{t('sharing.person')}</option>
					<option value="team">{t('sharing.team')}</option>
					<option value="connection">{t('share.conn.type')}</option>
				</Select>
				{#if type === 'person'}
					{#key pickerKey}<PersonPicker bind:value={personID} idLabel={t('sharing.personID')} />{/key}
				{:else if type === 'connection'}
					<Select class="min-w-40 flex-1" aria-label={t('share.conn.pick')} bind:value={connectionID} data-testid="connection-pick">
						<option value="">{t('share.conn.pick')}</option>
						{#each available as g (g.id)}<option value={g.id}>{connectionName(g)}</option>{/each}
					</Select>
				{:else}
					<Select class="min-w-40 flex-1" aria-label={t('sharing.team')} bind:value={teamID}>
						<option value="">{t('sharing.pickTeam')}</option>
						{#each teams as team (team.id)}<option value={team.id}>{team.name}</option>{/each}
					</Select>
				{/if}
				{#if type !== 'connection'}
					<Select class="w-40" aria-label={t('share.addRole')} bind:value={role}>
						{#each ROLES as r (r)}<option value={r}>{roleName(r)}</option>{/each}
					</Select>
				{/if}
				<Button type="submit" size="lg" loading={busy === 'add'} disabled={type === 'person' ? !personID.trim() : type === 'team' ? !teamID : !connectionID}>{t('share.add')}</Button>
			</div>
			{#if type === 'connection'}
				<p class="text-muted-foreground text-xs" data-testid="connection-help">{t('share.conn.addHint', { role: vis?.role ? roleName(vis.role) : '' })}</p>
				{#if available.length === 0}<p class="text-muted-foreground text-xs">{t('share.conn.noneLeft')}</p>{/if}
			{:else}
				<p class="text-muted-foreground text-xs" data-testid="role-help-selected"><strong>{roleName(role)}:</strong> {roleHelp(role)}</p>
			{/if}
			{#if type === 'team' && teams.length === 0}<p class="text-muted-foreground text-xs">{t('share.noTeams')}</p>{/if}
			{#if info}<p class="text-success text-xs" role="status" data-testid="share-info">{info}</p>{/if}
		</form>

		<label class="flex items-start gap-2 text-sm">
			<Checkbox class="mt-0.5 size-4" checked={vis?.inherits ?? false} disabled={busy === 'inherit'} onchange={toggleInherit} data-testid="inherit-toggle" />
			<span>{t('share.inherits')}<span class="text-muted-foreground block text-xs">{t('share.inheritsHint')}</span></span>
		</label>
	{/if}

	{#if vis?.agentStart}
		<div class="flex flex-col gap-2" data-testid="agent-start">
			<h3 class="label-mono" id="agent-start-title">{t('agentStart.title')}</h3>
			{#if vis.canTransferOwnership}
				<p class="text-sm">{t('agentStart.question')}</p>
				<div class="surface-well flex flex-col rounded-xl px-3 py-1" role="radiogroup" aria-labelledby="agent-start-title" aria-describedby="agent-start-note">
					{#each AGENT_START_RULES as rule (rule)}
						<label class="flex min-h-12 items-center gap-3 py-1.5 text-sm">
							<Radio name="agent-start" value={rule} checked={vis.agentStart === rule} disabled={agentStartSaving} onchange={() => setAgentStart(rule)} data-testid="agent-start-{rule}" />
							<span class="min-w-0"><span class="block font-medium">{t(`agentStart.rule.${rule}`)}</span><span class="text-muted-foreground block text-xs">{t(`agentStart.rule.${rule}.help`)}</span></span>
						</label>
					{/each}
				</div>
				<p class="text-muted-foreground text-xs" id="agent-start-note">{t('agentStart.note')}</p>
				<p class="text-success text-xs empty:-mt-2" role="status" data-testid="agent-start-saved">{agentStartSaved ? t('agentStart.saved') : ''}</p>
			{:else}
				<p class="text-sm [overflow-wrap:anywhere]" data-testid="agent-start-sentence">{agentStartSentence({ ...project, agentStart: vis.agentStart })}</p>
			{/if}
		</div>
	{/if}

	<details class="surface-well rounded-xl p-3 text-sm" data-testid="role-explanations">
		<summary class="cursor-pointer font-semibold">{t('share.roleHelpTitle')}</summary>
		<dl class="mt-2 flex flex-col gap-1.5">
			{#each ROLES as r (r)}
				<div><dt class="inline font-medium">{roleName(r)}:</dt> <dd class="text-muted-foreground inline">{roleHelp(r)}</dd></div>
			{/each}
		</dl>
	</details>

	{#if loaded}
		<div class="flex flex-col gap-2" data-testid="who-can-see">
			<h3 class="label-mono">{t('share.visibilityTitle')}</h3>
			<p class="text-muted-foreground text-xs">{t('share.visibilityHint')}</p>
			{#if who.length === 0}
				<p class="text-muted-foreground text-xs">{t('share.onlyYou')}</p>
			{/if}
			<ul class="flex flex-col gap-1">
				{#each who as p (p.userID)}
					<li class="flex flex-wrap items-center gap-2 text-sm" data-testid="who-row">
						<Avatar name={p.name} userID={p.userID} size="sm" />
						<span class="min-w-0 flex-1 basis-32 truncate">{p.name}{#if p.userID === myID}&nbsp;({t('share.you')}){/if}</span>
						<Badge data-testid="who-role">{roleName(p.role)}</Badge>
						<span class="text-muted-foreground basis-full pl-8 text-xs">{t('share.visibilityVia', { sources: p.via.join(', ') })}</span>
					</li>
				{/each}
			</ul>
			<p class="text-muted-foreground text-xs">{t('share.visibilityNote')}</p>
		</div>
	{/if}

	{#if loaded}
		<div><Button size="sm" variant="ghost" onclick={() => { onclose?.(); onsettings?.('verbindungen'); }}>{t('share.mcp.manage')}</Button></div>
	{/if}

	{#if vis}
		<div class="flex flex-col gap-2 text-sm" data-testid="ownership">
			<h3 class="label-mono">{t('share.ownerSection')}</h3>
			<ul class="text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 text-xs">
				<li>{t('sharing.cap.canDelete')}: {vis.canDelete ? t('sharing.yes') : t('sharing.no')}</li>
				<li>{t('sharing.cap.canTransferOwnership')}: {vis.canTransferOwnership ? t('sharing.yes') : t('sharing.no')}</li>
				<li>{t('sharing.cap.canManageTeam')}: {vis.canManageTeam ? t('sharing.yes') : t('sharing.no')}</li>
			</ul>
			{#if vis.canTransferOwnership}
				{#if !transferOpen}
					<div><Button size="sm" variant="outline" data-testid="transfer-open" onclick={() => (transferOpen = true)}>{t('share.transfer')}</Button></div>
				{:else}
					<form class="surface-well flex flex-col gap-2 rounded-xl p-3" onsubmit={transfer} data-testid="transfer-form">
						<p class="text-muted-foreground text-xs">{t('share.transferHint')}</p>
						<div class="flex flex-wrap items-start gap-2">
							<Select class="w-32" aria-label={t('share.transferTo')} bind:value={transferType}>
								<option value="person">{t('sharing.person')}</option>
								<option value="team">{t('sharing.team')}</option>
							</Select>
							{#if transferType === 'person'}
								{#key transferKey}<PersonPicker bind:value={transferPerson} idLabel={t('sharing.personID')} />{/key}
							{:else}
								<Select class="min-w-40 flex-1" aria-label={t('share.transferTeamOwner')} bind:value={transferTeam}>
									<option value="">{t('sharing.pickTeam')}</option>
									{#each teams as team (team.id)}<option value={team.id}>{team.name}</option>{/each}
								</Select>
							{/if}
						</div>
						<div class="flex gap-2">
							<Button type="submit" size="sm" variant="destructive" loading={busy === 'transfer'} disabled={transferType === 'person' ? !transferPerson.trim() : !transferTeam}>{t('share.transferConfirm')}</Button>
							<Button type="button" size="sm" variant="ghost" onclick={() => { transferOpen = false; transferKey++; }}>{t('common.cancel')}</Button>
						</div>
					</form>
				{/if}
			{:else}
				<p class="text-muted-foreground text-xs">{t('share.transferNotAllowed')}</p>
			{/if}
		</div>
	{/if}
</section>

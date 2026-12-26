<script lang="ts">
	import { Card } from '#lib/components/ui/card/index.js';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import { tick, untrack, type Snippet } from 'svelte';
	import { api, ApiError, type OAuthGrant, type Project } from '#lib/api.js';
	import { auth } from '#lib/auth.svelte.js';
	import { ui } from '#lib/ui.svelte.js';
	import { t } from '#lib/i18n/index.js';
	import { attempt } from '#lib/notice.svelte.js';
	import {
		asConfirmation,
		brainChangeView,
		connectionName,
		createdLabel,
		duplicateInfo,
		grantProjectEntries,
		mayBeEmpty,
		nextGrantProjects,
		pendingConnectionRequests,
		requestSection,
		revocationKey,
		quoteList,
		scopeList,
		signInNotice,
		sortGrants,
		splitRevoked,
		surplusReasonKey,
		untilLabel
	} from '#lib/oauth.js';
	import type { ActionRequest } from '#lib/forYou.js';
	import ConfirmationCard from './overview/ConfirmationCard.svelte';
	import { projectLabels, undoConfirmKey, undoDoneKey, undoErrorKey, undoLabelKey } from '#lib/brainMandate.js';
	import CircleAlert from '@lucide/svelte/icons/circle-alert';
	import CircleCheck from '@lucide/svelte/icons/circle-check';
	import Clock from '@lucide/svelte/icons/clock';
	import { describeRule, emptySelection, namesSomething, pruneSelection, selectionFrom, subtreeNames, suggestSubprojects, type ProjectGroup, type Selection } from '#lib/projectGroups.js';
	import ProjectSelectionPicker from './ProjectSelectionPicker.svelte';
	import { createKeyedGate, createLatest } from '#lib/serial.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { formatWhen } from '#lib/planning.js';

	/** What the section adds to each connection (the brain mandate); `openRevoked` unfolds the revoked ones when one needs a look. */
	let {
		mandate,
		openRevoked = false,
		failed = $bindable(false),
		onretry
	}: { mandate?: Snippet<[OAuthGrant]>; openRevoked?: boolean; failed?: boolean; onretry?: () => void } = $props();
	// Until the first answer an empty list must not read as "nothing is connected".
	let answered = $state(false);

	let grants = $state<OAuthGrant[]>([]);
	// Card 5DE65616: sign-in requests of the brain waiting for one tap, and the outcome of those decided here.
	let requests = $state<ActionRequest[]>([]);
	let decided = $state<Record<string, ActionRequest>>({});
	// Round 2, finding 2: which duplicate to keep (last used, else newest) and why.
	const duplicates = $derived(duplicateInfo(grants));
	const split = $derived(splitRevoked(grants));
	let projects = $state<Project[]>([]);
	let confirmID = $state<string | null>(null);
	let info = $state<string | null>(null);
	let editID = $state<string | null>(null);
	let renameID = $state<string | null>(null);
	let nameDraft = $state('');
	let selection = $state<Selection>(emptySelection());
	// Card BBD9F607: the open editor suggests "mit Unterprojekten" for a connection that was never asked.
	let suggested = $state(false);
	let effective = $state<string[] | null>(null);
	let groups = $state<ProjectGroup[]>([]);
	const labels = $derived(projectLabels(projects));
	const groupName = (id: string) => groups.find((g) => g.id.toLowerCase() === id.toLowerCase())?.name ?? t('projectGroups.unknownGroup');
	const projectName = (id: string) => labels.get(id.toLowerCase()) ?? id.slice(0, 8).toLowerCase();
	// One write per grant at a time: a second PUT could overtake the first and bring back a withdrawn project.
	let busyIDs = $state<string[]>([]);
	const gate = createKeyedGate((b) => (busyIDs = b));
	const latest = createLatest();

	function edit(g: OAuthGrant) {
		editID = g.id;
		// Ids the person cannot see any more are dropped on save (least privilege).
		const stored = selectionFrom(g.selection?.projectIDs ?? g.explicit_project_ids ?? g.project_ids, g.selection);
		const offer = suggestSubprojects({ ...stored, projectIDs: nextGrantProjects(new Set(stored.projectIDs), projects) }, g.selection);
		selection = offer.selection;
		suggested = offer.suggested;
		effective = null;
		confirmID = null;
	}
	async function save(g: OAuthGrant) {
		info = null;
		const next = $state.snapshot(selection);
		const done = await gate.run(g.id, () => attempt(async () => { await api.setOAuthGrantSelection(g.id, next); await load(); }, load));
		if (done?.value) {
			editID = null;
			info = t('account.oauth.editProjects.done');
			ui.accessTick++;
		}
	}

	function startRename(g: OAuthGrant) {
		renameID = g.id;
		nameDraft = connectionName(g);
		info = null;
	}
	async function saveName(g: OAuthGrant) {
		const name = nameDraft.trim().replace(/\s+/g, ' ');
		if (!name || name.length > 80) {
			info = t('account.oauth.nameInvalid');
			return;
		}
		const done = await gate.run(g.id, () => attempt(async () => { await api.renameOAuthGrant(g.id, name); await load(); }, load));
		if (done?.value) {
			renameID = null;
			info = t('account.oauth.renamed');
			ui.accessTick++;
		}
	}

	async function load() {
		const current = latest.begin();
		let answer;
		try {
			answer = await Promise.all([api.listOAuthGrants(), api.listProjects(), api.listProjectGroups(), api.listActionRequests('pending').catch(() => [] as ActionRequest[])]);
		} catch (e) {
			// A failed first load must not read as "nothing is connected"; a failed reload keeps the list.
			if (current() && untrack(() => !answered)) failed = true;
			throw e;
		}
		const [g, p, pg, rq] = answer;
		if (!current()) return;
		failed = false;
		answered = true;
		requests = pendingConnectionRequests(rq);
		grants = sortGrants(g);
		projects = p;
		groups = pg;
		// A group or project deleted next door leaves the open editor's choice too.
		if (editID) selection = pruneSelection(untrack(() => selection), p.map((x) => x.id), pg.map((x) => x.id));
	}
	// A failed first load is said in the list itself, not a second time as a general message.
	const reload = () =>
		attempt(() =>
			load().catch((e) => {
				if (!failed || (e instanceof ApiError && e.isUnauthorized)) throw e;
			})
		);
	function retry() {
		failed = false;
		reload();
		onretry?.();
	}
	// Also reloads when the mandate or a project group changed on the same page.
	$effect(() => {
		void ui.accessTick;
		untrack(reload);
	});

	async function onDecided(_: unknown, result: ActionRequest) {
		decided = { ...decided, [result.id]: result };
		await attempt(load);
		ui.accessTick++;
	}
	const shownRequests = $derived([...requests, ...Object.values(decided).filter((d) => !requests.some((r) => r.id === d.id))]);
	// Acceptance round 1: once nothing waits any more the section must not say "waiting" above the outcome.
	const section = $derived(requestSection(shownRequests, decided));

	// Card 5DE65616: undo of a change by the brain (restoring a connection the brain revoked is the same call).
	let undoBusy = $state<string | null>(null);
	let undoError = $state<{ auditID: string; kind: string; grantID: string; text: string; retry: boolean } | null>(null);
	let infoEl = $state<HTMLElement | null>(null);
	let rootEl = $state<HTMLElement | null>(null);
	// Round 2 nit: the success of an undo stands at its connection, in the success colour.
	let undone = $state<{ grantID: string; text: string } | null>(null);
	// Shown at its connection while that still shows the change, else above the list.
	// Round 3 nit 7: while the error offers „Erneut versuchen“, the original button would be a second one for the same action.
	const retryShown = (auditID: string) => undoError?.auditID === auditID && undoError.retry;
	const undoErrorAtGrant = $derived(!!undoError && grants.some((g) => g.brain_revocation?.audit_id === undoError?.auditID || g.brain_change?.audit_id === undoError?.auditID));
	// R5 finding 2: undoing a new connection revokes it for good, so it asks first (the audit ID whose question is open).
	let undoAsk = $state<string | null>(null);
	async function askUndo(auditID: string, kind: string, grantID: string) {
		if (!undoConfirmKey(kind)) return undo(auditID, kind, grantID);
		undoAsk = auditID;
		await tick();
		(rootEl?.querySelector('[data-testid="oauth-undo-no"]') as HTMLElement | null)?.focus();
	}
	async function cancelUndo() {
		const id = undoAsk;
		undoAsk = null;
		await tick();
		(rootEl?.querySelector(`[data-undo-for="${id}"]`) as HTMLElement | null)?.focus();
	}
	async function undo(auditID: string, kind: string, grantID: string) {
		if (undoBusy) return;
		undoAsk = null;
		undoBusy = auditID;
		undoError = null;
		undone = null;
		info = null;
		try {
			await api.undoBrainAudit(auditID);
			const text = t(undoDoneKey(kind));
			await load().catch(() => undefined);
			// Next to its connection while that is in the main list; else (a created connection is now revoked) above the list.
			if (split.active.some((g) => g.id === grantID)) undone = { grantID, text };
			else info = text;
			ui.accessTick++;
			// The button is gone with the change it undid: the success line takes the focus.
			await tick();
			(rootEl?.querySelector('[data-testid="oauth-undo-done"]') as HTMLElement | null ?? infoEl)?.focus();
		} catch (e) {
			if (e instanceof ApiError && e.isUnauthorized) {
				auth.user = null;
				return;
			}
			const { key, retry } = undoErrorKey(e);
			undoError = { auditID, kind, grantID, text: t(key), retry };
			// The entry changed meanwhile (already undone, gone, revoked): show the current state.
			if (!retry) await load().catch(() => undefined);
		} finally {
			undoBusy = null;
		}
		// The pressed button gave way to „Erneut versuchen“: the focus moves there.
		if (undoError?.auditID === auditID && undoError.retry) {
			await tick();
			(rootEl?.querySelector('[data-testid="oauth-undo-retry"]') as HTMLElement | null)?.focus();
		}
	}

	async function revoke(g: OAuthGrant) {
		info = null;
		const done = await gate.run(g.id, () => attempt(async () => { await api.revokeOAuthGrant(g.id); await load(); }, load));
		if (done?.value) {
			confirmID = null;
			info = t('account.oauth.revokedDone');
			ui.accessTick++;
		}
	}
</script>

{#snippet undoError_(auditID: string)}
	{#if undoError && undoError.auditID === auditID}
		{@const failed = undoError}
		<div class="text-destructive flex flex-wrap items-start gap-2 text-sm" role="alert" data-testid="oauth-undo-error">
			<CircleAlert class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
			<p class="min-w-48 flex-1">{failed.text}</p>
			{#if failed.retry}
				<Button size="sm" variant="outline" class="min-h-11 sm:min-h-8" disabled={undoBusy !== null} onclick={() => undo(failed.auditID, failed.kind, failed.grantID)} data-testid="oauth-undo-retry">{t('brainMandate.undo.retry')}</Button>
			{/if}
		</div>
	{/if}
{/snippet}

{#snippet grant(g: OAuthGrant)}
	{@const entries = grantProjectEntries(g, projects)}
	{@const rule = describeRule(g.selection, groupName, projectName)}
	{@const subs = subtreeNames(g.selection, projectName)}
	{@const signIn = signInNotice(g)}
	{@const dup = duplicates.get(g.id)}
	<li class="surface-well rounded-xl p-3 text-sm" data-testid="oauth-grant" data-grant-id={g.id}>
		<div class="mb-2 flex flex-wrap items-center gap-2">
			<span class={['max-w-full shrink-0 grow break-words', g.revoked && 'text-muted-foreground line-through']} data-testid="oauth-name"><strong>{connectionName(g)}</strong>{#if g.client_name && g.client_name !== connectionName(g)} <span class="text-muted-foreground text-xs">({g.client_name})</span>{/if}</span>
			{#if dup}
				<Badge variant="warning" data-testid="oauth-duplicate">{t('account.oauth.duplicate')}</Badge>
			{/if}
			{#if g.revoked}
				<span class="text-muted-foreground text-xs" data-testid="oauth-revoked">{t(revocationKey(g))}</span>
			{:else}
				<!-- Round 2 nit: the three actions wrap as one group, so "Zugriff widerrufen" never stands alone in a line. -->
				<span class="flex flex-wrap gap-2 sm:flex-nowrap">
					<Button size="xs" variant="outline" disabled={busyIDs.includes(g.id)} onclick={() => startRename(g)} data-testid="oauth-rename">{t('account.oauth.rename')}</Button>
					<Button size="xs" variant="outline" disabled={busyIDs.includes(g.id)} onclick={() => edit(g)} data-testid="oauth-edit">{t('account.oauth.editProjects')}</Button>
					<Button size="xs" variant="destructive" disabled={busyIDs.includes(g.id)} onclick={() => (confirmID = g.id)}>{t('account.oauth.revoke')}</Button>
				</span>
			{/if}
		</div>
		{#if dup}
			<!-- Round 2, finding 2: the kept one carries the explanation once; the others say why they are probably surplus. -->
			{#if dup.keep}
				<p class="text-warning text-xs" data-testid="oauth-duplicate-text">{t(`account.oauth.duplicate.keep.${dup.reason}`, { count: dup.count, name: connectionName(g) })}</p>
			{:else}
				<!-- Round 3 nit 9: the mark stands with its reason, so the actions stay in the first line on the desktop. Nit 5: a never used one says so. -->
				<p class="text-warning text-xs" data-testid="oauth-duplicate-reason"><Badge variant="outline" class="mr-1" data-testid="oauth-surplus">{t('account.oauth.duplicate.surplus')}</Badge>{t(`account.oauth.duplicate.surplus.${surplusReasonKey(dup.reason, g)}`, { when: dup.reason === 'used' ? formatWhen(dup.kept.last_used_at) : createdLabel(dup.kept.created_at) })}</p>
			{/if}
		{/if}
		{#if g.revoked && g.brain_revocation}
			{@const rv = g.brain_revocation}
			<div class="bg-destructive/10 mt-1 flex flex-col gap-1.5 rounded-xl px-3 py-2" data-testid="oauth-brain-revoked">
				<p class="font-semibold">{t('account.oauth.brainRevoked', { when: formatWhen(rv.at) })}</p>
				<p class="text-xs">{t('account.oauth.brainRevoked.text')}</p>
				{#if rv.quote}
					<blockquote class="border-l-2 pl-2 text-xs break-words whitespace-pre-wrap" aria-label={t('account.oauth.brainQuote')} data-testid="oauth-brain-quote">„{rv.quote}“</blockquote>
				{/if}
				{#if rv.undoable}
					<span class="flex flex-wrap items-center gap-2">
						{#if !retryShown(rv.audit_id)}<Button size="sm" variant="outline" class="min-h-11 w-fit sm:min-h-8" disabled={undoBusy !== null} onclick={() => undo(rv.audit_id, 'connection.revoked', g.id)} data-testid="oauth-restore">{t('brainMandate.undo.restore')}</Button>{/if}
						{#if rv.undo_until}<span class="text-muted-foreground text-xs" data-testid="oauth-undo-until">{t('account.oauth.undoUntil', { when: formatWhen(rv.undo_until) })}</span>{/if}
					</span>
				{/if}
				{@render undoError_(rv.audit_id)}
			</div>
		{/if}
		{#if signIn}
			<p class={['flex items-start gap-1.5 text-xs', signIn.tone === 'warning' ? 'bg-warning-soft text-warning mt-1 rounded-lg px-3 py-2 font-medium' : signIn.tone === 'success' ? 'bg-success-soft text-success mt-1 rounded-lg px-3 py-2 font-medium' : 'text-muted-foreground']} data-testid="oauth-sign-in" data-state={g.sign_in?.state}>
				{#if signIn.tone === 'warning'}<CircleAlert class="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />{:else if signIn.tone === 'success'}<CircleCheck class="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />{:else}<Clock class="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />{/if}
				<span>{t(signIn.key, { until: untilLabel(signIn.until ?? ''), at: untilLabel(signIn.at ?? ''), confirmed: untilLabel(signIn.confirmed ?? '') })}</span>
			</p>
		{/if}
		{#if !g.revoked && g.brain_change}
			{@const ch = g.brain_change}
			{@const view = brainChangeView(ch, projects)}
			<div class="bg-ui-accent/10 mt-1 flex flex-col gap-1 rounded-xl px-3 py-2" data-testid="oauth-brain-change" data-kind={ch.kind}>
				<p class="font-semibold">{t(ch.kind === 'connection.created' ? 'account.oauth.brainCreated' : 'account.oauth.brainChanged', { when: formatWhen(ch.at) })}</p>
				{#if view.added.length > 0}<p class="text-xs break-words" data-testid="oauth-change-added">{t('account.oauth.brainChanged.added')} <strong class="bg-ui-accent/15 rounded px-1">{view.added.join(', ')}</strong></p>{/if}
				{#if view.subtrees.length > 0}<p class="text-xs break-words" data-testid="oauth-change-subprojects">{t('account.oauth.withSubprojects', { projects: view.subtrees.join(', ') })}</p>{/if}
				{#if view.scopes.length > 0}<p class="text-xs break-words" data-testid="oauth-change-scopes">{t('account.oauth.brainChanged.scopes', { scopes: quoteList(view.scopes) })}</p>{/if}
				{#if view.removed.length > 0}<p class="text-xs break-words" data-testid="oauth-change-removed">{t('account.oauth.brainChanged.removed', { names: view.removed.join(', ') })}</p>{/if}
				{#if view.hidden > 0}<p class="text-muted-foreground text-xs">{t('account.oauth.brainChanged.hidden', { count: view.hidden })}</p>{/if}
				{#if ch.quote}
					<blockquote class="border-l-2 pl-2 text-xs break-words whitespace-pre-wrap" aria-label={t('account.oauth.brainQuote')}>„{ch.quote}“</blockquote>
				{/if}
				{#if ch.undoable && undoAsk === ch.audit_id}
					{@const ask = undoConfirmKey(ch.kind)}
					<div class="surface-module flex flex-col gap-2 rounded-xl px-3 py-2" role="group" aria-labelledby="oauth-undo-ask-{ch.audit_id}" data-testid="oauth-undo-confirm">
						<p class="text-sm" id="oauth-undo-ask-{ch.audit_id}">{ask ? t(ask, { name: connectionName(g) }) : ''}</p>
						<span class="flex flex-wrap gap-2">
							<Button size="sm" variant="destructive" class="min-h-11 sm:min-h-8" disabled={undoBusy !== null} onclick={() => undo(ch.audit_id, ch.kind, g.id)} data-testid="oauth-undo-yes">{t('brainMandate.undo.created.yes')}</Button>
							<Button size="sm" variant="ghost" class="min-h-11 sm:min-h-8" onclick={cancelUndo} data-testid="oauth-undo-no">{t('common.cancel')}</Button>
						</span>
					</div>
				{:else if ch.undoable}
					<span class="flex flex-wrap items-center gap-2">
						{#if !retryShown(ch.audit_id)}<Button size="sm" variant="outline" class="min-h-11 w-fit sm:min-h-8" disabled={undoBusy !== null} onclick={() => askUndo(ch.audit_id, ch.kind, g.id)} data-undo-for={ch.audit_id} data-testid="oauth-undo">{t(undoLabelKey(ch.kind))}</Button>{/if}
						{#if ch.undo_until}<span class="text-muted-foreground text-xs" data-testid="oauth-undo-until">{t('account.oauth.undoUntil', { when: formatWhen(ch.undo_until) })}</span>{/if}
					</span>
				{/if}
				{@render undoError_(ch.audit_id)}
			</div>
		{/if}
		{#if undone && undone.grantID === g.id}
			<p class="bg-success-soft text-success mt-1 flex items-start gap-1.5 rounded-lg px-3 py-2 text-xs font-medium" role="status" tabindex="-1" data-testid="oauth-undo-done">
				<CircleCheck class="mt-0.5 size-3.5 shrink-0" aria-hidden="true" /><span>{undone.text}</span>
			</p>
		{/if}
		{#if g.revoked_reason === 'replay'}
			<div class="bg-warning-soft text-warning mt-1 flex flex-col items-start gap-2 rounded-lg px-3 py-2 text-sm" data-testid="oauth-replay">
				<p>{t('account.oauth.revoked.replay.text')}</p>
				<!-- Ends it for good: a revocation by the person is never taken over. -->
				<Button size="xs" variant="outline" disabled={busyIDs.includes(g.id)} onclick={() => revoke(g)} data-testid="oauth-replay-end">{t('account.oauth.revoked.replay.end')}</Button>
			</div>
		{/if}
		{#if renameID === g.id}
			<form class="mt-1 flex flex-wrap items-center gap-2" onsubmit={(e) => { e.preventDefault(); void saveName(g); }}>
				<Input class="min-w-40 flex-1" maxlength={80} aria-label={t('account.oauth.name')} bind:value={nameDraft} data-testid="oauth-name-input" />
				<Button size="sm" type="submit" disabled={busyIDs.includes(g.id)} data-testid="oauth-name-save">{t('account.oauth.renameSave')}</Button>
				<Button size="sm" variant="ghost" type="button" onclick={() => (renameID = null)}>{t('common.cancel')}</Button>
			</form>
		{/if}
		<p class="text-muted-foreground text-xs" data-testid="oauth-last-used">{#if g.created_at}<span data-testid="oauth-created">{t('account.oauth.createdAt', { when: createdLabel(g.created_at) })}</span>{' · '}{/if}{g.last_used_at ? t('account.oauth.lastUsed', { when: formatWhen(g.last_used_at) }) : t('account.oauth.neverUsed')}</p>
		<p class="text-muted-foreground text-xs">{t('account.oauth.scopes', { scopes: scopeList(g.scopes) })}</p>
		{#if rule}<p class="text-xs font-medium break-words" data-testid="oauth-rule">{t(rule.key, { groups: rule.groups, excluded: rule.excluded })}</p>{/if}
		{#if subs}<p class="text-xs font-medium break-words" data-testid="oauth-subprojects">{t('account.oauth.withSubprojects', { projects: subs })}</p>{/if}
		<p class="text-muted-foreground text-xs break-words" data-testid="oauth-projects">
			{#if entries.entries.some((e) => e.isNew)}
				{t('account.oauth.projects', { names: '' })}{#each entries.entries as e, i (e.id)}{i > 0 ? ', ' : ''}{#if e.isNew}<strong class="text-foreground">{e.name}</strong> <Badge variant="outline" class="border-ui-accent px-1.5 py-0" data-testid="oauth-project-new">{t('account.oauth.newProject')}</Badge>{:else}{e.name}{/if}{/each}
			{:else}
				{t('account.oauth.projects', { names: entries.entries.map((e) => e.name).join(', ') || (entries.unknown > 0 ? '–' : t('account.oauth.noProjects')) })}
			{/if}{#if entries.unknown > 0} ({t('account.oauth.unknownProjects', { count: entries.unknown })}){/if}
		</p>
		{#if editID === g.id}
			{@const empty = !namesSomething(selection)}
			<div class="mt-2 flex flex-col gap-2" data-testid="oauth-edit-panel">
				<p class="text-muted-foreground text-xs">{t('account.oauth.editProjects.hint')}</p>
				{#if suggested}<p class="bg-warning-soft text-warning rounded-lg px-3 py-2 text-sm" data-testid="oauth-subprojects-suggested">{t('account.oauth.subprojectsSuggested')}</p>{/if}
				<ProjectSelectionPicker bind:selection bind:effective {projects} {groups} testid="oauth-edit" perID before={g.project_ids} disabled={busyIDs.includes(g.id)} />
				{#if empty && !mayBeEmpty(g)}<p class="text-xs" role="status">{t('account.oauth.editProjects.needOne')}</p>{/if}
				<div class="flex gap-2">
					<Button size="sm" disabled={(empty && !mayBeEmpty(g)) || effective === null || busyIDs.includes(g.id)} onclick={() => save(g)} data-testid="oauth-edit-save">{t('account.oauth.editProjects.save')}</Button>
					<Button size="sm" variant="ghost" disabled={busyIDs.includes(g.id)} onclick={() => (editID = null)}>{t('common.cancel')}</Button>
				</div>
			</div>
		{/if}
		{#if confirmID === g.id}
			<div class="mt-2 flex flex-wrap items-center gap-2">
				<span>{t('account.oauth.revokeConfirm')}</span>
				<Button size="sm" variant="destructive" disabled={busyIDs.includes(g.id)} onclick={() => revoke(g)}>{t('account.oauth.revoke')}</Button>
				<Button size="sm" variant="ghost" onclick={() => (confirmID = null)}>{t('common.cancel')}</Button>
			</div>
		{/if}
		{@render mandate?.(g)}
	</li>
{/snippet}

<div class="surface-module flex flex-col gap-3 rounded-2xl p-4 sm:p-5" data-testid="oauth-grants" bind:this={rootEl}>
	{#if shownRequests.length > 0}
		<section class="flex flex-col gap-2" aria-labelledby="oauth-requests-title" data-testid="oauth-requests">
			<h4 id="oauth-requests-title" class="label-mono" data-state={section}>{section === 'waiting' ? t('account.oauth.requests') : t('account.oauth.requests.decided')}</h4>
			{#if section === 'waiting'}<p class="text-muted-foreground text-xs">{t('account.oauth.requests.hint')}</p>{/if}
			{#each shownRequests as r (r.id)}
				<ConfirmationCard item={asConfirmation(r)} outcome={decided[r.id] ?? null} ondecided={onDecided} />
			{/each}
		</section>
	{/if}
	<!-- Always present, so screen readers announce what an action did. -->
	<p class={!info ? 'sr-only' : info === t('account.oauth.nameInvalid') ? 'text-destructive text-sm' : 'bg-success-soft text-success rounded-lg px-3 py-2 text-sm'} role="status" tabindex="-1" bind:this={infoEl} data-testid="oauth-info">{info ?? ''}</p>
	{#if undoError && !undoErrorAtGrant}{@render undoError_(undoError.auditID)}{/if}
	{#if failed}
		<div class="flex flex-col items-start gap-2" data-testid="oauth-load-error">
			<p class="text-destructive text-sm" role="alert">{t('account.oauth.loadFailed')}</p>
			<Button size="sm" variant="outline" class="min-h-11 sm:min-h-8" onclick={retry}>{t('brainMandate.retry')}</Button>
		</div>
	{:else if !answered}
		<Card loading data-testid="oauth-loading" />
	{:else if grants.length === 0}
		<p class="text-muted-foreground text-sm">{t('account.oauth.empty')}</p>
	{/if}
	<ul class="flex flex-col gap-1">
		{#each split.active as g (g.id)}{@render grant(g)}{/each}
	</ul>
	{#if split.revoked.length > 0}
		<details class="text-sm" open={openRevoked} data-testid="oauth-revoked-list">
			<summary class="text-muted-foreground cursor-pointer text-xs">{split.revoked.length === 1 ? t('account.oauth.revokedCount.one') : t('account.oauth.revokedCount', { count: split.revoked.length })}</summary>
			<ul class="mt-1 flex flex-col gap-1">
				{#each split.revoked as g (g.id)}{@render grant(g)}{/each}
			</ul>
		</details>
	{/if}
</div>

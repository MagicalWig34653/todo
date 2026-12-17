<script lang="ts">
	import { onMount, tick, untrack } from 'svelte';
	import { ui } from '#lib/ui.svelte.js';
	import { api, ApiError, type OAuthGrant, type Project } from '#lib/api.js';
	import { auth } from '#lib/auth.svelte.js';
	import { cardDetail } from '#lib/cardDetail.svelte.js';
	import {
		MAX_PROJECTS,
		auditCardParam,
		isAutoInclude,
		isDeletionSwitch,
		isGroupChange,
		auditKindKey,
		diffMandate,
		eligibleGrants,
		mandateErrorKey,
		mandateFor,
		mandateStatus,
		prefillProjects,
		projectLabels,
		resolveScope,
		type BrainAuditItem,
		type BrainMandate,
		isTakeover,
		takeoverWithoutProject,
		listedMandates,
		auditProjectLabel,
		auditConfirmedKey,
		auditTargetName,
		auditTwinLabel,
		auditUndoLabelKey,
		undoConfirmKey,
		undoDoneKey,
		undoErrorKey
	} from '#lib/brainMandate.js';
	import { describeError } from '#lib/errors.js';
	import { t } from '#lib/i18n/index.js';
	import { connectionName, scopeList } from '#lib/oauth.js';
	import { formatWhen } from '#lib/planning.js';
	import { createLatest } from '#lib/serial.js';
	import {
		describeRule,
		emptySelection,
		namesSomething,
		pruneSelection,
		sameSelection,
		selectionFrom,
		type ProjectGroup,
		type Selection
	} from '#lib/projectGroups.js';
	import ProjectSelectionPicker from '../ProjectSelectionPicker.svelte';
	import OAuthGrants from '../OAuthGrants.svelte';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import Explainer from '../app/Explainer.svelte';

	/**
	 * Section "Verbindungen & Vollmacht" (UX concept §4, ADR 0032 and addendum): one row per connection with its projects and the
	 * switch "Vollmacht"; scope, consent text and the form open in that row. Confirmations are those of the former mandate page.
	 */
	let { onopen }: { onopen: (id: string) => void } = $props();

	const AUDIT_PREVIEW = 5;
	const latest = createLatest();

	let loaded = $state(false);
	let loadError = $state<string | null>(null);
	let mandates = $state<BrainMandate[]>([]);
	let grants = $state<OAuthGrant[]>([]);
	let projects = $state<Project[]>([]);
	let audit = $state<BrainAuditItem[]>([]);

	// Form: nothing is preselected unless the chosen connection already holds an active mandate (then it is the starting point of the change).
	let grantID = $state('');
	let selection = $state<Selection>(emptySelection());
	/** What the chosen projects, groups and rules reach right now (computed by the server); null while unknown. */
	let effective = $state<string[] | null>(null);
	let groups = $state<ProjectGroup[]>([]);
	let confirming = $state(false);
	/** Connection whose revocation waits for confirmation. */
	let revokeFor = $state<string | null>(null);
	let showAllAudit = $state(false);
	/** Card 23CF1A21: switch "new projects join" of the form while granting a first mandate (on by default). */
	let autoNew = $state(true);
	let busy = $state(false);
	let message = $state('');
	let error = $state<string | null>(null);
	let inFlight = false;

	let listEl = $state<HTMLElement | null>(null);
	let formHeading = $state<HTMLElement | null>(null);
	let saveButton = $state<HTMLButtonElement | null>(null);
	let confirmBox = $state<HTMLElement | null>(null);

	const labels = $derived(projectLabels(projects));
	const eligible = $derived(eligibleGrants(grants));
	const chosenMandate = $derived(grantID ? mandateFor(mandates, grantID) : undefined);
	/** The stored choice of a mandate as form state: explicitly named projects the person can still read, plus its rule. */
	function storedSelection(m: BrainMandate): Selection {
		return { ...selectionFrom([], m.selection), projectIDs: prefillProjects(m, projects) };
	}
	const next = $derived({ grantID, projectIDs: effective ?? [] });
	const problem = $derived(
		!namesSomething(selection) ? 'projects_required' : selection.projectIDs.length > MAX_PROJECTS ? 'too_many' : null
	);
	const active = $derived(chosenMandate && mandateStatus(chosenMandate) === 'active' ? chosenMandate : undefined);
	// `first` saves at once; `replace` shows before and after (rights may be taken away or given).
	const kind = $derived(
		problem ? null : !active ? 'first' : sameSelection(storedSelection(active), selection) ? 'unchanged' : 'replace'
	);
	const diff = $derived(kind === 'replace' && active && effective ? diffMandate(active, next, projects) : null);
	const chosenName = $derived(nameOfGrant(grantID));
	const changing = $derived(!!chosenMandate && mandateStatus(chosenMandate) === 'active');
	const shownAudit = $derived(showAllAudit ? audit : audit.slice(0, AUDIT_PREVIEW));
	const listed = $derived(listedMandates(mandates));
	/** Mandates whose connection is not in the list any more stay visible below it. */
	const orphans = $derived(listed.filter((m) => !grants.some((g) => same(g.id, m.grantID))));
	let listFailed = $state(false);
	const openRevoked = $derived(listed.some((m) => mandateStatus(m) !== 'revoked' && grants.some((g) => g.revoked && same(g.id, m.grantID))));
	/** The row whose action failed; the error stands there. Null: shown above the list. */
	let errorAt = $state<string | null>(null);
	/** The row of the last success. */
	let messageAt = $state<string | null>(null);
	const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

	function nameOfGrant(id: string | null | undefined, fallback?: string | null): string {
		const g = id ? grants.find((x) => x.id.toLowerCase() === id.toLowerCase()) : undefined;
		return g ? connectionName(g) : fallback?.trim() || t('brainMandate.unknownConnection');
	}
	function projectName(id: string): string {
		return labels.get(id.toLowerCase()) ?? t('brainMandate.project.inaccessible', { id: id.slice(0, 8).toLowerCase() });
	}
	const listOf = (ids: string[]) => ids.map((id) => projectName(id)).join(', ');

	const groupName = (id: string) => groups.find((g) => g.id.toLowerCase() === id.toLowerCase())?.name ?? t('projectGroups.unknownGroup');
	/** Chooses a connection for the form: its own active mandate (if any) is the starting point, otherwise nothing is selected. */
	function pick(id: string) {
		grantID = id;
		const m = mandateFor(mandates, id);
		selection = m && mandateStatus(m) === 'active' ? storedSelection(m) : emptySelection();
		confirming = false;
	}
	function resetForm() {
		pick('');
	}
	/** After a reload that changed lists (a connection or project vanished): keep the person's choices where they still exist. */
	function sanitizeForm() {
		selection = pruneSelection(selection, projects.map((p) => p.id), groups.map((g) => g.id));
		if (!eligible.some((g) => g.id === grantID)) grantID = '';
		confirming = false;
		if (revokeFor && !mandateFor(mandates, revokeFor)) revokeFor = null;
	}
	async function load(keepForm = false) {
		const current = latest.begin();
		const [m, g, p, a, pg] = await Promise.all([api.listBrainMandates(), api.listOAuthGrants(), api.listProjects(), api.listBrainAudit(), api.listProjectGroups()]);
		if (!current()) return;
		mandates = m;
		grants = g;
		projects = p;
		audit = a;
		groups = pg;
		if (keepForm) sanitizeForm();
		else resetForm();
	}
	async function init() {
		loadError = null;
		try {
			await load();
		} catch (e) {
			if (e instanceof ApiError && e.isUnauthorized) auth.user = null;
			loadError = describeError(e);
		} finally {
			loaded = true;
		}
	}
	onMount(() => {
		void init();
	});
	// A connection, project or group changed next door: an open confirmation is outdated at once, then reload.
	let seenTick = ui.accessTick;
	$effect(() => {
		if (ui.accessTick === seenTick) return;
		seenTick = ui.accessTick;
		untrack(() => {
			confirming = false;
			void load(true).catch((e) => {
				errorAt = null;
				error = describeError(e);
			});
		});
	});

	async function failure(e: unknown) {
		confirming = false;
		if (e instanceof ApiError && e.isUnauthorized) {
			error = t('brainMandate.error.session');
			auth.user = null;
			return;
		}
		const key = mandateErrorKey(e);
		error = key ? t(key) : describeError(e);
		// A vanished connection or project: show the current lists so the next choice is made on what exists.
		if (e instanceof ApiError && (e.status === 404 || e.status === 409)) await load(true).catch(() => undefined);
	}

	/** Switching on or "Vollmacht-Umfang ändern": the form opens in that connection's row. */
	async function edit(id: string) {
		message = '';
		error = null;
		revokeFor = null;
		pick(id);
		errorAt = grantID.toLowerCase();
		await tick();
		formHeading?.focus();
		formHeading?.scrollIntoView({ block: 'nearest' });
	}
	const rowOf = (id: string) => rootEl?.querySelector<HTMLElement>(`[data-testid="bm-row"][data-grant-id="${CSS.escape(id.toLowerCase())}"]`);
	const switchOf = (id: string) => rowOf(id)?.querySelector<HTMLElement>('[data-testid="bm-switch"]');
	async function cancelForm() {
		const id = grantID;
		resetForm();
		await tick();
		switchOf(id)?.focus();
	}
	async function submit(e: SubmitEvent) {
		e.preventDefault();
		if (busy || !kind || effective === null) return;
		message = '';
		error = null;
		if (kind === 'replace' && !confirming) {
			confirming = true;
			await tick();
			confirmBox?.focus();
			return;
		}
		await save();
	}
	/** Card 23CF1A21: the switch "new projects join" of an active mandate; saves at once, the project list stays as stored. */
	async function toggleAuto(m: BrainMandate) {
		if (inFlight) return;
		inFlight = true;
		busy = true;
		error = null;
		message = '';
		const on = !m.autoIncludeNewProjects;
		const id = m.grantID;
		try {
			const saved = await api.putBrainMandateSelection(id, storedSelection(m), { autoIncludeNewProjects: on });
			message = t(on ? 'brainMandate.auto.saved' : 'brainMandate.auto.savedOff', { name: nameOfGrant(saved.grantID, saved.grantName) });
			messageAt = errorAt = id.toLowerCase();
			await Promise.all([api.listBrainMandates().then((r) => (mandates = r)), api.listBrainAudit().then((a) => (audit = a))]).catch(() => undefined);
		} catch (e) {
			errorAt = id.toLowerCase();
			error = t(mandateErrorKey(e) ?? 'brainMandate.error.session');
		} finally {
			busy = false;
			inFlight = false;
		}
	}
	/** Card 0843D13A: the switch "Löschanträge" of an active mandate; saves at once, the project list stays as stored. */
	async function toggleDeletions(m: BrainMandate) {
		if (inFlight) return;
		inFlight = true;
		busy = true;
		error = null;
		message = '';
		const on = !m.allowDeletionRequests;
		const id = m.grantID;
		try {
			const saved = await api.putBrainMandateSelection(id, storedSelection(m), { allowDeletionRequests: on });
			message = t(on ? 'brainMandate.deletions.saved' : 'brainMandate.deletions.savedOff', { name: nameOfGrant(saved.grantID, saved.grantName) });
			messageAt = errorAt = id.toLowerCase();
			await Promise.all([api.listBrainMandates().then((r) => (mandates = r)), api.listBrainAudit().then((a) => (audit = a))]).catch(() => undefined);
		} catch (e) {
			errorAt = id.toLowerCase();
			error = t(mandateErrorKey(e) ?? 'brainMandate.error.session');
		} finally {
			busy = false;
			inFlight = false;
		}
	}
	async function cancelConfirm() {
		confirming = false;
		await tick();
		saveButton?.focus();
	}
	async function save() {
		const k = kind;
		if (inFlight || !k || k === 'unchanged') return;
		inFlight = true;
		busy = true;
		error = null;
		message = '';
		try {
			const saved = await api.putBrainMandateSelection(grantID, $state.snapshot(selection), k === 'first' ? { autoIncludeNewProjects: autoNew } : {});
			const name = nameOfGrant(saved.grantID, saved.grantName);
			message = t(k === 'replace' ? 'brainMandate.form.savedChange' : 'brainMandate.form.saved', { name });
			revokeFor = null;
			messageAt = errorAt = grantID.toLowerCase();
			await Promise.all([
				api.listBrainMandates().then((m) => (mandates = m)),
				api.listOAuthGrants().then((g) => (grants = g)),
				api.listBrainAudit().then((a) => (audit = a))
			]).catch(() => undefined);
			const id = grantID;
			resetForm();
			ui.accessTick++;
			busy = false;
			await tick();
			(switchOf(id) ?? listEl)?.focus();
		} catch (e) {
			await failure(e);
		} finally {
			inFlight = false;
			busy = false;
		}
	}
	const itemOf = (id: string) => [...(listEl?.querySelectorAll<HTMLElement>('[data-testid="bm-mandate"]') ?? [])].find((n) => n.dataset.grantId === id.toLowerCase());
	async function askRevoke(id: string) {
		resetForm();
		revokeFor = errorAt = id.toLowerCase();
		message = '';
		error = null;
		await tick();
		itemOf(id)?.querySelector<HTMLElement>('[data-testid="bm-revoke-confirm"]')?.focus();
	}
	async function cancelRevoke(id: string) {
		revokeFor = null;
		await tick();
		(switchOf(id) ?? itemOf(id)?.querySelector<HTMLElement>('[data-testid="bm-revoke"]'))?.focus();
	}
	// Card 5DE65616: undo of a change by the brain right in the protocol ("Wiederherstellen" for a revoked connection).
	let undoBusy = $state<string | null>(null);
	let auditMessage = $state('');
	let auditUndoError = $state<{ id: string; text: string; retry: boolean } | null>(null);
	let auditStatusEl = $state<HTMLElement | null>(null);
	// Focus targets of the protocol are looked up in it only: the connection list shows the same audit entries.
	let rootEl = $state<HTMLElement | null>(null);
	const auditEl = () => rootEl?.querySelector<HTMLElement>('[data-testid="bm-audit"]');
	/** Entries about a whole connection: the row names the connection itself, not "für Verbindung". */
	const CONNECTION_KINDS = ['connection.renewed', 'connection.created', 'connection.revoked'];
	// Round 2 nit: the success of an undo stands at its entry, in the success colour.
	let auditDone = $state<{ id: string; text: string } | null>(null);
	const auditUndoErrorOrphan = $derived(!!auditUndoError && !audit.some((x) => x.id === auditUndoError?.id));
	// R5 finding 2: undoing a new connection revokes it for good, so it asks first (the entry whose question is open).
	let undoAsk = $state<string | null>(null);
	async function askUndoEntry(a: BrainAuditItem) {
		if (!undoConfirmKey(a.kind)) return undoEntry(a);
		undoAsk = a.id;
		await tick();
		auditEl()?.querySelector<HTMLElement>('[data-testid="bm-audit-undo-no"]')?.focus();
	}
	async function cancelUndoEntry() {
		const id = undoAsk;
		undoAsk = null;
		await tick();
		auditEl()?.querySelector<HTMLElement>(`[data-undo-for="${id}"]`)?.focus();
	}
	async function undoEntry(a: BrainAuditItem) {
		if (undoBusy) return;
		undoAsk = null;
		undoBusy = a.id;
		auditUndoError = null;
		auditMessage = '';
		auditDone = null;
		try {
			await api.undoBrainAudit(a.id);
			const text = t(undoDoneKey(a.kind));
			await load(true).catch(() => undefined);
			if (audit.some((x) => x.id === a.id)) auditDone = { id: a.id, text };
			else auditMessage = text;
			ui.accessTick++;
			await tick();
			(auditEl()?.querySelector('[data-testid="bm-audit-undo-done"]') as HTMLElement | null ?? auditStatusEl)?.focus();
		} catch (e) {
			if (e instanceof ApiError && e.isUnauthorized) {
				auth.user = null;
				return;
			}
			const { key, retry } = undoErrorKey(e);
			auditUndoError = { id: a.id, text: t(key), retry };
			// Already undone, gone or revoked meanwhile: show the current protocol.
			if (!retry) await load(true).catch(() => undefined);
		} finally {
			undoBusy = null;
		}
		// Round 3 nit 7: the pressed button gave way to „Erneut versuchen“, the focus moves there.
		if (auditUndoError?.id === a.id && auditUndoError.retry) {
			await tick();
			(auditEl()?.querySelector('[data-testid="bm-audit-undo-retry"]') as HTMLElement | null)?.focus();
		}
	}

	async function revoke(id: string) {
		if (inFlight) return;
		inFlight = true;
		busy = true;
		error = null;
		const name = nameOfGrant(id, mandateFor(mandates, id)?.grantName);
		try {
			await api.revokeBrainMandate(id);
			revokeFor = null;
			mandates = await api.listBrainMandates();
			message = t('brainMandate.revoke.done', { name });
			messageAt = errorAt = id.toLowerCase();
			ui.accessTick++;
			busy = false;
			await tick();
			(switchOf(id) ?? listEl)?.focus();
		} catch (e) {
			revokeFor = null;
			await failure(e);
		} finally {
			inFlight = false;
			busy = false;
		}
	}
	function openCard(ev: MouseEvent, taskID: string) {
		if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.button !== 0) return;
		ev.preventDefault();
		cardDetail.open({ type: 'task', id: taskID });
	}
	function onEscape(ev: KeyboardEvent, action: () => void) {
		if (ev.key !== 'Escape') return;
		ev.stopPropagation();
		action();
	}

	/** Whether the row of a connection is on screen (a revoked or vanished one is not). */
	const rowOfExists = (id: string) => mandates.some((m) => same(m.grantID, id)) || eligible.some((g) => same(g.id, id));
	const card = 'bg-card flex flex-col gap-3 rounded-xl border p-4 shadow-card sm:p-5';
	const heading = 'text-base font-semibold';
	const muted = 'text-muted-foreground text-sm';
</script>

{#snippet mandateRow(grant: string, m: BrainMandate | undefined, orphan: boolean)}
	{@const id = grant.toLowerCase()}
	{@const st = m ? mandateStatus(m) : null}
	{@const name = nameOfGrant(grant, m?.grantName)}
	{@const can = eligible.some((g) => same(g.id, grant))}
	{#if m || can}
		<div class="mt-2 flex flex-col gap-2 border-t pt-2 text-sm" data-testid="bm-row" data-grant-id={id}>
			<div class="flex flex-col gap-2" data-testid={m ? 'bm-mandate' : 'bm-none'} data-grant-id={id} data-status={st}>
				{#if orphan}<h4 class="min-w-0 font-semibold break-words" data-testid="bm-grant-name">{name}</h4>{/if}
				<div class="flex flex-wrap items-center gap-x-3 gap-y-1">
					{#if st === 'active' || (can && st !== 'recoverable')}
						<button type="button" role="switch" aria-checked={st === 'active'} aria-label={t('brainMandate.switch', { name })} class="group inline-flex min-h-11 items-center gap-2 rounded-lg font-medium disabled:opacity-50 sm:min-h-8" disabled={busy} onclick={() => (st === 'active' ? askRevoke(grant) : same(grantID, grant) ? cancelForm() : edit(grant))} data-testid="bm-switch">
							<span class="border-input bg-muted group-aria-checked:bg-ui-accent group-aria-checked:border-ui-accent relative h-6 w-10 shrink-0 rounded-full border transition-colors" aria-hidden="true">
								<span class="bg-muted-foreground group-aria-checked:bg-ui-accent-foreground absolute top-0.5 left-0.5 size-[1.125rem] rounded-full transition-transform group-aria-checked:translate-x-4"></span>
							</span>
							{t('brainMandate.switch.label')}
						</button>
					{:else}
						<span class="font-medium">{t('brainMandate.switch.label')}</span>
					{/if}
					{#if st}
						<Badge variant={st === 'active' ? 'success' : st === 'revoked' ? 'outline' : 'warning'} data-testid="bm-status">{st === 'active' ? t('brainMandate.status.active') : st === 'revoked' ? t('brainMandate.status.revoked') : st === 'recoverable' ? t('brainMandate.status.recoverable') : t('brainMandate.status.grantRevoked')}</Badge>
					{:else}
						<span class="text-muted-foreground" data-testid="bm-off">{t('brainMandate.off')}</span>
					{/if}
				</div>
				{#if message && messageAt === id}<p class="bg-success-soft text-success rounded-lg px-3 py-2" aria-hidden="true">{message}</p>{/if}
				{#if error && errorAt === id}<p class="bg-destructive/10 text-destructive rounded-lg px-3 py-2" role="alert" data-testid="bm-error">{error}</p>{/if}
				{#if m}
					{@const scope = resolveScope(m.projectIDs, projects)}
					{@const rule = describeRule(m.selection, groupName, projectName)}
					{#if st === 'grant_revoked'}
								<p class="bg-warning-soft text-warning rounded-lg px-3 py-2 text-sm" data-testid="bm-void">{t('brainMandate.status.grantRevoked.text', { name })}</p>
							{/if}
							{#if st === 'recoverable'}
								<p class="bg-warning-soft text-warning rounded-lg px-3 py-2 text-sm" data-testid="bm-recoverable">{t('brainMandate.status.recoverable.text', { name })}</p>
							{/if}
							{#if m.takenOver}
								<p class="bg-success-soft text-success rounded-lg px-3 py-2 text-sm break-words" data-testid="bm-taken-over">{t('brainMandate.current.takenOver', { name: m.takenOver.fromName, when: formatWhen(m.takenOver.at) })}</p>
							{/if}
							{#if st === 'revoked' && m.revokedAt}
								<p class={muted} data-testid="bm-was-revoked">{t('brainMandate.current.wasRevoked', { name, when: formatWhen(m.revokedAt) })}</p>
							{/if}
					{#if st === 'active'}
						<label class="flex min-h-11 items-start gap-3 sm:min-h-0" data-testid="bm-auto">
							<input type="checkbox" class="mt-1 size-5 shrink-0 sm:size-4" checked={m?.autoIncludeNewProjects === true} disabled={busy} onchange={() => m && toggleAuto(m)} aria-describedby="bm-auto-hint-{id}" data-testid="bm-auto-switch" />
							<span class="min-w-0">
								<span class="block font-medium">{t('brainMandate.auto.label')}</span>
								<span class="text-muted-foreground block text-xs break-words" id="bm-auto-hint-{id}">{m?.autoIncludeNewProjects ? t('brainMandate.auto.on') : t('brainMandate.auto.off')}</span>
							</span>
						</label>
					{/if}
					{#if st === 'active'}
						<label class="flex min-h-11 items-start gap-3 sm:min-h-0" data-testid="bm-deletions">
							<input type="checkbox" class="mt-1 size-5 shrink-0 sm:size-4" checked={m?.allowDeletionRequests === true} disabled={busy} onchange={() => m && toggleDeletions(m)} aria-label={t('brainMandate.deletions.aria', { name })} aria-describedby="bm-deletions-hint-{id}" data-testid="bm-deletions-switch" />
							<span class="min-w-0">
								<span class="block font-medium">{t('brainMandate.deletions.label')}</span>
								<span class="text-muted-foreground block text-xs break-words" id="bm-deletions-hint-{id}">{m?.allowDeletionRequests ? t('brainMandate.deletions.on') : t('brainMandate.deletions.off')}</span>
							</span>
						</label>
					{/if}
					{#if st === 'active' || st === 'recoverable'}
						<div>
							{#if rule}<p class="mb-1 font-medium break-words" data-testid="bm-rule">{t(rule.key, { groups: rule.groups, excluded: rule.excluded })}</p>{/if}
							{#if scope.length === 0}
								<p class="bg-warning-soft text-warning rounded-lg px-3 py-2" data-testid="bm-scope-empty">{t('brainMandate.scope.empty')}</p>
							{:else}
								<p class="text-muted-foreground">{t('brainMandate.current.projects')}</p>
								<ul class="flex max-h-48 flex-col gap-1 overflow-auto" data-testid="bm-scope">
									{#each scope as p (p.id)}
										<li class={['break-words', !p.accessible && 'text-muted-foreground italic']} data-accessible={p.accessible} data-testid="bm-scope-project">
											{p.accessible ? p.label : t('brainMandate.project.inaccessible', { id: p.label })}
										</li>
									{/each}
								</ul>
							{/if}
						</div>
					{/if}
					<details data-testid="bm-details">
						<summary class="text-muted-foreground cursor-pointer py-3 sm:py-1.5">{t('brainMandate.details')}</summary>
						<dl class="grid grid-cols-1 gap-x-4 gap-y-1 sm:grid-cols-[11rem_minmax(0,1fr)]">
							<dt class="text-muted-foreground">{t('brainMandate.current.granted')}</dt>
							<dd data-testid="bm-granted">{formatWhen(m.createdAt)}</dd>
							{#if m.updatedAt !== m.createdAt}
								<dt class="text-muted-foreground">{t('brainMandate.current.updated')}</dt>
								<dd data-testid="bm-updated">{formatWhen(m.updatedAt)}</dd>
							{/if}
							<dt class="text-muted-foreground">{t('brainMandate.current.lastUsed')}</dt>
							<dd data-testid="bm-used">{m.lastUsedAt ? formatWhen(m.lastUsedAt) : t('brainMandate.current.neverUsed')}</dd>
						</dl>
						<div class="text-muted-foreground mt-2 flex flex-col gap-1 text-xs">
							{#if st === 'active'}<p>{t('brainMandate.current.noInherit')}</p>{/if}
							<p>{t('brainMandate.intro.allows', { name: auth.user?.displayName ?? '…' })}</p>
							<p>{t('brainMandate.intro.limits')}</p>
						</div>
					</details>
					{#if revokeFor === id}
								<div class="border-destructive/40 bg-destructive/5 flex flex-col gap-2 rounded-lg border p-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50" role="alertdialog" aria-labelledby="bm-revoke-title-{m.grantID}" tabindex="-1" onkeydown={(e) => onEscape(e, () => cancelRevoke(m.grantID))} data-testid="bm-revoke-confirm">
									<p id="bm-revoke-title-{m.grantID}" class="font-semibold">{t('brainMandate.revoke.title', { name })}</p>
									<p>{t('brainMandate.revoke.text')}</p>
									<div class="flex flex-wrap gap-2">
										<Button size="sm" variant="ghost" type="button" onclick={() => cancelRevoke(m.grantID)} disabled={busy} data-testid="bm-revoke-cancel">{t('common.cancel')}</Button>
										<Button size="sm" variant="destructive" type="button" onclick={() => revoke(m.grantID)} disabled={busy} data-testid="bm-revoke-go">{t('brainMandate.revoke.go')}</Button>
									</div>
								</div>
					{:else if st === 'recoverable'}
						<div><Button size="sm" variant="destructive" type="button" onclick={() => askRevoke(grant)} disabled={busy} aria-label={t('brainMandate.revoke.buttonFor', { name })} data-testid="bm-revoke">{t('brainMandate.revoke.button')}</Button></div>
					{:else if st === 'active'}
						<div><Button size="sm" variant="outline" type="button" class="min-h-11 sm:min-h-8" onclick={() => edit(grant)} disabled={busy} aria-label={t('brainMandate.current.editFor', { name })} data-testid="bm-edit">{t('brainMandate.current.edit')}</Button></div>
					{/if}
				{/if}
			</div>
			{#if same(grantID, grant)}
				<div class="bg-muted/30 flex flex-col gap-3 rounded-lg border p-3" data-testid="bm-form-card">
					<h4 class="font-semibold outline-none" tabindex="-1" bind:this={formHeading} data-testid="bm-form-title">{changing ? t('brainMandate.form.titleChange', { name: chosenName }) : t('brainMandate.form.titleGrant')}</h4>
					<div data-testid="bm-intro">
						<Explainer class="text-foreground" text="{t('brainMandate.intro.lead')} {t('brainMandate.intro.allows', { name: auth.user?.displayName ?? '…' })} {t('brainMandate.intro.limits')}" />
					</div>
					<p class="text-muted-foreground text-xs">{t('brainMandate.form.connectionHint')}</p>
					<form class="flex flex-col gap-4" onsubmit={submit} data-testid="bm-form" novalidate>
				{#if !changing}
					<label class="flex min-h-11 items-start gap-3 sm:min-h-0" data-testid="bm-form-auto">
						<input type="checkbox" class="mt-1 size-5 shrink-0 sm:size-4" bind:checked={autoNew} disabled={busy} aria-describedby="bm-form-auto-hint" data-testid="bm-form-auto-switch" />
						<span class="min-w-0">
							<span class="block font-medium">{t('brainMandate.auto.label')}</span>
							<span class="text-muted-foreground block text-xs break-words" id="bm-form-auto-hint">{autoNew ? t('brainMandate.auto.on') : t('brainMandate.auto.off')}</span>
						</span>
					</label>
				{/if}
				<div class="flex min-w-0 flex-col gap-2">
					<p class="text-sm font-medium">{t('brainMandate.form.projects')}</p>
					<p class="text-muted-foreground text-xs">{t('brainMandate.form.projectsHint')}</p>
					<!-- A new connection starts with empty search fields. -->
					{#key grantID}
						<ProjectSelectionPicker bind:selection bind:effective {projects} {groups} testid="bm" max={MAX_PROJECTS} disabled={busy || confirming} />
					{/key}
				</div>

				{#if confirming && diff && chosenMandate}
					<div class="border-warning/50 bg-warning-soft/60 flex flex-col gap-3 rounded-lg border p-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50" role="alertdialog" aria-labelledby="bm-confirm-title" tabindex="-1" bind:this={confirmBox} onkeydown={(e) => onEscape(e, cancelConfirm)} data-testid="bm-confirm">
						<h4 id="bm-confirm-title" class="font-semibold">{t('brainMandate.confirm.titleScope', { name: chosenName })}</h4>
						<div class="grid gap-2 sm:grid-cols-2">
							<div class="bg-card rounded-lg border p-3" data-testid="bm-diff-before">
								<p class="text-muted-foreground text-xs font-semibold uppercase">{t('brainMandate.confirm.before')}</p>
								<p class="font-medium break-words">{t(chosenMandate.projectIDs.length === 1 ? 'brainMandate.confirm.lineOne' : 'brainMandate.confirm.lineMany', { name: chosenName, count: chosenMandate.projectIDs.length })}</p>
								<p class="text-muted-foreground mt-1 text-xs break-words">{listOf(chosenMandate.projectIDs)}</p>
							</div>
							<div class="bg-card rounded-lg border p-3" data-testid="bm-diff-after">
								<p class="text-muted-foreground text-xs font-semibold uppercase">{t('brainMandate.confirm.after')}</p>
								<p class="font-medium break-words">{t(next.projectIDs.length === 1 ? 'brainMandate.confirm.lineOne' : 'brainMandate.confirm.lineMany', { name: chosenName, count: next.projectIDs.length })}</p>
								<p class="text-muted-foreground mt-1 text-xs break-words">{listOf(next.projectIDs)}</p>
							</div>
						</div>
						<dl class="grid grid-cols-1 gap-x-3 gap-y-1 sm:grid-cols-[8rem_minmax(0,1fr)]">
							<dt class="text-success font-medium">{t('brainMandate.confirm.added')}</dt>
							<dd data-testid="bm-diff-added">{#if diff.added.length}{diff.added.map((p) => `+ ${p.accessible ? p.label : t('brainMandate.project.inaccessible', { id: p.label })}`).join(', ')}{:else}{t('brainMandate.confirm.nothing')}{/if}</dd>
							<dt class="text-destructive font-medium">{t('brainMandate.confirm.removed')}</dt>
							<dd data-testid="bm-diff-removed">{#if diff.removed.length}{diff.removed.map((p) => `− ${p.accessible ? p.label : t('brainMandate.project.inaccessible', { id: p.label })}`).join(', ')}{:else}{t('brainMandate.confirm.nothing')}{/if}</dd>
							<dt class="text-muted-foreground font-medium">{t('brainMandate.confirm.kept')}</dt>
							<dd data-testid="bm-diff-kept">{diff.kept.length ? diff.kept.map((p) => p.label).join(', ') : t('brainMandate.confirm.nothing')}</dd>
						</dl>
						{#if diff.removed.length}
							<p class="font-medium" data-testid="bm-diff-warning">{t('brainMandate.confirm.lostScope', { name: chosenName })}</p>
						{/if}
						<p class={muted} data-testid="bm-diff-others">{t('brainMandate.confirm.othersStay')}</p>
						<div class="flex flex-wrap gap-2">
							<Button size="sm" variant="ghost" type="button" onclick={cancelConfirm} disabled={busy} data-testid="bm-confirm-cancel">{t('common.cancel')}</Button>
							<Button size="sm" type="button" onclick={save} disabled={busy} data-testid="bm-confirm-go">{busy ? t('brainMandate.form.saving') : t('brainMandate.confirm.goScope')}</Button>
						</div>
					</div>
				{:else}
					<div class="flex flex-col gap-2">
						{#if problem}
							<p class={muted} id="bm-hint" data-testid="bm-problem">
								{problem === 'projects_required' ? t('brainMandate.form.problem.projects') : t('brainMandate.form.problem.tooMany', { max: MAX_PROJECTS })}
							</p>
						{:else if kind === 'unchanged'}
							<p class={muted} id="bm-hint" data-testid="bm-unchanged">{t('brainMandate.form.unchanged')}</p>
						{:else}
							<p class={muted} id="bm-hint" data-testid="bm-summary">
								{t(next.projectIDs.length === 1 ? 'brainMandate.form.summaryOne' : 'brainMandate.form.summaryMany', { name: chosenName, count: next.projectIDs.length, projects: listOf(next.projectIDs) })}
							</p>
						{/if}
						<div class="flex flex-wrap gap-2">
							<Button type="submit" bind:ref={saveButton} disabled={busy || !!problem || kind === 'unchanged' || effective === null} aria-describedby="bm-hint" data-testid="bm-save">
								{busy ? t('brainMandate.form.saving') : kind === 'replace' ? t('brainMandate.form.saveReview') : t('brainMandate.form.saveGrant')}
							</Button>
							<Button type="button" variant="ghost" onclick={cancelForm} disabled={busy} data-testid="bm-cancel">{t('common.cancel')}</Button>
						</div>
					</div>
				{/if}
			</form>
				</div>
			{/if}
		</div>
	{/if}
{/snippet}

{#snippet ofGrant(g: OAuthGrant)}
	{#if loaded && !loadError}{@render mandateRow(g.id, listed.find((m) => same(m.grantID, g.id)), false)}{/if}
{/snippet}

<div class="flex max-w-3xl flex-col gap-4" data-testid="brain-mandate" bind:this={rootEl}>
	<p class="text-sm">
		{t('settings.connected.hint')}
		<a href="/settings/mcp" class="text-ui-accent-ink underline underline-offset-2" onclick={(e) => { e.preventDefault(); onopen('mcp'); }}>{t('settings.connected.setup')}</a>
	</p>

	<div role="status" aria-live="polite" class="sr-only" data-testid="bm-message">{message}</div>
	{#if error && !(errorAt && rowOfExists(errorAt))}
		<p class="bg-destructive/10 text-destructive rounded-lg px-3 py-2 text-sm" role="alert" data-testid="bm-error">{error}</p>
	{/if}
	<!-- Loading and a failed list are reported by the connection list itself. -->
	{#if loaded && loadError && !listFailed}
		<div class={card} data-testid="bm-load-error">
			<p class="text-sm" role="alert">{t('brainMandate.loadFailed')} {loadError}</p>
			<div><Button size="sm" variant="outline" onclick={init}>{t('brainMandate.retry')}</Button></div>
		</div>
	{/if}

	<div class="flex flex-col gap-3 outline-none" data-testid="bm-list" data-count={listed.length} tabindex="-1" bind:this={listEl}>
		<OAuthGrants mandate={ofGrant} {openRevoked} bind:failed={listFailed} onretry={init} />
		{#if loaded && !loadError && orphans.length > 0}
			<div class={card}>
				{#each orphans as m (m.grantID)}{@render mandateRow(m.grantID, m, true)}{/each}
			</div>
		{/if}
	</div>

	{#if loaded && !loadError && (audit.length > 0 || mandates.length > 0)}
		<section class={card} aria-labelledby="bm-audit-title" data-testid="bm-audit">
				<div>
					<h3 id="bm-audit-title" class={heading}>{t('brainMandate.audit.title')}</h3>
					<p class="text-muted-foreground mt-1 text-xs">{t('brainMandate.audit.intro')}</p>
				</div>
				<!-- Always present, so screen readers announce what an undo did. -->
				<p class={auditMessage ? 'bg-success-soft text-success rounded-lg px-3 py-2 text-sm' : 'sr-only'} role="status" tabindex="-1" bind:this={auditStatusEl} data-testid="bm-audit-message">{auditMessage}</p>
				{#if auditUndoError && auditUndoErrorOrphan}
					<p class="bg-destructive/10 text-destructive rounded-lg px-3 py-2 text-sm" role="alert" data-testid="bm-audit-undo-error">{auditUndoError.text}</p>
				{/if}
				{#if audit.length === 0}
					<p class={muted} data-testid="bm-audit-empty">{t('brainMandate.audit.empty')}</p>
				{:else}
					<ul class="flex flex-col gap-2">
						{#each shownAudit as a (a.id)}
							{@const via = nameOfGrant(a.grantID, mandateFor(mandates, a.grantID)?.grantName)}
							{@const label = takeoverWithoutProject(a) ? null : auditProjectLabel(a, (id) => labels.get(id.toLowerCase()))}
							{@const project = label === undefined ? projectName(a.projectID) : label}
							{@const showTarget = !a.taskID && !isGroupChange(a.kind) && !isAutoInclude(a.kind) && !isDeletionSwitch(a.kind)}
							{@const targetKey = isTakeover(a.kind) ? 'brainMandate.audit.from' : a.kind === 'connection.request_rejected' ? 'brainMandate.audit.request' : CONNECTION_KINDS.includes(a.kind) ? 'brainMandate.audit.connection' : 'brainMandate.audit.target'}
							{@const confirmedKey = auditConfirmedKey(a)}
							{@const twin = auditTwinLabel(a, audit)}
							{@const undoKey = auditUndoLabelKey(a)}
							<li class="flex flex-col gap-1 rounded-lg border p-3 text-sm" data-testid="bm-audit-item" data-kind={a.kind}>
								<div class="flex flex-wrap items-center gap-x-2 gap-y-0.5">
									<strong>{t(auditKindKey(a.kind))}</strong>
									<span class="text-muted-foreground text-xs">{formatWhen(a.createdAt)}</span>
									{#if confirmedKey}<span class="text-muted-foreground basis-full text-xs" data-testid="bm-audit-confirmed">{t(confirmedKey, { when: formatWhen(a.createdAt) })}</span>{/if}
									<span class="text-muted-foreground text-xs" data-testid="bm-audit-via">{t(a.kind === 'connection.request_rejected' ? 'brainMandate.audit.requestedBy' : isAutoInclude(a.kind) || isDeletionSwitch(a.kind) ? 'brainMandate.audit.mandateOf' : 'brainMandate.audit.via', { name: via })}</span>
								</div>
								<p class="text-muted-foreground text-xs break-words" data-testid="bm-audit-where">{#if project}<span data-testid="bm-audit-project">{project}</span>{#if showTarget}{' · '}{/if}{/if}{#if showTarget}<span data-testid="bm-audit-target">{t(targetKey, { name: auditTargetName(a, () => nameOfGrant(a.subjectID)) })}</span>{#if twin}<span data-testid="bm-audit-twin">, {twin}</span>{/if}{/if}</p>
								{#if a.addedScopes && a.addedScopes.length > 0}
									<p class="text-xs break-words" data-testid="bm-audit-scopes">{t('brainMandate.audit.addedScopes', { scopes: scopeList(a.addedScopes) })}</p>
								{/if}
								{#if isTakeover(a.kind) || isGroupChange(a.kind) || isAutoInclude(a.kind) || isDeletionSwitch(a.kind)}
									<p class="break-words">{a.quote}</p>
								{:else}
									<blockquote class="border-l-2 pl-2 break-words whitespace-pre-wrap" aria-label={t('brainMandate.audit.quote')}>„{a.quote}“</blockquote>
								{/if}
								{#if a.note}<p class="text-muted-foreground text-xs break-words whitespace-pre-wrap"><span class="font-medium">{t('brainMandate.audit.note')}:</span> {a.note}</p>{/if}
								{#if a.taskID}
									{@const taskID = a.taskID}
									<a class="text-ui-accent-ink w-fit text-xs underline underline-offset-2" href="?card={auditCardParam(taskID)}" aria-label={t('brainMandate.audit.cardLabel', { kind: t(auditKindKey(a.kind)), project: projectName(a.projectID) })} onclick={(ev) => openCard(ev, taskID)} data-testid="bm-audit-card">{t('brainMandate.audit.card')}</a>
								{/if}
								{#if a.undoneAt}
									<p class="text-muted-foreground text-xs font-medium" data-testid="bm-audit-undone">{t('brainMandate.audit.undoneAt', { when: formatWhen(a.undoneAt) })}</p>
								{:else if undoKey && undoAsk === a.id}
									{@const ask = undoConfirmKey(a.kind)}
									<div class="border-destructive/40 flex flex-col gap-2 rounded-lg border px-3 py-2" role="group" aria-labelledby="bm-undo-ask-{a.id}" data-testid="bm-audit-undo-confirm">
										<p class="text-sm" id="bm-undo-ask-{a.id}">{ask ? t(ask, { name: auditTargetName(a, () => nameOfGrant(a.subjectID)) }) : ''}</p>
										<span class="flex flex-wrap gap-2">
											<Button size="sm" variant="destructive" type="button" class="min-h-11 sm:min-h-8" disabled={undoBusy !== null} onclick={() => undoEntry(a)} data-testid="bm-audit-undo-yes">{t('brainMandate.undo.created.yes')}</Button>
											<Button size="sm" variant="ghost" type="button" class="min-h-11 sm:min-h-8" onclick={cancelUndoEntry} data-testid="bm-audit-undo-no">{t('common.cancel')}</Button>
										</span>
									</div>
								{:else if undoKey}
									<span class="flex flex-wrap items-center gap-2">
									{#if !(auditUndoError?.id === a.id && auditUndoError.retry)}<Button
										size="sm"
										variant="outline"
										type="button"
										class="min-h-11 w-fit sm:min-h-8"
										disabled={undoBusy !== null}
										aria-label={t('brainMandate.undo.aria', { action: t(undoKey), kind: t(auditKindKey(a.kind)), name: auditTargetName(a, () => nameOfGrant(a.subjectID)) })}
										onclick={() => askUndoEntry(a)}
										data-undo-for={a.id}
										data-testid="bm-audit-undo">{t(undoKey)}</Button
									>{/if}
									{#if a.undoUntil}<span class="text-muted-foreground text-xs" data-testid="bm-audit-undo-until">{t('brainMandate.undo.until', { when: formatWhen(a.undoUntil) })}</span>{/if}
									</span>
								{/if}
								{#if auditDone && auditDone.id === a.id}
									<p class="bg-success-soft text-success rounded-lg px-3 py-2 text-xs font-medium" role="status" tabindex="-1" data-testid="bm-audit-undo-done">{auditDone.text}</p>
								{/if}
								{#if auditUndoError && auditUndoError.id === a.id}
									{@const failed = auditUndoError}
									<div class="text-destructive flex flex-wrap items-center gap-2 text-sm" role="alert" data-testid="bm-audit-undo-error">
										<p class="min-w-48 flex-1">{failed.text}</p>
										{#if failed.retry}
											<Button size="sm" variant="outline" type="button" class="min-h-11 sm:min-h-8" disabled={undoBusy !== null} onclick={() => undoEntry(a)} data-testid="bm-audit-undo-retry">{t('brainMandate.undo.retry')}</Button>
										{/if}
									</div>
								{/if}
							</li>
						{/each}
					</ul>
					{#if audit.length > AUDIT_PREVIEW}
						<div>
							<Button size="sm" variant="outline" type="button" onclick={() => (showAllAudit = !showAllAudit)} aria-expanded={showAllAudit} data-testid="bm-audit-more">
								{showAllAudit ? t('brainMandate.audit.less') : t('brainMandate.audit.more', { count: audit.length - AUDIT_PREVIEW })}
							</Button>
						</div>
					{/if}
				{/if}
			</section>
	{/if}
</div>

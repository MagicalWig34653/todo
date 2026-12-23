<script lang="ts" module>
	/** Codes a second try cannot fix: GitHub has to be set up (operator) or a repository mapped (project manager) first. */
	export const GITHUB_SETUP_CODES = new Set(['deploy_github_not_configured', 'deploy_github_config_invalid', 'deploy_github_repository_not_allowed',
		'deploy_github_assignment_revoked', 'deploy_github_installation_removed', 'deploy_github_installation_suspended', 'deploy_github_repository_removed',
		'deploy_github_repository_access_lost', 'deploy_github_repository_public']);
</script>

<script lang="ts">
	import { onDestroy, onMount, tick, type Snippet } from 'svelte';
	import { api } from '#lib/api.js';
	import { t, type MessageKey } from '#lib/i18n/index.js';
	import {
		blockerText, reproposeRef, canApprove, changedAnywayText, compareChoice, deployErrorText, endpointLabel, isDecidable, isFirstUploadLock, isOpenPlan, isWritable, pendingLockText, planSource, transferFailureText,
		type CompareFile, type DeployPartialUpload, type DeployCompareResult, type DeployGitHubInfo, type DeployPlan, type DeployTarget, takesBack, differenceBars, shownState, type DifferenceKind } from '#lib/deploy.js';
	import { cardDetail } from '#lib/cardDetail.svelte.js';
	import { branchPullable, fetchToBranch, type BranchOutcome } from '#lib/deployBranch.js';
	import { buildPath } from '#lib/routing.js';
	import DeployPlans from './DeployPlans.svelte';
	import DeployFileStatus from './DeployFileStatus.svelte';
	import DeployTakenOver from './DeployTakenOver.svelte';
	import { Checkbox } from '#lib/components/ui/checkbox/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Card } from '#lib/components/ui/card/index.js';
	import { DotDisplay } from '#lib/components/ui/dot-display/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Select } from '#lib/components/ui/select/index.js';
	import DeployDiffPanel from './DeployDiffPanel.svelte';
	import DeployLockBox from './DeployLockBox.svelte';
	import Lock from '@lucide/svelte/icons/lock';
	import ArrowRight from '@lucide/svelte/icons/arrow-right';
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import Check from '@lucide/svelte/icons/check';
	import RefreshCw from '@lucide/svelte/icons/refresh-cw';
	import Search from '@lucide/svelte/icons/search';
	import Settings from '@lucide/svelte/icons/settings';

	let { target, targetPicker, canEdit, canDeploy, canManage, onmanage, onhistory, historyOpen, focusPlan }: {
		target: DeployTarget;
		targetPicker: Snippet<[boolean]>;
		canEdit: boolean;
		/** Upload, approve, take back (role edit); `canManage` is only the target settings. */
		canDeploy: boolean;
		canManage: boolean;
		onmanage: () => void;
		onhistory: () => void;
		historyOpen: boolean;
		focusPlan?: string;
	} = $props();

	type Action = 'upload' | 'overwrite' | 'fetch' | 'delete' | 'skip';
	const filters = ['different', 'new', 'changed', 'serverOnly', 'same'] as const;
	type Filter = typeof filters[number];
	const key = (file: CompareFile) => file.serverPath || file.path;
	const pathLabel = (file: CompareFile) => file.path || file.serverPath;

	let info = $state<DeployGitHubInfo | null>(null);
	let comparison = $state<DeployCompareResult | null>(null);
	let repository = $state('');
	let branch = $state('');
	let ref = $state('');
	let loading = $state(true);
	let compareStep = $state(1);
	let comparedAt = $state(0);
	let clock = $state(Date.now());
	let cancelled = $state(false);
	let activeComparison: AbortController | undefined;
	let partial = $state<Record<string, DeployPartialUpload>>({});
	/** Card 491F9845: single sections to fetch, per file; none means the whole file. */
	let sections = $state<Record<string, DeployPartialUpload[]>>({});
	let compareError = $state('');
	let filter = $state<Filter>('different');
	let query = $state('');
	let limit = $state(60);
	let opened = $state('');
	let actions = $state<Record<string, Action>>({});
	let transferring = $state(false);
	let transferError = $state('');
	/** Holen reports on its own: the upload that follows must not overwrite its message. */
	let fetchError = $state('');
	let verificationStale = $state(false);
	let run = $state<DeployPlan | null>(null);
	let pull = $state<BranchOutcome | null>(null);
	let approval = $state<{ plan: DeployPlan; overwrite: boolean; draft: boolean; own: boolean; restoresRemoved: boolean } | null>(null);
	let plans = $state<DeployPlan[]>([]);
	let plansStatus = $state<'loading' | 'failed' | 'ready'>('loading');
	let plansMessage = $state('');
	let plansLoad = 0;
	const pending = $derived(plans.filter((plan) => plan.state === 'requested'));
	// Filled, unlike the plain destructive key: writing to production must stand out.
	const warningButton = 'bg-none bg-destructive text-background hover:text-background dark:text-background';
	let approvalHeading = $state<HTMLHeadingElement>();
	let mainButton = $state<HTMLButtonElement | null>(null);
	let sourceSettings = $state<HTMLDetailsElement | null>(null);

	const writeEnabled = $derived(canDeploy && isWritable(target));
	const healthURLs = $derived(target.healthURLs ?? (target.healthURL ? [target.healthURL] : []));
	const comparedMinutes = $derived(Math.floor(Math.max(0, clock - comparedAt) / 60000));
	const files = $derived(comparison?.files ?? []);
	const source = $derived(comparison?.source);
	const visible = $derived(files.filter((file) => belongs(file, filter)
		&& `${file.path} ${file.serverPath}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())));
	const uploads = $derived(files.filter((file) => ['upload', 'overwrite'].includes(action(file))));
	const deletes = $derived(files.filter((file) => action(file) === 'delete'));
	const fetches = $derived(files.filter((file) => action(file) === 'fetch'));
	/** Files already fetched into a pull request in this view: no second fetch, no upload preselected (Befund 6). */
	let inPr = $state<Record<string, { number: number; url: string }>>({});
	/** Abnahme R2, Befund 2: the server remembers the pull request, so the mark survives a reload. */
	const prRef = (file: CompareFile) => inPr[key(file)] ?? file.pullRequest;
	const prOf = (file: CompareFile) => prRef(file)?.number;
	/** Abnahme R3, Nit 5: the retried handover failed again. */
	let retryFailed = $state(false);
	/** Abnahme R4, Nit 3: the server kept the open pull request; a notice, not an error. */
	let alreadyOpen = $state<{ number: number; url: string } | undefined>();
	/** Abnahme R2, Befund 3: GitHub is not set up for this Todolino; fetching cannot work until a person changes that. */
	let githubOff = $state('');
	// A conflict whose server side is already in a pull request is handled there, not open here.
	const conflicts = $derived(files.filter((file) => stateOf(file) === 'conflict' && action(file) === 'skip' && !prOf(file)).length);
	const barLabels: Record<DifferenceKind, MessageKey> = {
		new: 'deploy.variant.bar.new', changed: 'deploy.variant.bar.changed', serverOnly: 'deploy.variant.bar.serverOnly',
		held: 'deploy.variant.bar.held', conflict: 'deploy.variant.bar.conflict'
	};
	/** One bar of dots per kind of difference, counted the way the rows below name them. */
	const screen = $derived.by(() => {
		const states = files.filter((file) => belongs(file, 'different')).map((file) => shownState(file, !!prOf(file)));
		const bars = differenceBars(states).map((bar) => ({ ...bar, label: `${t(barLabels[bar.kind])} ${bar.n}` }));
		return {
			total: states.length,
			labels: bars.map((bar) => bar.label),
			series: bars.flatMap(({ n }) => [n, n, n, 0]).slice(0, -1),
			highlight: bars.at(-1)?.kind === 'conflict' ? 3 : 0
		};
	});
	const chosenUploads = $derived(new Set(uploads.map(key)));
	const shown = $derived(new Set(visible.slice(0, limit).map(key)));
	const selectedOutsideView = $derived([...uploads, ...deletes, ...fetches].filter((file) => !shown.has(key(file))).length);
	const skippedCount = $derived(files.filter((file) => stateOf(file) !== 'same' && action(file) === 'skip').length);
	const siteLink = $derived(run?.failedHealthURL ?? healthURLs[0]);
	const missingByFile = $derived.by(() => {
		const missing = new Map<string, string[]>();
		for (const file of uploads) {
			const paths = file.requiredUploads?.filter((path) => !chosenUploads.has(path));
			if (paths?.length) missing.set(key(file), paths);
		}
		return missing;
	});
	const requiredFor = $derived.by(() => {
		const uses = new Map<string, string[]>();
		for (const file of uploads) {
			for (const path of file.requiredUploads ?? []) {
				const names = uses.get(path) ?? [];
				names.push(pathLabel(file));
				uses.set(path, names);
			}
		}
		return uses;
	});
	const missingPath = $derived(missingByFile.values().next().value?.[0]);
	const count = $derived(uploads.length + deletes.length + fetches.length);
	const prodWrite = $derived(target.stage === 'prod' && uploads.length + deletes.length > 0);
	// Abnahme R1, Befund 5: a pure fetch names its effect, a pull request, nothing written to the server.
	const transferLabel = $derived(count === 0 ? t('deploy.variant.noTransfer')
		: count === fetches.length ? t('deploy.variant.fetchOnly', { changes: changes(count) })
		: fetches.length && !prodWrite ? t('deploy.variant.transferMixed', { changes: changes(count - fetches.length), target: target.name, fetches: changes(fetches.length) })
		: t(prodWrite ? 'deploy.variant.release' : 'deploy.variant.transfer', { changes: changes(count), target: target.name }));
	// Abnahme R3, Befund 3: a mark from the server may belong to a pull request closed without merging, so fetching again stays
	// offered ("← Erneut holen"); the server refuses it while that pull request is open. Fetched in this view: not again.
	const canFetch = (file: CompareFile) => branchPullable(file) && !!source?.onDefaultBranch && !inPr[key(file)] && !githubOff;
	/** Abnahme R2, Befund 5: say that "← Holen" exists while nothing is chosen for fetching. */
	const fetchHint = $derived(!fetches.length && !pull?.ok && files.some((file) => !file.held && stateOf(file) !== 'same' && !prOf(file) && canFetch(file)));
	const fetchOnly = $derived(count > 0 && count === fetches.length);
	/** Befund 7: on another branch Holen is not silently missing. */
	const fetchDefaultOnly = $derived(!!source && !source.onDefaultBranch && files.some((file) => !file.held && branchPullable(file)));

	function belongs(file: CompareFile, which: Filter) {
		const state = file.uploadState ?? file.status;
		if (which === 'different') return state !== 'same';
		if (which === 'changed') return ['changed', 'older', 'conflict', 'unverified'].includes(state);
		return state === which;
	}
	function changes(n: number) { return t(n === 1 ? 'deploy.variant.changesOne' : 'deploy.variant.changesMany', { n }); }
	const stateOf = (file: CompareFile) => file.held ? 'held' : file.uploadState ?? file.status;
	const fmtSize = (size: number) => `${(size / 1024).toLocaleString('de-DE', { maximumFractionDigits: 2 })} KB`;
	const fmtDate = (date: string) => new Date(date).toLocaleString('de-DE', {
		day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'
	});

	function action(file: CompareFile): Action {
		if (!writeEnabled && actions[key(file)] !== 'fetch') return 'skip';
		if (actions[key(file)]) return actions[key(file)];
		if (file.wasRolledBack || prOf(file)) return 'skip';
		return ['new', 'changed', 'older'].includes(stateOf(file)) ? 'upload' : 'skip';
	}

	function cancelComparison() {
		activeComparison?.abort();
		activeComparison = undefined;
		loading = false;
		cancelled = true;
	}

	async function readComparison(resetRepository = false, preserveResult = false) {
		activeComparison?.abort();
		const controller = new AbortController();
		activeComparison = controller;
		const { signal } = controller;
		loading = true;
		verificationStale = true;
		compareStep = 1;
		cancelled = false;
		compareError = '';
		if (!preserveResult) { transferError = ''; fetchError = ''; alreadyOpen = undefined; }
		try {
			if (!info?.ok || resetRepository) {
				const next = await api.deployGitHub(target.id, repository || undefined, signal);
				if (signal.aborted) return;
				info = next;
				repository = next.repository ?? repository;
				branch = next.defaultBranch ?? '';
				ref = '';
				if (!next.ok) throw new Error(next.code ?? 'deploy_failed');
			}
			compareStep = 2;
			const result = await api.compareDeployTarget(target.id, { ...compareChoice(repository, branch, ref), inspectDependencies: true }, signal);
			if (signal.aborted) return;
			if (!result.ok) throw new Error(result.code ?? 'deploy_failed');
			comparison = result;
			comparedAt = clock = Date.now();
			verificationStale = false;
			opened = '';
			actions = {};
			partial = {};
			sections = {};
			limit = 60;
			if (sourceSettings) sourceSettings.open = false;
		} catch (error) {
			if (!signal.aborted) compareError = deployErrorText(error instanceof Error && error.constructor === Error ? error.message : error);
		} finally {
			if (activeComparison === controller) {
				activeComparison = undefined;
				loading = false;
			}
		}
	}

	onMount(() => {
		if (canEdit && !historyOpen) void readComparison();
		if (canEdit) void readPlans();
		const timer = setInterval(() => {
			clock = Date.now();
			if (canEdit && !transferring && !approval) void readPlans();
		}, 30000);
		return () => clearInterval(timer);
	});
	onDestroy(() => activeComparison?.abort());

	/** Sections count only while the file is set to fetch. */
	const sectionsOf = (file: CompareFile) => (action(file) === 'fetch' ? (sections[key(file)] ?? []) : []);

	function toggleFetchSection(selection: DeployPartialUpload) {
		const file = files.find((f) => key(f) === opened);
		if (!file) return;
		const chosen = sectionsOf(file);
		const rest = chosen.filter((b) => b.serverStart !== selection.serverStart || b.repoStart !== selection.repoStart);
		sections[opened] = rest.length === chosen.length ? [...chosen, selection] : rest;
		actions[opened] = sections[opened].length ? 'fetch' : 'skip';
		delete partial[opened];
	}

	function chooseSection(selection: DeployPartialUpload | null) {
		if (selection) {
			delete sections[opened];
			partial[opened] = selection;
			actions[opened] = files.find((file) => key(file) === opened)?.uploadState === 'conflict' ? 'overwrite' : 'upload';
		} else {
			delete partial[opened];
		}
	}

	/** What the person chose, taken at the click: an upload before the fetch compares again and clears the selection. */
	const fetchChoice = (files: CompareFile[]) => ({ files, blocks: files.flatMap(sectionsOf), commit: source?.commit });
	type FetchChoice = ReturnType<typeof fetchChoice>;

	async function fetchFiles({ files: selected, blocks, commit }: FetchChoice, from = repository) {
		if (selected.length === 0) return;
		retryFailed = false;
		alreadyOpen = undefined;
		fetchError = '';
		const failed = (reason: unknown) => { fetchError = t('deploy.variant.fetchFailed', { reason: deployErrorText(reason) }); };
		try {
			pull = await fetchToBranch(api, {
				target, repository: from, paths: selected.map(pathLabel), blocks, baseCommit: commit, reviewCard: target.reviewCardOnFetch !== false
			});
		} catch (error) {
			failed(error);
			return;
		}
		if (!pull.ok) {
			const open = pull.pr?.pullRequest?.number;
			if (pull.code === 'deploy_pull_already_open' && open) {
				const url = pull.pr?.pullRequest?.url ?? '';
				for (const file of selected) {
					actions[key(file)] = 'skip';
					inPr[key(file)] = { number: open, url };
				}
				alreadyOpen = { number: open, url };
				return;
			}
			if (pull.code && GITHUB_SETUP_CODES.has(pull.code)) {
				githubOff = pull.code;
				for (const file of selected) actions[key(file)] = 'skip';
				return;
			}
			failed(pull.code);
			return;
		}
		const opened = pull.pr?.pullRequest;
		for (const file of selected) {
			actions[key(file)] = 'skip';
			if (opened?.number) inPr[key(file)] = { number: opened.number, url: opened.url };
		}
	}

	/** Card 6D52838B: a plan locked by a server change fetches that change as a pull request; the result shows in the compare view. */
	async function fetchFromPlan(chosen: { path: string; serverPath: string }[], from: string) {
		if (transferring || !chosen.length) return;
		transferring = true;
		transferError = '';
		try {
			const known = chosen.map((c) => files.find((file) => key(file) === c.serverPath) ?? ({ ...c } as CompareFile));
			// From the approval or the history: back to the compare view, where the pull request shows.
			approval = null;
			if (historyOpen) toggleHistory();
			await fetchFiles({ files: known, blocks: [], commit: undefined }, from);
			// The plans name the pull request now (abnahme R2, B1): no second fetch offered for the same server state.
			await readPlans();
		} catch (error) {
			transferError = deployErrorText(error);
		} finally {
			transferring = false;
		}
	}

	/**
	 * Abnahme R2, B1: the server change of a lock sits in a pull request; once it is merged, the same files are proposed anew from
	 * the default branch, where the merge lands, whatever branch the old proposal came from (abnahme R3, N1). The request replaces the old one.
	 */
	async function repropose(old: DeployPlan) {
		const from = old.source;
		if (transferring || !from) return;
		transferring = true;
		transferError = '';
		plansMessage = '';
		try {
			const uploads = [...new Set([...old.files.filter((f) => f.action === 'upload').map((f) => f.serverPath), ...old.blockers.map((b) => b.serverPath)])];
			const result = await api.createDeployPlan(target.id, {
				repository: from.repository, ref: reproposeRef(from),
				only: uploads, deletes: old.files.filter((f) => f.action === 'delete').map((f) => f.serverPath)
			});
			if (!result.ok || !result.plan) {
				transferError = deployErrorText(result.code);
				return;
			}
			const fresh = await api.requestDeployPlan(result.plan.id);
			approval = null;
			await readPlans();
			if (canDeploy) await showApproval(fresh);
			else plansMessage = t('deploy.plans.reproposed');
		} catch (error) {
			transferError = deployErrorText(error);
		} finally {
			transferring = false;
		}
	}

	async function retryHandover() {
		if (!pull?.card || transferring) return;
		transferring = true;
		retryFailed = false;
		try {
			const agent = pull.retryConnection ?? (await api.getHandoverConnection(target.projectID)).connection;
			if (!agent) {
				pull = { ...pull, connectionFailed: false, noConnection: true };
				return;
			}
			await api.setTaskConnection(pull.card.id, agent.grantID);
			pull = { ...pull, connectionFailed: false, retryConnection: undefined, connection: agent };
		} catch {
			retryFailed = true;
		} finally {
			transferring = false;
		}
	}

	async function readPlans() {
		const load = ++plansLoad;
		try {
			const result = await api.deployPlans(target.id);
			if (load !== plansLoad) return;
			plans = result.items;
			plansStatus = 'ready';
			// "Rückweg geplant" only while that way back is still open (abnahme f-6b118920, Befund 6).
			if (plansMessage === t('deploy.plans.rollbackPlanned') && !plans.some((p) => p.kind === 'rollback' && isOpenPlan(p))) plansMessage = '';
		} catch {
			if (load === plansLoad) plansStatus = 'failed';
		}
	}

	function toggleHistory() {
		if (!historyOpen) void readPlans();
		else if (canEdit && (!comparison || verificationStale)) void readComparison(false, true);
		onhistory();
	}

	async function approve(plan: DeployPlan, overwrite: boolean) {
		if (plan.state === 'planned') await api.requestDeployPlan(plan.id);
		run = await api.approveDeployPlan(plan.id, overwrite, plan.stage === 'prod');
		if (historyOpen) {
			verificationStale = true;
			return;
		}
		if (run.state !== 'succeeded') {
			if (run.written.length > 0) {
				await readComparison(false, true);
				verificationStale = true;
			}
			return;
		}
		await readComparison(false, true);
	}

	async function showApproval(plan: DeployPlan, options: { overwrite?: boolean; draft?: boolean; restoresRemoved?: boolean } = {}) {
		const { overwrite = false, draft = false, restoresRemoved = false } = options;
		transferError = '';
		approval = { plan, overwrite, draft, own: draft || plan.ownProposal === true, restoresRemoved };
		await tick();
		approvalHeading?.focus();
	}

	async function transfer() {
		if (transferring || loading || verificationStale || compareError || missingPath || !source || !count) return;
		transferring = true;
		transferError = '';
		fetchError = '';
		run = null;
		pull = null;
		/** Next to a Holen the message must say which of the two failed. */
		let withFetch = false;
		const uploadFailed = (text: string) => (withFetch ? t('deploy.variant.uploadFailed', { reason: text }) : text);
		try {
			const selected = new Map([...uploads.map((file) => [key(file), 'upload'] as const), ...deletes.map((file) => [key(file), 'delete'] as const)]);
			const toFetch = fetchChoice([...fetches]);
			// Card E5A5DEC2: Holen runs at once and first; it never waits for the upload or its approval.
			withFetch = toFetch.files.length > 0;
			await fetchFiles(toFetch);
			if (!selected.size) return;
			const overrides = new Set(uploads.filter((file) => action(file) === 'overwrite').map(key));
			const result = await api.createDeployPlan(target.id, {
				repository: source.repository, ref: source.commit, only: uploads.map(key), deletes: deletes.map(key),
				...(uploads.some((file) => partial[key(file)]) ? { partial: uploads.flatMap((file) => partial[key(file)] ?? []) } : {})
			});
			if (!result.ok || !result.plan) {
				transferError = uploadFailed(deployErrorText(result.code));
				return;
			}
			const plan = result.plan;
			if (plan.blocked && (!plan.overridable || plan.blockers.some((item) => !overrides.has(item.serverPath)))) {
				transferError = t('deploy.variant.changedSinceCompare');
				if (plan.blockers.length) transferError += ` ${blockerText(plan.blockers[0])}`;
				transferError = uploadFailed(transferError);
				return;
			}
			if (plan.files.length !== selected.size || plan.files.some((file) => selected.get(file.serverPath) !== file.action)) {
				transferError = uploadFailed(t('deploy.variant.skipped'));
				return;
			}
			const draft = { ...plan, state: 'planned' };
			// Befund 4: an upload next to a fetch asks first; nothing preselected is written silently.
			if (plan.stage === 'prod' || target.stage === 'prod' || deletes.length || overrides.size || toFetch.files.length) {
				await showApproval(draft, { overwrite: plan.blocked, draft: true });
			} else {
				await approve(draft, false);
				await readPlans();
			}
		} catch (error) {
			transferError = uploadFailed(deployErrorText(error));
		} finally {
			transferring = false;
		}
	}

	async function settleApproval(action: 'approve' | 'cancel' | 'back') {
		if (!approval || transferring) return;
		const { plan, overwrite, draft } = approval;
		transferring = true;
		transferError = '';
		try {
			if (action === 'cancel') await api.rejectDeployPlan(plan.id);
			else if (action === 'approve' && (draft ? !plan.blocked || plan.overridable : canApprove(plan))) {
				await approve(plan, overwrite);
			}
			if (action !== 'back') await readPlans();
			approval = null;
			await tick();
			if (!historyOpen) mainButton?.focus();
		} catch (error) {
			transferError = deployErrorText(error);
		} finally {
			transferring = false;
		}
	}

	async function undo(previous: DeployPlan, fromHistory = false) {
		if (!previous.canRollback || transferring) return;
		transferring = true;
		transferError = '';
		plansMessage = '';
		try {
			const result = await api.rollbackDeployPlan(previous.id);
			if (!result.ok || !result.plan) {
				transferError = deployErrorText(result.code);
				return;
			}
			const plan = result.plan;
			if (fromHistory) {
				plansMessage = t('deploy.plans.rollbackPlanned');
				await readPlans();
				if (previous.kind === 'rollback' && canDeploy) await showApproval(plan, { draft: true, restoresRemoved: takesBack(plans, previous) });
			} else if (plan.blocked && !plan.overridable) {
				transferError = t('deploy.variant.changedSinceCompare');
			} else if (plan.stage === 'prod' || plan.blocked || previous.kind === 'rollback') {
				await showApproval(plan, { draft: true, restoresRemoved: takesBack(plans, previous) });
			} else {
				await approve(plan, false);
				await readPlans();
			}
		} catch (error) {
			transferError = deployErrorText(error);
		} finally {
			transferring = false;
		}
	}
</script>

<!-- What Holen did: shown in the compare view and above the upload question. -->
{#snippet fetchOutcome()}
	{#if fetchError}
		<div class="border-destructive/40 bg-destructive/5 rounded-2xl border px-4 py-3 text-sm" data-testid="deploy-fetch-error" role="alert">
			<p class="font-medium text-destructive [overflow-wrap:anywhere]">{fetchError}</p>
		</div>
	{/if}
	{#if alreadyOpen}
		<Card role="status" class="flex flex-wrap items-center gap-3 px-4 py-3 text-sm" data-testid="deploy-pull-already-open">
			<span class="[overflow-wrap:anywhere]">{t('deploy.branch.alreadyOpen', { n: alreadyOpen.number })}</span>
			{#if alreadyOpen.url}<a class="text-ui-accent-ink underline" href={alreadyOpen.url} target="_blank" rel="noopener noreferrer">{t('deploy.sync.prLink')}</a>{/if}
		</Card>
	{/if}
	{#if githubOff}
		<div class="border-destructive/40 bg-destructive/5 flex flex-col gap-1 rounded-2xl border px-4 py-3 text-sm" data-testid="deploy-github-off" role="alert">
			<p class="font-medium text-destructive [overflow-wrap:anywhere]">{deployErrorText(githubOff)}</p>
			<p class="[overflow-wrap:anywhere]">{t('deploy.branch.githubOffNext')}</p>
			{#if conflicts}<p class="[overflow-wrap:anywhere]" data-testid="deploy-github-off-conflicts">{t(writeEnabled ? 'deploy.branch.githubOffConflicts' : 'deploy.branch.githubOffConflictsRead')}</p>{/if}
		</div>
	{/if}
	{#if pull?.ok && pull.pr?.pullRequest}
		<Card role="status" class="flex flex-wrap items-center gap-3 px-4 py-3 text-sm" data-testid="deploy-branch-result">
			<span class="font-semibold">{t(pull.pr.files?.length === 1 ? 'deploy.branch.openedOne' : 'deploy.branch.opened', { n: pull.pr.pullRequest.number, count: pull.pr.files?.length ?? 0, path: pull.pr.files?.[0]?.serverPath ?? pull.pr.files?.[0]?.path ?? '' })}</span>
			<a class="text-ui-accent-ink underline" href={pull.pr.pullRequest.url} target="_blank" rel="noopener noreferrer">{t('deploy.sync.prLink')}</a>
			{#if pull.card}{@const cardID = pull.card.id}<a class="text-ui-accent-ink underline" href={buildPath({ view: 'project', projectID: target.projectID, sub: 'deploy', card: { type: 'task', id: cardID } })}
				onclick={(e: MouseEvent) => {
					// The shell applies routes on popstate only: a plain click opens the card window itself, a new tab keeps the link.
					if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
					e.preventDefault();
					cardDetail.open({ type: 'task', id: cardID });
				}}>{t('deploy.branch.cardLink')}</a>{/if}
			{#if pull.cardFailed}<span>{t('deploy.branch.cardFailed')}</span>{/if}
			{#if pull.connection}<span data-testid="deploy-branch-connection">{t('deploy.branch.cardFor', { name: pull.connection.name })}</span>{/if}
			{#if pull.noConnection}<span data-testid="deploy-branch-connection">{t('deploy.branch.cardNoConnection')}</span>{/if}
			{#if pull.connectionFailed}
				<span data-testid="deploy-branch-connection">{pull.retryConnection ? t('deploy.branch.cardConnectionFailed', { name: pull.retryConnection.name }) : t('deploy.branch.cardConnectionUnknown')}</span>
				<Button size="sm" variant="outline" disabled={transferring} data-testid="deploy-branch-retry-connection" onclick={() => void retryHandover()}>{pull.retryConnection ? t('deploy.branch.retryConnection', { name: pull.retryConnection.name }) : t('deploy.branch.retryHandover')}</Button>
				{#if retryFailed}<span class="text-destructive basis-full font-medium" role="alert" data-testid="deploy-branch-retry-failed">{t('deploy.branch.retryFailed')}</span>{/if}
			{/if}
			{#if pull.noCard}<span data-testid="deploy-branch-no-card">{t('deploy.branch.noCard')}</span>{/if}
		</Card>
	{/if}
{/snippet}

{#if approval}
	{@const plan = approval.plan}
	{@const undoing = plan.kind === 'rollback'}
	{@const reapplying = undoing && (approval.restoresRemoved || plans.some((previous) => previous.id === plan.sourcePlanID && takesBack(plans, previous)))}
	{@const red = plan.stage === 'prod' || plan.summary.delete > 0 || reapplying}
	{@const mayConfirm = writeEnabled && (approval.draft ? !plan.blocked || plan.overridable : canApprove(plan))}
	{@const origin = planSource(plan)}
	{@render fetchOutcome()}
	<Card class="flex flex-col gap-4 p-4 sm:p-5" data-testid="deploy-approval">
		<h2 bind:this={approvalHeading} tabindex="-1" class="text-xl font-semibold">
			{undoing ? t(reapplying ? 'deploy.variant.reapplyQuestion' : 'deploy.variant.undoQuestion', { target: plan.targetName })
				: t('deploy.variant.question', { changes: changes(plan.files.length), target: plan.targetName })}
		</h2>
		<p class="text-muted-foreground text-sm">{t('deploy.variant.backup')}</p>
		{#if reapplying}
			<p class="text-destructive text-sm">{t('deploy.variant.restoreWarning')}</p>
		{/if}
		{#if plan.stage === 'prod'}
			<p class="text-sm font-semibold [overflow-wrap:anywhere]">{t('deploy.plans.confirmText', { name: target.name, endpoint: endpointLabel(target) })}</p>
		{/if}
		{#if !approval.own && (plan.requestedBy ?? plan.createdBy)}
			<p class="text-muted-foreground text-sm">{t(plan.requestedBy ? 'deploy.plans.requestedBy' : 'deploy.plans.createdBy', { name: (plan.requestedBy ?? plan.createdBy)! })}</p>
		{/if}
		{#if origin}
			<p class="text-muted-foreground text-sm [overflow-wrap:anywhere]" data-testid="deploy-approval-source">{origin.text}</p>
			{#if origin.warning && plan.source}
				<p class="text-warning text-sm">{t('deploy.plans.source.notDefault', { branch: plan.source.defaultBranch })}</p>
			{/if}
		{/if}
		{#if plan.note}<p class="text-sm [overflow-wrap:anywhere]">{plan.note}</p>{/if}
		{#if plan.summary.delete}<p class="text-destructive text-sm font-medium">{t('deploy.variant.deleteConfirm')}</p>{/if}
		<ul class="surface-well divide-y rounded-2xl" aria-label={t('deploy.variant.action')}>
			{#each plan.files as file (file.serverPath)}
				<!-- The same chips as the history (abnahme R2, B2): "Server-Änderung", "Ersetzt alten Stand". -->
				<li class="flex flex-wrap justify-between gap-2 px-3 py-2 text-sm [overflow-wrap:anywhere]" data-testid="deploy-approval-file">
					<span class="min-w-0"><DeployFileStatus status={file.reason} /><span class="font-medium">{file.serverPath}</span><DeployTakenOver number={file.takenOverIn} /></span>
					<span class={file.action === 'delete' ? 'text-destructive' : 'text-muted-foreground'}>
						{t(file.action === 'delete' ? 'deploy.variant.delete' : 'deploy.variant.upload')}
					</span>
				</li>
			{/each}
		</ul>
		{#if plan.blocked}
			<!-- The same explanation, diff and pull request as on the history card, with the checkbox the text names (abnahme f-84961703, B1, B4). -->
			<DeployLockBox {plan} targetID={target.id} serverLabel={target.name} busy={transferring} overrideWay={mayConfirm ? 'here' : null}
				pulled={inPr} onfetch={canEdit ? (chosen, from) => void fetchFromPlan(chosen, from) : undefined}
				onrepropose={canEdit && !approval.draft ? () => void repropose(plan) : undefined}>
				{#if plan.overridable}
					<label class="flex min-h-11 items-center gap-2 font-medium">
						<Checkbox bind:checked={approval.overwrite} data-testid="deploy-plan-override" />
						{t(isFirstUploadLock(plan.blockers) ? 'deploy.plans.overrideFirst' : 'deploy.plans.override')}
					</label>
				{/if}
			</DeployLockBox>
		{/if}
		{#if !approval.draft && !isDecidable(plan)}
			<p class="text-muted-foreground text-sm">{t('deploy.plans.unasked')}</p>
		{/if}
		{#if transferError}<p class="text-destructive text-sm" role="alert">{transferError}</p>{/if}
		<div class="flex flex-wrap justify-end gap-2">
			{#if !approval.draft}
				<!-- Abnahme R2, B4: say what each way does; the proposal keeps waiting, or it is withdrawn (own) or rejected. -->
				<Button variant="ghost" disabled={transferring} data-testid="deploy-approval-later" onclick={() => void settleApproval('back')}>{t('deploy.variant.later')}</Button>
			{/if}
			<Button variant="outline" disabled={transferring} data-testid="deploy-approval-cancel" onclick={() => void settleApproval('cancel')}>
				{t(approval.draft ? 'common.cancel' : approval.own ? 'deploy.plans.withdraw' : 'deploy.plans.reject')}</Button>
			{#if mayConfirm}
				<Button variant={red ? 'destructive' : 'default'} disabled={transferring || (plan.blocked && !approval.overwrite)}
					class={['h-auto min-h-9 max-w-full whitespace-normal px-3 py-2 [overflow-wrap:anywhere]', red && warningButton]} data-testid="deploy-approval-confirm" onclick={() => void settleApproval('approve')}>
					{transferring ? t('deploy.variant.busy') : undoing ? t(reapplying ? 'deploy.variant.approveReapply' : 'deploy.variant.approveUndo', { target: plan.targetName })
						: t('deploy.variant.approve', { changes: changes(plan.files.length), target: plan.targetName })}
				</Button>
			{/if}
		</div>
	</Card>
{:else if historyOpen}
	{#if transferError}<p class="text-destructive mb-3 text-sm" role="alert">{transferError}</p>{/if}
	<DeployPlans {target} {focusPlan} {canDeploy} {plans} status={plansStatus} busy={transferring} message={plansMessage}
		onback={toggleHistory} onreload={() => void readPlans()} onreview={(plan) => void showApproval(plan)} onrollback={(plan) => void undo(plan, true)}
		pulled={inPr} onfetch={canEdit ? (chosen, from) => void fetchFromPlan(chosen, from) : undefined}
		onrepropose={canEdit ? (plan) => void repropose(plan) : undefined} />
{:else}
	<div class="flex min-w-0 flex-col gap-3">
		<Card class="flex flex-wrap items-center gap-3 px-3 py-3 sm:px-4">
			{@render targetPicker(transferring)}
			<div class="min-w-0 flex-1 text-sm [overflow-wrap:anywhere] max-sm:basis-full">
				{#if comparison}
					<p class="flex items-center gap-2 font-semibold"><span class="bg-success-fill size-2 shrink-0 rounded-full" aria-hidden="true"></span>
						{t('deploy.variant.connection', { host: target.host + (target.basePath ? `/${target.basePath.replace(/^\//, '')}` : '') })}
					</p>
					{#if source}
						<p class="text-muted-foreground text-xs" data-testid="deploy-sync-source">{t('deploy.variant.source', { repository: source.repository, ref: source.ref })}</p>
						<p class="text-muted-foreground text-xs">{t(comparedMinutes ? 'deploy.variant.checkedAgo' : 'deploy.variant.checkedNow', { minutes: comparedMinutes })}</p>
					{/if}
				{/if}
			</div>
			{#if canEdit}
				<Button size="sm" variant="ghost" disabled={transferring} onclick={toggleHistory}>{t('deploy.plans.open')}</Button>
				<Button size="sm" variant="ghost" disabled={loading || transferring} onclick={() => void readComparison()}>
					<RefreshCw aria-hidden="true" />{t('deploy.variant.refresh')}
				</Button>
			{/if}
			{#if canManage}
				<Button size="sm" variant="outline" data-testid="deploy-tab-manage" disabled={transferring} onclick={onmanage}>
					<Settings aria-hidden="true" />{t('deploy.variant.settings')}
				</Button>
			{/if}
		</Card>

		{#if canEdit && plansStatus === 'failed'}
			<div class="flex flex-wrap items-center gap-2 text-sm" role="status">
				<p>{t('deploy.plans.loadFailed')}</p>
				<Button size="sm" variant="outline" onclick={() => void readPlans()}>{t('deploy.plans.reload')}</Button>
			</div>
		{/if}
		{#if pending.length}
			<Card role="region" class="p-4" aria-labelledby="deploy-pending-title" data-testid="deploy-pending">
				<h3 id="deploy-pending-title" class="text-sm font-semibold">{t(pending.length === 1 ? 'deploy.variant.pendingOne' : 'deploy.variant.pendingMany', { n: pending.length })}</h3>
				<ul class="mt-1 divide-y">
					{#each pending as plan (plan.id)}
						<li class="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
							<div class="flex min-w-0 flex-col gap-1">
								<span class="[overflow-wrap:anywhere]">{plan.requestedBy ?? plan.createdBy ?? t('deploy.variant.proposal')} · {changes(plan.files.length)}</span>
								{#if pendingLockText(plan, inPr)}
									<span class="text-warning flex items-center gap-1.5 text-xs font-medium [overflow-wrap:anywhere]" data-testid="deploy-pending-locked"><Lock class="size-3.5 shrink-0" aria-hidden="true" />{pendingLockText(plan, inPr)}</span>
								{/if}
							</div>
							{#if canDeploy}<Button variant="outline" size="sm" disabled={transferring} onclick={() => void showApproval(plan)}>{t('deploy.variant.reviewPlan')}</Button>{/if}
						</li>
					{/each}
				</ul>
				{#if !canDeploy}<p class="text-muted-foreground text-sm">{t('deploy.plans.needsDeploy')}</p>{/if}
			</Card>
		{/if}
		{#if !canEdit}
			<p class="text-muted-foreground text-sm">{t('deploy.variant.readOnly')}</p>
		{/if}
		{#if canEdit && loading}
			<Card class="flex flex-wrap items-center gap-3" data-testid="deploy-compare-loading">
				<div class="min-w-0 flex-1">
					<p role="status" class="text-sm">{t(compareStep === 1 ? 'deploy.variant.progressSource' : 'deploy.variant.progressServer')}</p>
					<progress class="comparison-progress w-full rounded-full" max="2" value={compareStep - 1} aria-label={t('deploy.sync.comparing')}></progress>
				</div>
				<Button variant="outline" onclick={cancelComparison}>{t('common.cancel')}</Button>
			</Card>
		{:else if cancelled}
			<p role="status" class="text-muted-foreground text-sm">{t('deploy.variant.cancelled')}</p>
		{/if}
		{#if compareError}
			<Card class="text-sm">
				<p class="text-destructive" role="alert">{compareError}</p>
				{#if comparedAt}<p>{t('deploy.variant.lastConnection', { time: fmtDate(new Date(comparedAt).toISOString()) })}</p>{/if}
				<div class="mt-2 flex flex-wrap gap-2">
					<Button size="sm" variant="outline" onclick={() => void readComparison()}>{t('deploy.variant.retryCompare')}</Button>
					{#if canManage}<Button size="sm" variant="outline" onclick={onmanage}>{t('deploy.variant.checkTarget')}</Button>{/if}
				</div>
			</Card>
		{/if}
		{#if transferError}
			<div class="border-destructive/40 bg-destructive/5 rounded-2xl border px-4 py-3 text-sm" data-testid="deploy-transfer-error" role="alert">
				<p class="font-medium text-destructive [overflow-wrap:anywhere]">{transferError}</p>
			</div>
		{/if}
		{@render fetchOutcome()}
		{#if run}
			<Card class="flex flex-wrap items-center gap-3 px-4 py-3" data-testid="deploy-result">
				<div class="min-w-0 basis-full text-sm [overflow-wrap:anywhere] sm:flex-1">
					{#if run.state === 'succeeded'}
						<p role="status" class="text-success font-semibold">
							{run.kind === 'rollback' ? t(takesBack(plans, run) ? 'deploy.variant.restored' : 'deploy.variant.reapplied', { target: run.targetName })
								: t('deploy.variant.transferred', { changes: changes(run.written.length), target: run.targetName })}
							{#if run.healthStatus}{t('deploy.variant.httpOK')}
							{:else if run.written.length}{t('deploy.variant.missingHealth')}{/if}
						</p>
						{#if run.timeKept === false}<p class="text-muted-foreground" data-testid="deploy-plan-timenote">{t('deploy.timeNote')}</p>{/if}
					{:else}
						<div role="alert" class="space-y-1">
							<p class="text-destructive font-semibold">{transferFailureText(run)}</p>
							{#if run.failedStep === 'health' && run.written.length}
								<p>{t('deploy.variant.failureFiles', { paths: run.written.slice(0, 3).join(', ') + (run.written.length > 3 ? t('deploy.variant.failureMore', { n: run.written.length - 3 }) : '') })}</p>
								{#if run.failedHealthURL}<p>{t('deploy.variant.failurePage', { url: run.failedHealthURL })}</p>{/if}
								{#if run.canRollback}<p>{t('deploy.variant.failureBackup')}</p>{/if}
							{/if}
							{#if run.written.length && run.failedStep !== 'health'}
								<p>{changedAnywayText(run.written.length, true)}</p>
							{/if}
						</div>
					{/if}
				</div>
				{#if siteLink && run.written.length}
					<a class="text-ui-accent-ink text-sm font-medium underline underline-offset-2" href={siteLink} target="_blank" rel="noopener noreferrer">{t('deploy.variant.openSite')}</a>
				{/if}
				{#if canDeploy && run.canRollback}
					<Button size="sm" variant="outline" disabled={transferring} onclick={() => run && void undo(run)}>{t(takesBack(plans, run) ? 'deploy.variant.returnToRemovedVersion' : 'deploy.variant.undo')}</Button>
				{/if}
			</Card>
		{/if}
		{#if comparison}
			<Card class="sticky top-12 z-10 flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5 sm:static sm:px-4" data-testid="deploy-action-bar">
				<div class="text-muted-foreground flex min-w-0 flex-1 flex-wrap gap-x-3 gap-y-1 text-sm">
					<span>{t('deploy.variant.uploadCount', { n: uploads.length })}</span>
					{#if deletes.length}<span class="text-destructive">{t('deploy.variant.deleteCount', { n: deletes.length })}</span>{/if}
					{#if fetches.length}<span>{t('deploy.variant.fetchCount', { n: fetches.length })}</span>{/if}
					{#if conflicts}<span class="text-warning">{t(conflicts === 1 ? 'deploy.variant.conflictOne' : 'deploy.variant.conflicts', { n: conflicts })}</span>{/if}
					{#if skippedCount}<span>{t('deploy.variant.skippedCount', { n: skippedCount })}</span>{/if}
					{#if selectedOutsideView}<span class="font-medium">{t('deploy.variant.outsideSelection', { n: selectedOutsideView })}</span>{/if}
				</div>
				{#if canDeploy || fetches.length}
					<Button bind:ref={mainButton} variant={prodWrite ? 'destructive' : 'default'} disabled={!count || transferring || loading || !!compareError || !!missingPath || verificationStale}
						class={['max-sm:w-full h-auto min-h-10 whitespace-normal [overflow-wrap:anywhere]', prodWrite && warningButton]} data-testid="deploy-transfer" onclick={() => void transfer()}>
						{#if fetchOnly}<ArrowLeft aria-hidden="true" class="hidden min-[360px]:inline-block" />{:else}<ArrowRight aria-hidden="true" class="hidden min-[360px]:inline-block" />{/if}{transferring ? t(fetchOnly ? 'deploy.branch.running' : 'deploy.variant.busy') : transferLabel}
					</Button>
				{/if}
			</Card>
			<DotDisplay class="max-sm:[&_canvas]:hidden max-sm:[&_figcaption>span:first-child]:text-4xl" data-testid="deploy-screen" series={screen.series} labels={screen.labels}
				highlight={screen.highlight} value={screen.total} empty={t('deploy.variant.none')}
				label={t(screen.total === 1 ? 'deploy.variant.screenOne' : 'deploy.variant.screenMany')} />
			{#if fetchDefaultOnly}<p class="text-muted-foreground text-sm" data-testid="deploy-fetch-default-only">{t('deploy.variant.prUnavailable', { branch: source?.defaultBranch ?? 'main' })}</p>{/if}
			{#if fetchHint}<p class="text-muted-foreground text-sm" data-testid="deploy-fetch-hint">{t('deploy.variant.fetchHint')}</p>{/if}
			{#if missingPath}<p class="text-destructive text-sm [overflow-wrap:anywhere]" role="alert">{t('deploy.variant.missingDependency', { path: missingPath })}</p>{/if}
			{#if writeEnabled && healthURLs.length === 0}
				<p class="text-muted-foreground text-sm">{t('deploy.variant.missingHealth')}</p>
			{:else if !canDeploy}
				<p class="text-muted-foreground text-sm">{t('deploy.variant.noWriteRole')}</p>
			{:else if !isWritable(target)}
				<p class="text-muted-foreground text-sm">{t('deploy.prod.plain')}</p>
			{/if}
			<div class="flex min-w-0 flex-wrap items-center gap-2">
				<div class="surface-well flex flex-wrap gap-1.5 rounded-2xl p-1.5 pb-2" role="group" aria-label={t('deploy.sync.filter')}>
					{#each filters as option (option)}
						<Button size="sm" variant={filter === option ? 'secondary' : 'ghost'} class="min-h-9 px-2.5 text-xs"
								data-testid={`deploy-filter-${option}`} aria-pressed={filter === option} onclick={() => { filter = option; limit = 60; }}>
							{#if filter === option}<Check class="size-3" aria-hidden="true" />{/if}
							{t(`deploy.variant.${option}`)} <span class="text-muted-foreground tabular-nums">{files.filter((file) => belongs(file, option)).length}</span>
						</Button>
					{/each}
				</div>
				<div class="relative min-w-32 flex-1 sm:ml-auto sm:max-w-52">
					<Search class="pointer-events-none text-muted-foreground absolute top-2.5 left-2.5 size-4" aria-hidden="true" />
					<Input class="h-9 pl-8 text-sm" aria-label={t('deploy.variant.search')} placeholder={t('deploy.variant.search')} bind:value={query} oninput={() => (limit = 60)} />
				</div>
			</div>

			<Card class="overflow-hidden p-0" role="table" aria-label={t('deploy.tab.label')}>
				<div role="row" class="files-grid label-mono bg-muted/60 hidden border-b px-3 py-2.5 sm:grid">
					<span role="columnheader">{t('deploy.variant.local', { ref: source?.ref ?? '–' })}</span>
					<span role="columnheader" class="text-center">{t('deploy.variant.action')}</span>
					<span role="columnheader" class="text-right">{t('deploy.variant.server', { target: target.name })}</span>
				</div>
				{#each visible.slice(0, limit) as file (key(file))}
					{@const state = stateOf(file)}
					{@const choice = action(file)}
					{@const uses = requiredFor.get(key(file))}
					{@const needed = missingByFile.get(key(file)) ?? file.requiredUploads}
					<div role="row" class={['files-grid grid items-center gap-x-2 gap-y-1 border-b px-3 py-2.5 last:border-b-0 sm:gap-x-4', opened === key(file) && 'bg-ui-accent/10']}
						data-testid="deploy-sync-file" data-path={file.path} data-status={file.status}>
						<div role="cell" class="file-local min-w-0">
							<DeployFileStatus status={shownState(file, !!prOf(file))} />
							{#if !file.held}
								<Button variant="link" class={['h-auto max-w-full shrink whitespace-normal p-0 text-sm font-medium text-foreground underline underline-offset-2 [overflow-wrap:anywhere] text-left', file.status === 'serverOnly' && 'sm:hidden']}
									aria-label={`${pathLabel(file)} · ${t('deploy.variant.showDiff')}`} aria-expanded={opened === key(file)} data-testid="deploy-sync-open" onclick={() => (opened = opened === key(file) ? '' : key(file))}>
									{pathLabel(file)}
								</Button>
								{#if file.status === 'serverOnly'}<span class="text-muted-foreground hidden text-xs sm:inline">{t('deploy.variant.absent')}</span>{/if}
							{:else}
								<span class="text-sm font-medium [overflow-wrap:anywhere]">{pathLabel(file)}</span>
								<p class="text-muted-foreground text-xs">{t(file.held === 'secret_name' ? 'deploy.variant.secretReason' : 'deploy.variant.pathReason')}</p>
							{/if}
							{#if needed?.length}<p class={['mt-1 text-xs [overflow-wrap:anywhere]', missingByFile.has(key(file)) ? 'text-destructive' : 'text-muted-foreground']}>{t('deploy.variant.requiresPaths', { paths: needed.join(', ') })}</p>{/if}
							{#if uses?.length}<p class="text-muted-foreground text-xs [overflow-wrap:anywhere]">{t('deploy.variant.requiredFor', { paths: uses.slice(0, 3).join(', ') })}</p>{/if}
							{#if file.wasRolledBack}<p class="text-warning text-xs">{t('deploy.variant.skippedAfterRollback')}</p>{/if}
							{#if partial[key(file)]}<p class="text-muted-foreground text-xs">{t('deploy.variant.partialSelected')}</p>{/if}
							{#if sectionsOf(file).length}{@const n = sectionsOf(file).length}<p class="text-muted-foreground text-xs" data-testid="deploy-fetch-sections">{t(n === 1 ? 'deploy.variant.fetchSectionOne' : 'deploy.variant.fetchSectionMany', { n })}</p>{/if}
							{#if prRef(file)}{@const pr = prRef(file)!}<p class="text-ui-accent-ink text-xs font-medium" data-testid="deploy-in-pr">{#if pr.url}<a class="underline underline-offset-2" href={pr.url} target="_blank" rel="noopener noreferrer">{t('deploy.variant.inPr', { n: pr.number })}</a>{:else}{t('deploy.variant.inPr', { n: pr.number })}{/if}</p>{/if}
							<DeployTakenOver number={file.takenOverIn} />
							{#if prOf(file) && action(file) === 'fetch'}<p class="text-muted-foreground text-xs" data-testid="deploy-fetch-again-note">{t('deploy.variant.fetchAgainNote', { n: prOf(file)! })}</p>{/if}
							{#if file.status !== 'serverOnly'}
								<p class="text-muted-foreground mt-1 text-xs tabular-nums">
									<span class="block sm:hidden">{t('deploy.variant.local', { ref: source?.ref ?? '–' })}</span>
									{file.repoSize == null ? t('deploy.variant.absent') : fmtSize(file.repoSize)}
									{#if file.repoModified}{' · '}{t('deploy.variant.localChanged', { date: fmtDate(file.repoModified) })}
									{:else if source?.committedAt && file.repoSize != null}{' · '}{t('deploy.variant.snapshotDate', { date: fmtDate(source.committedAt) })}{/if}
								</p>
							{/if}
						</div>
						<div role="cell" class="file-action justify-self-center">
							{#if !file.held && state !== 'same' && (writeEnabled || canFetch(file))}
								<Select class={['max-w-[11rem] sm:max-w-none [&_select]:h-9 [&_select]:text-xs [&_select]:font-semibold',
									choice === 'upload' ? '[&_select]:border-ui-accent/40 [&_select]:bg-ui-accent/10 [&_select]:text-ui-accent-ink'
									: choice === 'delete' || choice === 'overwrite' ? '[&_select]:border-destructive/40 [&_select]:text-destructive'
									: state === 'conflict' && choice === 'skip' && !prOf(file) ? '[&_select]:border-warning/40 [&_select]:text-warning' : '']}
									aria-label={t('deploy.variant.fileAction', { path: pathLabel(file) })}
									disabled={transferring} value={choice}
									onchange={(e: Event & { currentTarget: HTMLSelectElement }) => { delete sections[key(file)]; actions[key(file)] = e.currentTarget.value as Action; }}>
									<option value="skip">{t(state === 'conflict' && !prOf(file) ? 'deploy.variant.choose' : 'deploy.variant.skip')}</option>
									{#if writeEnabled && state === 'conflict'}<option value="overwrite">{t('deploy.variant.overwrite')}</option>{/if}
									{#if writeEnabled && ['new', 'changed', 'older'].includes(state)}<option value="upload">{t('deploy.variant.upload')}</option>{/if}
									{#if canFetch(file)}<option value="fetch">{t(prOf(file) ? 'deploy.variant.fetchAgain' : 'deploy.variant.fetch')}</option>{/if}
									{#if writeEnabled && file.status === 'serverOnly'}<option value="delete">{t('deploy.variant.delete')}</option>{/if}
								</Select>
							{:else}
								<span class="text-muted-foreground text-xs">{state === 'same' ? '—' : t('deploy.variant.skip')}</span>
							{/if}
						</div>
						<div role="cell" class="file-server min-w-0 sm:text-right">
							{#if file.serverSize != null}
								{#if file.status === 'serverOnly' && !file.held}
									<Button variant="link" class="hidden text-right sm:inline-flex h-auto max-w-full shrink whitespace-normal p-0 text-sm font-medium text-foreground underline underline-offset-2 [overflow-wrap:anywhere]"
										aria-expanded={opened === key(file)} onclick={() => (opened = opened === key(file) ? '' : key(file))}>{file.serverPath}</Button>
								{:else if !file.held}
									<p class="hidden text-sm font-medium [overflow-wrap:anywhere] sm:block">{file.serverPath}</p>
								{/if}
								<p class="text-muted-foreground text-xs tabular-nums">
									<span class="block sm:hidden">{t('deploy.variant.server', { target: target.name })}</span>{fmtSize(file.serverSize)}
									{#if file.serverModified}{' · '}{fmtDate(file.serverModified)}{/if}
								</p>
							{:else}
								<p class="text-muted-foreground text-xs"><span class="block sm:hidden">{t('deploy.variant.server', { target: target.name })}</span>{t('deploy.variant.absent')}</p>
							{/if}
						</div>
					</div>
				{:else}
					<div role="row"><div role="cell" class="text-muted-foreground p-4 text-sm">
						{t(filter === 'different' && !query ? 'deploy.variant.none' : 'deploy.variant.noMatch')}
					</div></div>
				{/each}
			</Card>
			{#if visible.length > limit}
				<Button size="sm" variant="outline" class="self-start" onclick={() => (limit += 60)}>{t('deploy.variant.nextFiles', { n: visible.length - limit })}</Button>
			{/if}

			{#if opened && source}
				<DeployDiffPanel targetID={target.id} serverPath={opened} repository={source.repository} commit={source.commit}
					serverLabel={target.name} onsection={writeEnabled && !verificationStale && !transferring && !compareError
						&& files.some((file) => key(file) === opened && ['changed', 'older', 'conflict'].includes(stateOf(file))) ? chooseSection : undefined}
					fetchBlocks={sections[opened] && actions[opened] === 'fetch' ? sections[opened] : []}
					onfetchblock={!verificationStale && !transferring && !compareError
						&& files.some((file) => key(file) === opened && !file.held && ['changed', 'older', 'conflict'].includes(stateOf(file)) && canFetch(file)) ? toggleFetchSection : undefined}
					selection={partial[opened]} onclose={() => (opened = '')} />
			{/if}

			{#if comparison.excludedCount}
				<details class="surface-well text-muted-foreground rounded-2xl px-4 py-2.5 text-sm">
					<summary class="cursor-pointer">{t(comparison.excludedCount === 1 ? 'deploy.variant.exclusionOne' : 'deploy.variant.exclusionCount', { n: comparison.excludedCount })}</summary>
					<ul class="mt-1 list-disc pl-5 text-xs [overflow-wrap:anywhere]">{#each comparison.excludedPaths ?? [] as path (path)}<li>{path}</li>{/each}</ul>
				</details>
			{/if}
			{#if comparison.dependencyInspectionIncomplete}<p class="text-muted-foreground text-sm">{t('deploy.variant.dependenciesIncomplete')}</p>{/if}

		{/if}

		{#if info?.repositories?.length}
			<details bind:this={sourceSettings} class="min-w-0">
				<summary class="text-muted-foreground hover:text-foreground w-fit cursor-pointer px-1 py-1 text-sm">{t('deploy.variant.sourceSettings')}</summary>
				<div class="surface-module mt-2 grid gap-3 rounded-2xl p-4 sm:grid-cols-3">
					<label class="text-sm font-medium">{t('deploy.sync.repository')}
						<Select value={repository} disabled={loading || transferring}
							onchange={(e: Event & { currentTarget: HTMLSelectElement }) => { repository = e.currentTarget.value; void readComparison(true); }}>
							{#each info.repositories as option (option)}<option value={option}>{option}</option>{/each}
						</Select>
					</label>
					<label class="text-sm font-medium">{t('deploy.sync.branch')}
						<Select value={branch} disabled={loading || transferring} data-testid="deploy-source-branch"
							onchange={(e: Event & { currentTarget: HTMLSelectElement }) => (branch = e.currentTarget.value)}>
							{#each info.branches ?? [] as option (option)}<option value={option}>{option}</option>{/each}
						</Select>
					</label>
					<label class="text-sm font-medium">{t('deploy.sync.ref')}
						<Input bind:value={ref} disabled={loading || transferring} />
					</label>
				</div>
			</details>
		{/if}
	</div>
{/if}

<style>
	.comparison-progress { appearance: none; background: var(--muted); height: 0.5rem; overflow: hidden; }
	.comparison-progress::-webkit-progress-bar { background: var(--muted); }
	.comparison-progress::-webkit-progress-value { background: var(--ui-accent); }
	.comparison-progress::-moz-progress-bar { background: var(--ui-accent); }
	.files-grid {
		grid-template-columns: minmax(0, 1fr) auto;
		grid-template-areas: 'local action' 'server action';
	}
	.file-local { grid-area: local; }
	.file-action { grid-area: action; }
	.file-server { grid-area: server; }
	@media (min-width: 640px) {
		.files-grid {
			grid-template-columns: minmax(0, 1fr) minmax(8.5rem, auto) minmax(0, 1fr);
			grid-template-areas: 'local action server';
		}
	}
</style>

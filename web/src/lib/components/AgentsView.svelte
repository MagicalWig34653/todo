<script lang="ts">
	import { onMount } from 'svelte';
	import { api, type JobListItem, type JobState, type Pairing, type RunnerBinding, type RunnerDevice, type Task } from '#lib/api.js';
	import { bindableDevices, bindingsForProject, canStopJob, JOB_STATUS, validateBinding, validateRelease, SCOPE_MAX } from '#lib/agentsLogic.js';
	import { isOwner } from '#lib/access.js';
	import { auth } from '#lib/auth.svelte.js';
	import { t, type MessageKey } from '#lib/i18n/index.js';
	import { agentStartSentence, mayStartAgents } from '#lib/agentStart.js';
	import { attempt } from '#lib/notice.svelte.js';
	import { formatWhen } from '#lib/planning.js';
	import { sameList, startLiveRefresh } from '#lib/liveRefresh.js';
	import { workspace } from '#lib/workspace.svelte.js';
	import { cardDetail } from '#lib/cardDetail.svelte.js';
	import { buildPath } from '#lib/routing.js';
	import { Status, type StatusState } from '#lib/components/ui/status/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Textarea } from '#lib/components/ui/textarea/index.js';
	import { Select } from '#lib/components/ui/select/index.js';
	import Panel from './app/Panel.svelte';
	import LoadingPlaceholder from './LoadingPlaceholder.svelte';
	import AutoStartAccount from './AutoStartAccount.svelte';
	import JobOriginNote from './JobOriginNote.svelte';

	const STATES: JobState[] = ['queued', 'claimed', 'running', 'waiting_for_answer', 'awaiting_review', 'succeeded', 'failed', 'cancelled'];

	let label = $state('');
	let pairing = $state<Pairing | null>(null);
	let devices = $state<RunnerDevice[]>([]);
	let devicesLoaded = $state(false);
	let devicesFailed = $state(false);
	let jobsFailed = $state(false);
	let jobs = $state<JobListItem[]>([]);
	let jobsNext = $state<string | null>(null);
	let jobsLoaded = $state(false);
	let stateFilter = $state<JobState | ''>('');
	let generation = 0;
	// Two-step confirmation instead of a blocking browser dialog.
	let confirmRevoke = $state<string | null>(null);
	let confirmStop = $state<string | null>(null);
	let confirmBinding = $state<string | null>(null);
	// Binding form.
	let bindDevice = $state('');
	let bindProject = $state('');
	let bindKey = $state('');
	let bindLabel = $state('');
	let bindError = $state<'incomplete' | 'key' | null>(null);
	// Release form. The id is the idempotency key; it stays the same until a release succeeded.
	let relProject = $state('');
	let relTasks = $state<Task[]>([]);
	let relTask = $state('');
	let relBinding = $state('');
	let relMode = $state<'clarify' | 'implement'>('clarify');
	let relScope = $state('');
	let relID = crypto.randomUUID();
	let done = $state<string | null>(null);

	const bindable = $derived(bindableDevices(devices));
	const relBindings = $derived(relProject ? bindingsForProject(devices, relProject) : []);
	const relValid = $derived(validateRelease({ taskID: relTask, bindingID: relBinding, scope: relScope }));
	const projectsWithBinding = $derived(workspace.projects.filter((p) => bindingsForProject(devices, p.id).length > 0));

	/** Runs are visible from the read role on; whoever started one and the owner of the project stop it. */
	const mayStop = (job: JobListItem['job']) => {
		const p = workspace.projects.find((x) => x.id === job.projectID);
		return !!p && mayStartAgents(p) && (isOwner(p) || job.requestedBy === auth.user?.id);
	};
	/** Why the chosen project offers no start, or null. */
	const lockedReason = (id: string) => {
		const p = workspace.projects.find((x) => x.id === id);
		return p && !mayStartAgents(p) ? agentStartSentence(p) : null;
	};
	const bindLocked = $derived(lockedReason(bindProject));
	const relLocked = $derived(lockedReason(relProject));

	const projectName = (id: string) => workspace.projects.find((p) => p.id === id)?.name ?? t('agents.unknownProject');

	async function loadDevices() {
		devicesFailed = false;
		try {
			devices = await api.listDevices();
		} catch (e) {
			devicesFailed = true;
			throw e;
		}
		devicesLoaded = true;
	}
	async function loadJobs(more = false) {
		const my = more ? generation : ++generation;
		jobsFailed = false;
		let page;
		try {
			page = await api.listJobs({ state: stateFilter, before: more ? jobsNext : null, limit: 20 });
		} catch (e) {
			jobsFailed = true;
			throw e;
		}
		if (my !== generation) return;
		jobs = more ? [...jobs, ...page.items] : page.items;
		jobsNext = page.nextCursor ?? null;
		jobsLoaded = true;
	}
	const reload = () => Promise.all([loadDevices(), loadJobs()]);

	onMount(() => {
		attempt(loadDevices);
		// Live refresh: devices and the first job page, replaced only when changed (loaded "more" pages stay untouched).
		return startLiveRefresh(async () => {
			const my = generation;
			const devicesBefore = devices;
			const [d, page] = await Promise.all([api.listDevices(), api.listJobs({ state: stateFilter, before: null, limit: 20 })]);
			if (my !== generation || devices !== devicesBefore) return;
			if (!sameList(devices, d)) devices = d;
			if (jobsNext === null || jobs.length <= page.items.length) {
				if (!sameList(jobs, page.items)) jobs = page.items;
				jobsNext = page.nextCursor ?? null;
			}
			devicesLoaded = jobsLoaded = true;
		});
	});
	$effect(() => {
		void stateFilter;
		attempt(() => loadJobs());
	});

	async function pair(e: Event) {
		e.preventDefault();
		const l = label.trim();
		if (!l) return;
		if (await attempt(async () => (pairing = await api.pairDevice(l)))) {
			label = '';
			await attempt(loadDevices);
		}
	}

	async function revoke(d: RunnerDevice) {
		if (await attempt(() => api.revokeDevice(d.id), loadDevices)) {
			confirmRevoke = null;
			done = t('agents.revokeDone');
			await attempt(loadDevices);
		}
	}
	async function revokeBinding(b: RunnerBinding) {
		if (await attempt(() => api.revokeBinding(b.id), loadDevices)) {
			confirmBinding = null;
			done = t('agents.bindingRevokeDone');
			await attempt(reload);
		}
	}
	/** Card 54374037: the job's card opens in the card window; a new tab keeps the deep link. */
	function openCard(e: MouseEvent, j: JobListItem) {
		if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
		e.preventDefault();
		cardDetail.open({ type: 'task', id: j.job.taskID });
	}
	async function bind(e: Event) {
		e.preventDefault();
		done = null;
		bindError = validateBinding({ projectID: bindProject, deviceID: bindDevice, repositoryKey: bindKey, label: bindLabel });
		if (bindError) return;
		if (await attempt(() => api.createBinding({ projectID: bindProject, deviceID: bindDevice, repositoryKey: bindKey.trim(), label: bindLabel.trim() }))) {
			bindKey = '';
			bindLabel = '';
			done = t('agents.bindDone');
			await attempt(loadDevices);
		}
	}
	async function pickReleaseProject() {
		relTask = '';
		relBinding = '';
		relTasks = [];
		if (!relProject) return;
		const my = relProject;
		const list = await api.listTasks(my, false, { compact: true });
		if (my === relProject) relTasks = list.filter((x) => x.status !== 'done');
	}
	async function release(e: Event) {
		e.preventDefault();
		done = null;
		const task = relTasks.find((x) => x.id === relTask);
		if (!task || !relValid) return;
		const ok = await attempt(() =>
			api.releaseJob({ id: relID, taskID: task.id, bindingID: relBinding, taskRevision: task.version, mode: relMode, scope: relScope.trim() })
		);
		if (ok) {
			relID = crypto.randomUUID();
			relScope = '';
			relTask = '';
			done = t('agents.releaseDone');
			await attempt(() => loadJobs());
		}
	}
	async function stop(j: JobListItem) {
		if (await attempt(() => api.stopJob(j.job.id), () => loadJobs())) {
			confirmStop = null;
			done = t('agents.stopDone');
			await attempt(() => loadJobs());
		}
	}

	function status(d: RunnerDevice): 'revoked' | 'paired' | 'pending' {
		return d.revokedAt ? 'revoked' : d.paired ? 'paired' : 'pending';
	}
	/* Traffic light of the catalog, like JOB_STATUS. */
	const DEVICE_STATE: Record<ReturnType<typeof status>, StatusState> = { paired: 'done', pending: 'waiting', revoked: 'open' };
</script>

<section class="flex flex-col gap-4" data-testid="agents-view">
	<!-- Settings › Agenten (UX step 3): the settings bring the heading and description. -->
	<div><Button variant="outline" size="sm" onclick={() => attempt(reload)}>{t('agents.reload')}</Button></div>
	<AutoStartAccount />
	<Panel title={t('agents.pairTitle')} description={t('agents.pairHint')}>
		<form class="flex gap-2" onsubmit={pair}>
			<Input bind:value={label} placeholder={t('agents.labelPlaceholder')} aria-label={t('agents.label')} maxlength={100} />
			<Button type="submit" disabled={!label.trim()}>{t('agents.pair')}</Button>
		</form>
		{#if pairing}
			<div class="surface-screen m-[5px] rounded-2xl p-4 text-sm" data-testid="pairing-code">
				<p class="text-screen-ink-2 mb-1">{t('agents.codeOnce', { until: formatWhen(pairing.expiresAt) })}</p>
				<code class="font-mono text-xl font-light tracking-wide break-all">{pairing.code}</code>
			</div>
		{/if}
	</Panel>

	<Panel title={t('agents.devicesTitle')}>
		{#if !devicesLoaded && devicesFailed}
			<div class="flex flex-wrap items-center gap-3 text-sm" role="alert" data-testid="devices-failed">
				<p class="text-destructive">{t('common.loadFailed')}</p>
				<Button variant="outline" size="sm" onclick={() => attempt(reload)}>{t('common.retry')}</Button>
			</div>
		{:else if !devicesLoaded}
			<LoadingPlaceholder label={t('common.loading')} testid="devices-loading" blocks={['col-span-2 h-14']} />
		{/if}
		{#if devicesLoaded && devices.length === 0}<p class="text-muted-foreground text-sm">{t('agents.devicesEmpty')}</p>{/if}
		<ul class="flex flex-col gap-2" data-testid="device-list">
			{#each devices as d (d.id)}
				{@const s = status(d)}
				<li class="surface-well flex flex-col gap-1.5 rounded-2xl px-4 py-3" data-testid="device" data-status={s}>
					<div class="flex flex-wrap items-center gap-2">
						<span class="font-medium" data-testid="device-label">{d.label}</span>
						<Status state={DEVICE_STATE[s]} data-testid="device-status">{t(`agents.deviceStatus.${s}` as MessageKey)}</Status>
						{#if d.revokedAt}<span class="text-muted-foreground text-xs">{t('agents.revokedAt', { when: formatWhen(d.revokedAt) })}</span>{/if}
						<span class="text-muted-foreground ml-auto text-xs" data-testid="device-active">{t('agents.activeRuns', { count: d.activeRunCount })}</span>
						{#if !d.revokedAt}
							{#if confirmRevoke === d.id}
								<span class="flex flex-wrap items-center gap-1 text-xs" role="alert">
									<span class="text-muted-foreground">{t('agents.revokeConfirm', { label: d.label })}</span>
									<Button size="xs" variant="destructive" data-testid="device-revoke-confirm" onclick={() => revoke(d)}>{t('agents.revoke')}</Button>
									<Button size="xs" variant="ghost" onclick={() => (confirmRevoke = null)}>{t('common.cancel')}</Button>
								</span>
							{:else}
								<Button size="xs" variant="outline" class="ml-auto" data-testid="device-revoke" onclick={() => (confirmRevoke = d.id)}>{t('agents.revoke')}</Button>
							{/if}
						{/if}
					</div>
					<div class="text-sm">
						<p class="label-mono mb-1">{t('agents.bindings')}</p>
						{#if d.bindings.length === 0}
							<p class="text-muted-foreground text-xs">{t('agents.noBindings')}</p>
						{:else}
							<ul class="flex flex-col gap-0.5">
								{#each d.bindings as b (b.id)}
									<li class="flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.8125rem]" data-testid="binding">
										<span class="font-medium">{projectName(b.projectID)}</span>
										<span class="text-muted-foreground">{b.label}</span>
										{#if !d.revokedAt}
											{#if confirmBinding === b.id}
												<span class="flex basis-full flex-wrap items-center gap-1 text-xs" role="alert">
													<span class="text-muted-foreground">{t('agents.bindingRevokeConfirm', { project: projectName(b.projectID), label: b.label })}</span>
													<Button size="xs" variant="destructive" data-testid="binding-revoke-confirm" onclick={() => revokeBinding(b)}>{t('agents.bindingRevoke')}</Button>
													<Button size="xs" variant="ghost" onclick={() => (confirmBinding = null)}>{t('common.cancel')}</Button>
												</span>
											{:else}
												<Button size="xs" variant="outline" class="ml-auto" data-testid="binding-revoke" onclick={() => (confirmBinding = b.id)}>{t('agents.bindingRevoke')}</Button>
											{/if}
										{/if}
									</li>
								{/each}
							</ul>
						{/if}
					</div>
				</li>
			{/each}
		</ul>
	</Panel>

	<Panel title={t('agents.bindTitle')} description={t('agents.bindHint')}>
		{#if bindable.length === 0}
			<p class="text-muted-foreground text-sm">{t('agents.bindNoDevice')}</p>
		{:else}
			<form class="grid gap-2 sm:grid-cols-2" onsubmit={bind} data-testid="bind-form">
				<label class="flex flex-col gap-1 text-xs font-medium">{t('agents.bindDevice')}
					<Select bind:value={bindDevice} data-testid="bind-device">
						<option value="">–</option>
						{#each bindable as d (d.id)}<option value={d.id}>{d.label}</option>{/each}
					</Select>
				</label>
				<label class="flex flex-col gap-1 text-xs font-medium">{t('agents.bindProject')}
					<Select bind:value={bindProject} data-testid="bind-project">
						<option value="">–</option>
						{#each workspace.projects as p (p.id)}<option value={p.id}>{p.name}</option>{/each}
					</Select>
				</label>
				<label class="flex flex-col gap-1 text-xs font-medium">{t('agents.bindKey')}
					<Input bind:value={bindKey} placeholder="123e4567-e89b-12d3-a456-426614174000" autocomplete="off" aria-invalid={bindError === 'key'} data-testid="bind-key" />
				</label>
				<label class="flex flex-col gap-1 text-xs font-medium">{t('agents.bindLabel')}
					<Input bind:value={bindLabel} maxlength={100} data-testid="bind-label" />
				</label>
				<div class="sm:col-span-2"><Button type="submit" disabled={!!bindLocked} aria-describedby={bindLocked ? 'bind-locked' : undefined} data-testid="bind-submit">{t('agents.bind')}</Button></div>
				{#if bindLocked}<p class="text-sm [overflow-wrap:anywhere] sm:col-span-2" id="bind-locked" data-testid="bind-locked">{bindLocked}</p>{/if}
				{#if bindError}<p class="text-destructive text-xs sm:col-span-2" role="alert">{bindError === 'key' ? t('agents.bindInvalidKey') : t('error.generic')}</p>{/if}
			</form>
		{/if}
	</Panel>

	<Panel title={t('agents.releaseTitle')} description={t('agents.releaseHint')}>
		{#if projectsWithBinding.length === 0}
			<p class="text-muted-foreground text-sm">{t('agents.releaseNoBinding')}</p>
		{:else}
			<form class="grid gap-2 sm:grid-cols-2" onsubmit={release} data-testid="release-form">
				<label class="flex flex-col gap-1 text-xs font-medium">{t('agents.releaseProject')}
					<Select bind:value={relProject} onchange={() => attempt(pickReleaseProject)} data-testid="release-project">
						<option value="">–</option>
						{#each projectsWithBinding as p (p.id)}<option value={p.id}>{p.name}</option>{/each}
					</Select>
				</label>
				<label class="flex flex-col gap-1 text-xs font-medium">{t('agents.releaseTask')}
					<Select bind:value={relTask} data-testid="release-task">
						<option value="">–</option>
						{#each relTasks as x (x.id)}<option value={x.id}>{x.title}</option>{/each}
					</Select>
				</label>
				<label class="flex flex-col gap-1 text-xs font-medium">{t('agents.releaseBinding')}
					<Select bind:value={relBinding} data-testid="release-binding">
						<option value="">–</option>
						{#each relBindings as b (b.id)}<option value={b.id}>{b.deviceLabel} · {b.label}</option>{/each}
					</Select>
				</label>
				<label class="flex flex-col gap-1 text-xs font-medium">{t('agents.releaseMode')}
					<Select bind:value={relMode} data-testid="release-mode">
						<option value="clarify">{t('agents.mode.clarify')}</option>
						<option value="implement">{t('agents.mode.implement')}</option>
					</Select>
				</label>
				<label class="flex flex-col gap-1 text-xs font-medium sm:col-span-2">{t('agents.releaseScope')}
					<Textarea bind:value={relScope} maxlength={SCOPE_MAX} placeholder={t('agents.releaseScopePlaceholder')} data-testid="release-scope" />
				</label>
				<div class="sm:col-span-2"><Button type="submit" disabled={!relValid || !!relLocked} aria-describedby={relLocked ? 'release-locked' : undefined} data-testid="release-submit">{t('agents.release')}</Button></div>
				{#if relLocked}<p class="text-sm [overflow-wrap:anywhere] sm:col-span-2" id="release-locked" data-testid="release-locked">{relLocked}</p>{/if}
			</form>
		{/if}
	</Panel>

	{#if done}<p class="text-success text-sm" role="status" data-testid="agents-done">{done}</p>{/if}

	<Panel title={t('agents.jobsTitle')} description={t('agents.jobsHint')}>
		{#snippet action()}
			<label class="flex items-center gap-2 text-sm">
				<span class="text-muted-foreground">{t('agents.jobsFilter')}</span>
				<Select bind:value={stateFilter} class="w-52 max-w-[50vw]" data-testid="job-filter">
					<option value="">{t('agents.jobsAll')}</option>
					{#each STATES as s (s)}<option value={s}>{t(`agents.job.${s}` as MessageKey)}</option>{/each}
				</Select>
			</label>
		{/snippet}
		{#if !jobsLoaded && jobsFailed}
			<div class="flex flex-wrap items-center gap-3 text-sm" role="alert" data-testid="jobs-failed">
				<p class="text-destructive">{t('common.loadFailed')}</p>
				<Button variant="outline" size="sm" onclick={() => attempt(reload)}>{t('common.retry')}</Button>
			</div>
		{:else if !jobsLoaded}
			<LoadingPlaceholder label={t('common.loading')} testid="jobs-loading" blocks={['col-span-2 h-14']} />
		{/if}
		{#if jobsLoaded && jobs.length === 0}<p class="text-muted-foreground text-sm">{t('agents.jobsEmpty')}</p>{/if}
		<ul class="flex flex-col gap-2" data-testid="job-list">
			{#each jobs as j (j.job.id)}
				<li class="surface-well flex flex-col gap-1 rounded-2xl px-4 py-3" data-testid="job" data-state={j.job.state}>
					<div class="flex flex-wrap items-center gap-2">
						{#if j.taskTitle}
							<a class="font-medium underline underline-offset-2 [overflow-wrap:anywhere]" data-testid="job-title" data-task-id={j.job.taskID}
								href={buildPath({ view: 'project', projectID: j.job.projectID, card: { type: 'task', id: j.job.taskID } })}
								aria-label={t('agents.jobOpenCard', { title: j.taskTitle })} onclick={(e) => openCard(e, j)}>{j.taskTitle}</a>
						{:else}
							<span class="font-medium" data-testid="job-title">{j.taskTitle}</span>
						{/if}
						<Status state={JOB_STATUS[j.job.state]} data-testid="job-state">{t(`agents.job.${j.job.state}` as MessageKey)}</Status>
						<span class="text-muted-foreground text-xs">{t(`agents.mode.${j.job.mode}` as MessageKey)}</span>
						{#if j.createdAt}<span class="text-muted-foreground ml-auto text-xs" data-tabular>{formatWhen(j.createdAt)}</span>{/if}
					</div>
					<p class="text-muted-foreground text-xs">{j.projectName}</p>
					<JobOriginNote jobID={j.job.id} />
					{#if j.job.progress}<p class="line-clamp-2 text-[0.8125rem]">{j.job.progress}</p>{/if}
					{#if canStopJob(j.job.state) && mayStop(j.job)}
						{#if confirmStop === j.job.id}
							<div class="flex flex-wrap items-center gap-1 text-xs" role="alert">
								<span class="text-muted-foreground">{t('agents.stopConfirm', { title: j.taskTitle })}</span>
								<Button size="xs" variant="destructive" data-testid="job-stop-confirm" onclick={() => stop(j)}>{t('agents.stop')}</Button>
								<Button size="xs" variant="ghost" onclick={() => (confirmStop = null)}>{t('common.cancel')}</Button>
							</div>
						{:else}
							<div><Button size="xs" variant="outline" data-testid="job-stop" onclick={() => (confirmStop = j.job.id)}>{t('agents.stop')}</Button></div>
						{/if}
					{/if}
				</li>
			{/each}
		</ul>
		{#if jobsNext}
			<div><Button size="sm" variant="ghost" data-testid="jobs-more" onclick={() => attempt(() => loadJobs(true))}>{t('agents.jobsMore')}</Button></div>
		{/if}
	</Panel>
</section>

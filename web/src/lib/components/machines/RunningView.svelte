<script lang="ts">
	import { onMount } from 'svelte';
	import { api, type RunningStep, type RunningWork } from '#lib/api.js';
	import { auth } from '#lib/auth.svelte.js';
	import { cardDetail } from '#lib/cardDetail.svelte.js';
	import { t, type MessageKey } from '#lib/i18n/index.js';
	import { liveRefresh, startLiveRefresh } from '#lib/liveRefresh.js';
	import { allowRefetch, durationText } from '#lib/now.js';
	import { settingsPath } from '#lib/settingsNav.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { DotText } from '#lib/components/ui/dot-text/index.js';
	import { FlowMap, type FlowSide } from '#lib/components/ui/flow-map/index.js';
	import LoadFailed from '../app/LoadFailed.svelte';

	// What runs in the projects this person may read (card 9584F344). The server sends no machine or account names.
	const steps: RunningStep[] = ['building', 'checking', 'needs_you'];
	let work = $state<RunningWork | null>(null);
	let failed = $state(false);
	let loadedAt: number | null = null;
	async function load() {
		const account = auth.user?.id;
		const day = new Date();
		day.setHours(0, 0, 0, 0);
		try {
			const answer = await api.runningWork(day.toISOString());
			if (account !== auth.user?.id) return;
			work = answer;
			failed = false;
			loadedAt = Date.now();
		} catch {
			failed = true;
		}
	}
	onMount(() => {
		void load();
		const unsubscribe = startLiveRefresh(() => {
			if (allowRefetch(loadedAt, Date.now(), liveRefresh.mode === 'poll' ? 'poll' : 'live')) return load();
		});
		// A card falls out of "Wird gebaut" without any change on the board, so ask once a minute as well.
		const timer = setInterval(() => void load(), 60_000);
		return () => {
			unsubscribe();
			clearInterval(timer);
		};
	});

	type Task = RunningWork['tasks'][number];
	const tasks = $derived(work?.tasks ?? []);
	const projectName = (id: string) => work?.projects.find((project) => project.id === id)?.name ?? '';
	const stepName = (step: string) => t(`running.step.${step}` as MessageKey);
	const count = (value: number, one: MessageKey, many: MessageKey) => (value === 1 ? t(one) : t(many, { count: value }));
	const waiting = $derived(tasks.filter((task) => task.step === 'needs_you').length);
	const active = $derived(tasks.length - waiting);
	const figures = $derived([
		{ key: 'working', value: active, label: t(active === 1 ? 'running.runningOne' : 'running.runningMany') },
		{ key: 'waiting', value: waiting, label: t(waiting === 1 ? 'running.waitingOne' : 'running.waitingMany'), warn: waiting > 0 },
		{ key: 'done', value: work?.doneToday ?? 0, label: t('running.doneToday') }
	]);
	const sources = $derived((work?.projects ?? []).map((project) => {
		const own = tasks.filter((task) => task.projectID === project.id);
		const asks = own.filter((task) => task.step === 'needs_you').length;
		return {
			key: project.id,
			label: project.name,
			sub: own.length > asks ? count(own.length - asks, 'running.countRunningOne', 'running.countRunningMany') : '',
			subWarn: asks ? count(asks, 'running.countWaitingOne', 'running.countWaitingMany') : ''
		};
	}));
	const targets = $derived(steps.map((step) => ({
		key: step,
		label: stepName(step),
		sub: count(tasks.filter((task) => task.step === step).length, 'running.tasksOne', 'running.tasksMany'),
		icon: step
	})));
	const links = $derived(tasks.map((task) => ({ from: task.projectID, to: task.step, waiting: task.step === 'needs_you' })));

	let selected = $state<{ side: FlowSide; key: string } | null>(null);
	const matches = (task: Task, choice: { side: FlowSide; key: string }) => (choice.side === 'left' ? task.projectID : task.step) === choice.key;
	// A choice that is gone after a refresh would dim the whole picture.
	const choice = $derived(selected && (selected.side === 'right' || tasks.some((task) => matches(task, selected!))) ? selected : null);
	const shown = $derived(choice ? tasks.filter((task) => matches(task, choice)) : tasks);
	const listTitle = $derived(!choice ? t('running.all') : choice.side === 'right' ? stepName(choice.key) : projectName(choice.key));
	const select = (side: FlowSide, key: string) => (selected = choice?.side === side && choice.key === key ? null : { side, key });
	// Measured against the server's clock at the time of the answer.
	const age = (since: string) => durationText((Date.parse(work!.serverTime) - Date.parse(since)) / 1000);
</script>

<div data-testid="running-view">
	<header class="mb-4">
		<h2 class="type-dot text-[2rem] leading-[1.1] sm:text-[2.625rem]" data-testid="view-heading"><DotText text={t('running.title')} /></h2>
	</header>

	{#if failed}
		<LoadFailed text={t(work ? 'running.refreshError' : 'running.error')} onretry={load} class="mb-4" />
	{/if}

	{#if !work}
		{#if !failed}
			<div role="status">
				<p class="sr-only">{t('running.loading')}</p>
				<div class="surface-well h-72 rounded-[26px]" aria-hidden="true"></div>
			</div>
		{/if}
	{:else if tasks.length === 0}
		<div class="surface-module rounded-2xl p-4" data-testid="running-empty">
			<p class="font-semibold">{t('running.empty')}</p>
			<p class="text-muted-foreground text-sm">{t('running.emptyHint')}</p>
			<Button href={settingsPath('mcp')} variant="link" class="mt-2 h-auto min-h-11 justify-start px-0 text-left whitespace-normal">{t('running.connect')}</Button>
		</div>
	{:else}
		<FlowMap {figures} {sources} {targets} {links} selected={choice} onselect={select} sourceLabel={t('running.projects')} targetLabel={t('running.steps')}
			legend={{ running: t('running.legendRunning'), waiting: t('running.legendWaiting') }} />
		<section class="mt-5" aria-labelledby="running-list-title">
			<div class="mb-2 flex min-h-11 items-center justify-between gap-2 px-1">
				<h3 id="running-list-title" class="text-[1.0625rem] font-semibold [overflow-wrap:anywhere]">{listTitle}</h3>
				{#if choice}<Button variant="outline" class="min-h-11" onclick={() => (selected = null)}>{t('running.showAll')}</Button>{/if}
			</div>
			{#if shown.length}
				<ul class="surface-module divide-y rounded-[18px] px-1.5 py-1">
					{#each shown as task (task.taskID)}
						<li>
							<Button variant="ghost" class="h-auto min-h-11 w-full flex-wrap items-start justify-start gap-x-3 gap-y-0 py-2 text-left font-normal whitespace-normal [overflow-wrap:anywhere]"
								data-testid="running-task" onclick={() => cardDetail.open({ type: 'task', id: task.taskID })}>
								<span class="min-w-[min(11rem,100%)] flex-1">
									<span class="block">{task.title}</span>
									<span class="text-muted-foreground block text-[0.8125rem]">{projectName(task.projectID)} · {stepName(task.step)}</span>
								</span>
								<span class="text-muted-foreground font-mono text-[0.8125rem] whitespace-nowrap">{age(task.since)}</span>
							</Button>
						</li>
					{/each}
				</ul>
			{:else}
				<p class="text-muted-foreground px-1 text-sm">{t('running.stepEmpty')}</p>
			{/if}
		</section>
	{/if}
</div>

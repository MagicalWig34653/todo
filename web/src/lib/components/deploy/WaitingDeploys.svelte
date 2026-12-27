<script lang="ts">
	import { onDestroy, tick } from 'svelte';
	import { api } from '#lib/api.js';
	import { deployErrorText, stageLabel, type DeployPlan } from '#lib/deploy.js';
	import { t } from '#lib/i18n/index.js';
	import { navigate } from '#lib/navigate.js';
	import { cardDetail } from '#lib/cardDetail.svelte.js';
	import { approvalResult, approvalState, countsOf, fromDeployTab, planHref, shownDeploys, standOf, targetHref, waitingOf, type WaitingDeploy } from '#lib/waitingDeploys.js';
	import { workspace } from '#lib/workspace.svelte.js';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import Timestamp from '../Timestamp.svelte';
	import Rocket from '@lucide/svelte/icons/rocket';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';

	/** Card 6F74579B: the one list of waiting deploys for "Für dich", "Überblick" and "Jetzt". Nothing waits = nothing is drawn. */
	let { projects }: { projects?: ReadonlySet<string> } = $props();

	type Step = { name: 'summary' | 'prod' | 'reject' | 'running' | 'done' | 'failed'; text?: string; replan?: true };
	let now = $state(Date.now());
	const clock = setInterval(() => (now = Date.now()), 30_000);
	let gone = false;
	/** "Ja, auf Prod deployen" may sit where "Jetzt deployen" was: it takes no click until the question could be read. */
	let armed = $state(false);
	let arming: ReturnType<typeof setTimeout> | undefined;
	onDestroy(() => {
		gone = true;
		clearInterval(clock);
		clearTimeout(arming);
	});
	/** Entries somebody touched stay, also once their plan left the list, so the outcome can be read. */
	let held = $state<Record<string, WaitingDeploy>>({});
	let steps = $state<Record<string, Step>>({});
	let reasons = $state<Record<string, string>>({});
	const items = $derived(shownDeploys(waitingOf(workspace.attention, now, projects), held));
	const open = $derived(items.filter((d) => steps[d.planID]?.name !== 'done').length);

	function show(d: WaitingDeploy, step: Step) {
		held[d.planID] = d;
		steps[d.planID] = step;
	}
	let section = $state<HTMLElement>();
	/** The clicked button is gone after a step change: move the focus on inside the card (only ever after a click). */
	async function focusIn(id: string, selector?: string) {
		await tick();
		const card = section?.querySelector<HTMLElement>(`[data-plan-id="${id}"]`);
		(selector ? card?.querySelector<HTMLElement>(selector) : card)?.focus();
	}
	function openStep(d: WaitingDeploy, name: 'summary' | 'reject') {
		show(d, { name });
		void focusIn(d.planID, name === 'summary' ? '[data-testid="waiting-summary"]' : '[data-testid="waiting-reason"], [data-testid="waiting-cancel"]');
	}
	function close(id: string) {
		const opener = steps[id]?.name === 'reject' ? 'waiting-reject' : 'waiting-approve';
		delete held[id];
		delete steps[id];
		void focusIn(id, `[data-testid="${opener}"]`);
	}
	function askProd(d: WaitingDeploy) {
		armed = false;
		clearTimeout(arming);
		arming = setTimeout(() => (armed = true), 800);
		show(d, { name: 'prod' });
		void focusIn(d.planID, '[data-testid="waiting-cancel"]');
	}
	/** One request at a time per plan; the server runs an approval while the request is open. */
	async function deploy(d: WaitingDeploy) {
		if (steps[d.planID]?.name === 'running') return;
		show(d, { name: 'running', text: t('deploy.waiting.running') });
		void focusIn(d.planID);
		let plan: DeployPlan | null = null;
		let error: unknown;
		try {
			plan = await api.approveDeployPlan(d.planID, false, d.stage === 'prod');
		} catch (e) {
			error = e;
			plan = await api.deployPlan(d.planID).catch(() => null);
		}
		let result = approvalResult(plan, error);
		show(d, result);
		void workspace.reloadAttention();
		// The answer was lost while the server still runs: read the plan until it is over.
		while (result.name === 'running' && !gone) {
			await new Promise((resolve) => setTimeout(resolve, 3000));
			const next = await api.deployPlan(d.planID).catch(() => null);
			if (!next || next.state === 'running') continue;
			result = approvalResult(next, error);
			show(d, result);
			void workspace.reloadAttention();
		}
	}
	async function reject(d: WaitingDeploy) {
		if (steps[d.planID]?.name === 'running') return;
		const reason = d.cards.length > 0 ? (reasons[d.planID] ?? '').trim() : '';
		show(d, { name: 'running', text: t('deploy.waiting.rejecting') });
		void focusIn(d.planID);
		try {
			await api.rejectDeployPlan(d.planID, reason);
			show(d, { name: 'done', text: t(reason ? 'deploy.waiting.rejectedWithReason' : 'deploy.waiting.rejected') });
		} catch (e) {
			show(d, { name: 'failed', text: deployErrorText(e) });
		}
		void workspace.reloadAttention();
	}
	/** The deploy tab of the entry's project, at its plan or (without `plan`) at its target. */
	function openDeploy(event: MouseEvent, d: WaitingDeploy, plan?: string) {
		if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
		event.preventDefault();
		navigate({ view: 'project', projectID: d.projectID, sub: 'deploy', deployPlan: { target: d.targetID, plan } });
	}
	const openCard = (id: string) => cardDetail.open({ type: 'task', id });
	const touch = 'h-auto min-h-11 whitespace-normal sm:min-h-9';
</script>

{#snippet link(d: WaitingDeploy, label = t('deploy.waiting.plan'))}
	<a class="text-ui-accent-ink inline-flex min-h-11 items-center font-medium underline sm:min-h-9" href={planHref(d)} data-testid="waiting-plan-link" onclick={(e) => openDeploy(e, d, d.planID)}>{label}</a>
{/snippet}

{#if items.length > 0}
	<section bind:this={section} class="flex min-w-0 flex-col gap-2" data-testid="waiting-deploys" aria-labelledby="waiting-deploys-title">
		<h3 id="waiting-deploys-title" class="text-foreground flex items-center gap-2 text-sm font-semibold">
			<Rocket class="text-warning size-4 shrink-0" aria-hidden="true" />
			{open === 0 ? t('deploy.waiting.titleDone') : open === 1 ? t('deploy.waiting.titleOne') : t('deploy.waiting.title', { n: open })}
		</h3>
		<ul class="flex flex-col gap-2">
			{#each items as d (d.planID)}
				{@const step = steps[d.planID]}
				{@const stand = standOf(d)}
				{@const prod = d.stage === 'prod'}
				<li class={['surface-module flex min-w-0 flex-col gap-1 rounded-2xl border-2 px-2.5 py-2 text-sm [overflow-wrap:anywhere]', prod ? 'border-destructive' : approvalState(d) === 'locked' ? 'border-warning/60' : 'border-border']}
					tabindex="-1" data-testid="waiting-deploy" data-plan-id={d.planID} data-stage={d.stage} data-step={step?.name ?? 'idle'}>
					<div class="flex min-w-0 flex-wrap items-center gap-x-2">
						{#if prod}
							<span class="bg-destructive text-background inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-bold uppercase" data-testid="waiting-stage"><TriangleAlert class="size-3.5" aria-hidden="true" />{stageLabel(d.stage)}</span>
						{:else}
							<Badge variant="accent" data-testid="waiting-stage">{stageLabel(d.stage)}</Badge>
						{/if}
						<span class="min-w-0 font-semibold">{d.targetName}</span>
						{#if d.kind === 'rollback'}<Badge variant="warning">{t('deploy.plans.kind.rollback')}</Badge>{/if}
						<span class="text-muted-foreground min-w-0 text-xs">{d.projectName}{#if d.requestedAt}<span class="mx-1" aria-hidden="true">·</span><Timestamp value={d.requestedAt} />{/if}</span>
					</div>
					<!-- What this deploy belongs to, before anything is decided: its cards, else the plan's note. -->
					{#if d.cards.length > 0}
						<p class="min-w-0" data-testid="waiting-card">{t('deploy.waiting.card')}
							{#each d.cards as c, i (c.taskID)}{i ? ', ' : ''}<button type="button" class="text-ui-accent-ink -my-3 py-3 text-left underline [overflow-wrap:anywhere]" onclick={() => openCard(c.taskID)}>„{c.title}“</button>{/each}
						</p>
					{:else if d.note}
						<p class="min-w-0">{d.note}</p>
					{/if}
					<p class="min-w-0">
						{#if stand}<span data-testid="waiting-stand">{standOf(d, true)}</span><span class="mx-1" aria-hidden="true">·</span>{/if}<span class="font-medium" data-testid="waiting-counts">{countsOf(d)}</span>
					</p>

					{#if !step}
						{#if approvalState(d) === 'locked'}
							<p class="text-warning flex items-start gap-2 font-medium" data-testid="waiting-locked"><TriangleAlert class="mt-0.5 size-4 shrink-0" aria-hidden="true" />{t('deploy.waiting.locked')}</p>
						{/if}
						<div class="flex min-w-0 flex-wrap items-center gap-2">
							{#if approvalState(d) !== 'locked'}
								<Button class={touch} data-testid="waiting-approve" onclick={() => openStep(d, 'summary')}>{t('deploy.waiting.approve')}</Button>
							{/if}
							<Button variant="outline" class={touch} data-testid="waiting-reject" onclick={() => openStep(d, 'reject')}>{t('deploy.waiting.reject')}</Button>
							{@render link(d, approvalState(d) === 'locked' ? t('deploy.waiting.checkPlan') : undefined)}
						</div>
					{:else if step.name === 'summary'}
						<div class="bg-muted/60 flex flex-col gap-2 rounded-lg border p-3" tabindex="-1" data-testid="waiting-summary" role="group" aria-label={t('deploy.waiting.summaryTitle')}>
							<div class="flex items-center justify-between gap-2"><p class="font-semibold">{t('deploy.waiting.summaryTitle')}</p>{@render link(d)}</div>
							<dl class="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1">
								<dt class="text-muted-foreground">{t('deploy.waiting.target')}</dt><dd>{d.targetName} ({stageLabel(d.stage)})</dd>
								<dt class="text-muted-foreground">{t('deploy.waiting.standLabel')}</dt><dd>{stand ?? t('deploy.waiting.noStand')}</dd>
								<dt class="text-muted-foreground">{t('deploy.waiting.files')}</dt><dd>{countsOf(d)}</dd>
								{#if d.requestedBy}<dt class="text-muted-foreground">{t('deploy.waiting.from')}</dt><dd>{d.requestedBy}</dd>{/if}
							</dl>
							<div class="flex min-w-0 flex-wrap items-center gap-2">
								<Button class={touch} data-testid="waiting-go" onclick={() => (approvalState(d) === 'twice' ? askProd(d) : void deploy(d))}>{t('deploy.waiting.go')}</Button>
								<Button variant="ghost" class={touch} data-testid="waiting-cancel" onclick={() => close(d.planID)}>{t('deploy.waiting.cancel')}</Button>
							</div>
						</div>
					{:else if step.name === 'prod'}
						<div class="border-destructive flex flex-col gap-2 rounded-lg border-2 p-3" data-testid="waiting-prod" role="alert">
							<p class="text-destructive flex items-start gap-2 font-semibold"><TriangleAlert class="mt-0.5 size-4 shrink-0" aria-hidden="true" />{t('deploy.waiting.prodTitle', { target: d.targetName })}</p>
							<p>{t('deploy.waiting.prodText')}</p>
							<!-- A double click on "Jetzt deployen" must not reach production: locked for a moment, second clicks ignored. -->
							<div class="flex min-w-0 flex-wrap gap-2">
								<Button variant="outline" class={touch} data-testid="waiting-cancel" onclick={() => close(d.planID)}>{t('deploy.waiting.cancel')}</Button>
								<Button variant="destructive" class={touch} data-testid="waiting-prod-go" disabled={!armed} onclick={(e: MouseEvent) => e.detail < 2 && void deploy(d)}>{t('deploy.waiting.prodGo')}</Button>
							</div>
						</div>
					{:else if step.name === 'reject'}
						<div class="bg-muted/60 flex flex-col gap-2 rounded-lg border p-3" data-testid="waiting-reject-form">
							{#if d.cards.length > 0}
								<label class="flex flex-col gap-1">
									<span class="font-medium">{t('deploy.waiting.reason')}</span>
									<textarea class="border-input bg-background min-h-20 w-full min-w-0 rounded-md border px-3 py-2 text-base sm:text-sm" maxlength="2000" bind:value={reasons[d.planID]} data-testid="waiting-reason"></textarea>
								</label>
								<p class="text-muted-foreground text-xs">{t('deploy.waiting.reasonGoes', { cards: d.cards.map((c) => `„${c.title}“`).join(', ') })}</p>
							{:else}
								<p class="text-muted-foreground" data-testid="waiting-no-card">{t('deploy.waiting.noCard')}</p>
							{/if}
							<div class="flex min-w-0 flex-wrap gap-2">
								<Button variant="destructive" class={touch} data-testid="waiting-reject-go" onclick={() => void reject(d)}>{t('deploy.waiting.rejectGo')}</Button>
								<Button variant="ghost" class={touch} data-testid="waiting-cancel" onclick={() => close(d.planID)}>{t('deploy.waiting.cancel')}</Button>
							</div>
						</div>
					{:else if step.name === 'running'}
						<div class="flex flex-wrap items-center gap-2">
							<Button class={touch} disabled data-testid="waiting-running">{step.text}</Button>
							{@render link(d)}
						</div>
					{:else}
						<p class={['font-medium', step.name === 'done' ? 'text-success' : 'text-destructive']} role={step.name === 'done' ? 'status' : 'alert'} data-testid="waiting-result" data-result={step.name}>{step.text}</p>
						{#if step.replan}
							<p data-testid="waiting-replan">{fromDeployTab(d) ? t('deploy.waiting.replanTab')
								: t(d.cards.length > 0 ? 'deploy.waiting.replanAsk' : 'deploy.waiting.replanAskNoCard', { name: d.requestedBy ?? t('deploy.waiting.requester') })}</p>
						{/if}
						<div class="flex flex-wrap items-center gap-2">
							{#if step.replan && fromDeployTab(d)}
								<Button class={touch} href={targetHref(d)} data-testid="waiting-replan-tab" onclick={(e: MouseEvent) => openDeploy(e, d)}>{t('deploy.waiting.openTab')}</Button>
							{:else if step.replan && d.cards.length > 0}
								<Button class={touch} data-testid="waiting-replan-card" onclick={() => openCard(d.cards[0].taskID)}>{t('deploy.waiting.openCard')}</Button>
							{/if}
							<Button variant="outline" class={touch} data-testid="waiting-close" onclick={() => close(d.planID)}>{t('deploy.waiting.close')}</Button>
							{@render link(d)}
						</div>
					{/if}
				</li>
			{/each}
		</ul>
	</section>
{/if}

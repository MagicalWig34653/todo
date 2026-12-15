<script lang="ts">
	import { onMount, tick, untrack } from 'svelte';
	import { forgetView, rememberView, seenView, viewStamp } from '#lib/viewCache.js';
	import { can, isOwner, roleOf } from '#lib/access.js';
	import { api, ApiError, type Attachment, type Question, type TaskContext, type TaskStatus } from '#lib/api.js';
	import { updateStatusUndoable } from '#lib/undoActions.js';
	import { cardDetail } from '#lib/cardDetail.svelte.js';
	import { galleryOf, projectChain, type CardRef } from '#lib/cardRef.js';
	import { buildReport, visibleTabs, type CardTab } from '#lib/cardTabs.js';
	import { percentOf } from '#lib/commandCenter.js';
	import { describeError } from '#lib/errors.js';
	import { moveTargets } from '#lib/projectTree.js';
	import type { ActionRequest, ForYouConfirmation } from '#lib/forYou.js';
	import { type MessageKey, t } from '#lib/i18n/index.js';
	import { startLiveRefresh } from '#lib/liveRefresh.js';
	import { awaitingApproval, createPipelineController, emptyPipelineView, isEmptyPipeline } from '#lib/pipeline.js';
	import { executionSection } from '#lib/pipelineExecution.js';
	import { attempt, notice } from '#lib/notice.svelte.js';
	import Timestamp from '../Timestamp.svelte';
	import IdChip from '../IdChip.svelte';
	import { formatWhen } from '#lib/planning.js';
	import { workspace } from '#lib/workspace.svelte.js';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { auth } from '#lib/auth.svelte.js';
	import { Select } from '#lib/components/ui/select/index.js';
	import Check from '@lucide/svelte/icons/check';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import Lock from '@lucide/svelte/icons/lock';
	import Link2 from '@lucide/svelte/icons/link-2';
	import SquareArrowOutUpRight from '@lucide/svelte/icons/square-arrow-out-up-right';
	import MenuItem from '../app/MenuItem.svelte';
	import TaskMenuItems from '../TaskMenuItems.svelte';
	import ConfirmationCard from '../overview/ConfirmationCard.svelte';
	import { undoStack } from '#lib/undoStack.svelte.js';
	import QuestionAnswer from '../overview/QuestionAnswer.svelte';
	import { settleKey } from '#lib/settle.svelte.js';
	import SettleSlot from '../SettleSlot.svelte';
	import ReviewDecision from '../overview/ReviewDecision.svelte';
	import ReviewUndoBar from '../overview/ReviewUndoBar.svelte';
	import ReviewChosenVariant from '../overview/ReviewChosenVariant.svelte';
	import { chosenText, chosenVariant, variantName, variantsOf } from '#lib/reviewVariants.js';
	import TaskActivity from '../TaskActivity.svelte';
	import TaskLive from './TaskLive.svelte';
	import TaskAttachments from '../TaskAttachments.svelte';
	import TaskCriteria from '../TaskCriteria.svelte';
	import TaskDependencies from '../TaskDependencies.svelte';
	import TaskLabels from '../TaskLabels.svelte';
	import TaskPlanning from '../TaskPlanning.svelte';
	import CardConversation from './CardConversation.svelte';
	import CardHeader from './CardHeader.svelte';
	import CardPipeline from './CardPipeline.svelte';
	import CardReport from './CardReport.svelte';
	import CardTabEmpty from './CardTabEmpty.svelte';
	import CardTabs from './CardTabs.svelte';
	import CardSubtasks from './CardSubtasks.svelte';
	import ImageGallery from './ImageGallery.svelte';
	import InlineEdit from './InlineEdit.svelte';
	import ViaMark from '../ViaMark.svelte';
	import Markdown from './Markdown.svelte';
	import SideSection from './SideSection.svelte';
	import TaskMilestone from './TaskMilestone.svelte';
	import AssigneeField from './AssigneeField.svelte';

	/**
	 * Content of the large card detail window for one card (task, question, review, confirmation): top bar, main column
	 * (title, description, subtasks, conversation, actions) and properties sidebar. On narrow screens the sidebar sits below
	 * the main column. Loads what is needed, refreshes live without touching drafts and shows a skeleton / error state.
	 */
	interface Props {
		card: CardRef;
		/** Window title: the task title, or the summary of a confirmation. */
		title: string;
		onopentask: (projectID: string, taskID: string) => void;
		onopenproject: (projectID: string) => void;
		/** The data changed (answered, decided, edited): lists behind the window reload. */
		onchanged?: () => void | Promise<void>;
	}
	let { card, title = $bindable(''), onopentask, onopenproject, onchanged }: Props = $props();

	interface Loaded {
		ctx: TaskContext | null;
		question: Question | null;
		request: ActionRequest | null;
		attachments: Attachment[];
	}
	let data = $state<Loaded | null>(null);
	/** Last answer of each card (`viewCache`, card 0923C344): a card seen before is on screen at once. */
	const keyOf = (c: CardRef) => `card:${c.type}:${c.id}`;
	/** What is on screen is from the last visit and no fresh answer has replaced it yet. */
	let kept = false;
	let error = $state<{ text: string; missing: boolean } | null>(null);
	let decided = $state<ActionRequest | null>(null);
	let seq = 0;
	/** Bumped after every change so activity and attachments reload. */
	let rev = $state(0);
	let pickLabel = $state(false);
	/** Phone: the side column shows assignee, date and priority; the rest waits behind "Weitere Felder". */
	let moreFields = $state(false);
	let pickDependency = $state(false);
	let pickMilestone = $state(false);
	let confirmDelete = $state(false);
	/** The "Verschieben nach" form of the card menu, and the name of the project the card was just moved to. */
	let moving = $state(false);
	let moveTarget = $state('');
	let moveBusy = $state(false);
	let movedTo = $state<string | null>(null);
	let moveSelect = $state<HTMLElement | null>(null);
	let movedNote = $state<HTMLElement | null>(null);
	let copied = $state(false);

	async function fetchAll(c: CardRef): Promise<Loaded> {
		if (c.type === 'confirmation') return { ctx: null, question: null, request: await api.actionRequest(c.id), attachments: [] };
		let taskID = c.id;
		let question: Question | null = null;
		if (c.type === 'question') {
			question = await api.question(c.id);
			taskID = question.taskID;
		}
		const [ctx, attachments] = await Promise.all([api.taskContext(taskID), api.listAttachments(taskID).catch(() => [] as Attachment[])]);
		if (question) question = ctx.questions.find((q) => q.id === question!.id) ?? question;
		return { ctx, question, request: null, attachments };
	}
	async function load() {
		const my = ++seq;
		const c = card;
		const stamp = viewStamp();
		try {
			const next = await fetchAll(c);
			if (my !== seq) return;
			rememberView(keyOf(c), next, stamp);
			kept = false;
			// Assign only on a real change: an identical live refresh must not re-render fields people are typing into.
			if (JSON.stringify(next) !== JSON.stringify(untrack(() => data))) data = next;
			error = null;
		} catch (e) {
			if (my !== seq) return;
			// Deleted or access gone: what was kept from the last visit must not stay on screen.
			const missing = e instanceof ApiError && (e.status === 404 || e.status === 403);
			if (missing) forgetView(keyOf(c));
			if (untrack(() => data) === null || (kept && missing)) {
				data = null;
				error = { text: describeError(e), missing };
			} else if (kept) {
				// The kept card stays, but not silently: the person is told that it could not be read again.
				void attempt(() => Promise.reject(e));
			}
			kept = false;
		}
	}
	$effect(() => {
		void card.type;
		void card.id;
		data = untrack(() => seenView<Loaded>(keyOf(card))) ?? null;
		kept = untrack(() => data) !== null;
		error = null;
		decided = null;
		confirmDelete = false;
		moving = false;
		movedTo = null;
		pickLabel = pickDependency = pickMilestone = false;
		untrack(() => void load());
	});
	onMount(() => startLiveRefresh(() => load()));
	// A live refresh waits while a dialog is open; an undo changes the card now (an answered question is open again).
	onMount(() => undoStack.onUndone(() => void load()));
	/** A message of a refused action belongs to its card. Primitive on purpose: a reload must not remove it (card DA09D11A). */
	const cardKey = $derived(`${card.type}:${card.id}`);
	$effect(() => {
		void cardKey;
		untrack(() => notice.clear());
	});

	async function withdrawQuestion(id: string) {
		await attempt(() => api.withdrawQuestion(id));
		await changed();
	}

	async function changed() {
		rev++;
		await load();
		await onchanged?.();
	}

	const ctx = $derived(data?.ctx ?? null);
	const task = $derived(ctx?.task ?? null);
	const request = $derived(decided ?? data?.request ?? null);
	const projectID = $derived(task?.projectID ?? ctx?.projectID ?? null);
	const project = $derived(projectID ? workspace.projects.find((p) => p.id === projectID) : null);
	const canEdit = $derived(project ? can(roleOf(project), 'addTask') : false);
	const canComment = $derived(project ? can(roleOf(project), 'comment') : false);
	const needEditText = $derived(t('access.need', { role: t('sharing.role.edit') }));
	const needCommentText = $derived(t('access.need', { role: t('sharing.role.comment') }));
	/** Starting the pipeline on a runner is the owner's right, edit access never implies it. */
	const mayStart = $derived(project ? isOwner(project) : false);
	const management = $derived(projectID ? workspace.modeOf(projectID) === 'management' : false);
	const isTask = $derived(card.type === 'task');
	const openQuestions = $derived(ctx?.questions.filter((q) => q.state === 'open') ?? []);
	/** Taken back by the asker or the asked person; stays visible as history (card 58CE233C). */
	const withdrawnQuestions = $derived(card.type === 'question' ? [] : (ctx?.questions.filter((q) => q.state === 'withdrawn') ?? []));
	/** The API lists notes newest first. */
	const latestNote = $derived(ctx?.progressNotes[0] ?? null);
	const review = $derived(ctx?.review ?? null);
	const chosen = $derived(chosenVariant(review));
	/** A pending review that names its files shows them itself; every other attachment of the card is folded away (card 4667F414). */
	const named = $derived(
		review?.state === 'pending' ? [...(review.attachmentIDs ?? []), ...variantsOf(review).flatMap((v) => (v.attachmentID ? [v.attachmentID] : []))] : []
	);
	const images = $derived(ctx ? galleryOf(ctx.builds, data?.attachments ?? [], api.attachmentPreviewURL) : []);
	const pathLabel = $derived(projectChain(workspace.projects, projectID, 2).map((p) => p.name).join(' / '));

	$effect(() => {
		const next = task?.title ?? request?.summary ?? '';
		if (next && next !== title) title = next;
	});

	const confirmation = $derived<ForYouConfirmation | null>(
		request ? { id: request.id, tool: request.tool, summary: request.summary, impact: request.impact, agentLabel: request.agentLabel, createdAt: request.createdAt, expiresAt: request.expiresAt, confirmPath: '', rejectPath: '' } : null
	);
	const typeLabel = $derived(
		card.type === 'question' ? t('card.type.question') : card.type === 'review' ? t('card.type.review') : card.type === 'confirmation' ? t('card.type.confirmation') : ctx?.workflow.isFeature ? t('card.type.feature') : t('card.type.task')
	);
	const who = $derived(
		card.type === 'question'
			? data?.question?.askedByLabel
			: card.type === 'review'
				? review?.requestedByLabel
				: card.type === 'confirmation'
					? request?.agentLabel
					: ctx?.workflow.claimedLabel
	);
	const at = $derived(
		card.type === 'question'
			? data?.question?.createdAt
			: card.type === 'review'
				? review?.createdAt
				: card.type === 'confirmation'
					? request?.createdAt
					: task?.createdAt
	);
	const percent = $derived(ctx ? percentOf(ctx.progress) : 0);

	const tab = $derived(cardDetail.tab);
	const report = $derived(ctx ? buildReport(ctx) : null);
	let tabArea = $state<HTMLDivElement | null>(null);
	/** Nearest ancestor that actually scrolls vertically (the main column on desktop, the whole card area on phones). */
	function scroller(from: HTMLElement | null): HTMLElement | null {
		for (let el = from?.parentElement ?? null; el; el = el.parentElement) {
			const overflow = getComputedStyle(el).overflowY;
			if ((overflow === 'auto' || overflow === 'scroll') && el.scrollHeight > el.clientHeight) return el;
		}
		return null;
	}
	/** Changing the tab never leaves an arbitrary scroll offset: a panel scrolled past its start begins at its top again. */
	async function selectTab(next: CardTab) {
		if (next === cardDetail.tab) return;
		cardDetail.setTab(next);
		await tick();
		const box = scroller(tabArea);
		if (!box || !tabArea) return;
		const offset = tabArea.getBoundingClientRect().top - box.getBoundingClientRect().top;
		if (offset < 0) box.scrollTop += offset;
	}
	const impact = $derived(request?.impact ?? null);

	/** Loaded with the card, not only with its tab: the tab announces a waiting approval. The draft lives here, so tab changes keep it. */
	const pipeline = $state(emptyPipelineView());
	const pipelineControl = createPipelineController(pipeline, api);
	/** Primitive on purpose: a reloaded task must not restart the pipeline (and drop the typed comment). */
	const pipelineTask = $derived(task?.id ?? null);
	// Before the DOM updates: the next card never shows the previous card's plan or draft.
	$effect.pre(() => {
		const id = pipelineTask;
		if (id) untrack(() => void pipelineControl.open(id));
	});
	// After the card was opened above: the bindings the person can start with (asked only for the owner).
	$effect(() => {
		const id = pipelineTask;
		const from = projectID;
		const may = mayStart;
		if (id) untrack(() => void pipelineControl.loadBindings(from, may));
	});
	/** The runner finishes an execution with a review on the card: read the card again so it is there. */
	const executionState = $derived(pipeline.data?.execution?.state ?? null);
	$effect(() => {
		if (executionState !== 'completed') return;
		untrack(() => {
			if (data?.ctx && data.ctx.review?.state !== 'pending') void load();
		});
	});
	/** The completed execution points to the review in the overview tab; the focus goes with it. */
	async function showReview() {
		await selectTab('overview');
		await tick();
		document.getElementById('card-tab-overview')?.focus();
		tabArea?.querySelector('[data-testid="card-decide"]')?.scrollIntoView({ block: 'nearest' });
	}
	// allowInDialog and no editing guard: an agent's changes appear inside the open window while a comment is being typed.
	onMount(() => startLiveRefresh(() => pipelineControl.refresh(), { allowInDialog: true }));
	const tabHints = $derived(awaitingApproval(pipeline.data) ? { tech: t('pipeline.tab.waiting') } : {});
	/** Only tabs with something to show (UX step 1); the pipeline counts once it has steps, a plan, an execution or a start. */
	const hasPipeline = $derived(
		pipeline.status === 'ready' && (!isEmptyPipeline(pipeline.data) || awaitingApproval(pipeline.data) || executionSection(pipeline.data, pipeline.bindings, mayStart).show)
	);
	/** Technik also counts live sessions or events of a working agent (one small read per card). */
	let hasLive = $state(false);
	/** Primitive on purpose: a reloaded task must not read the live view again. */
	const liveTask = $derived(task?.id ?? null);
	$effect(() => {
		const id = liveTask;
		hasLive = false;
		if (!id) return;
		untrack(() => void api.taskLive(id, null, 1).then((page) => { if (liveTask === id) hasLive = page.sessions.length > 0 || page.items.length > 0; }, () => undefined));
	});
	const tabs = $derived(visibleTabs({ tech: hasPipeline || hasLive }, tab));
	/** "Verschieben nach …" or "Löschen" chosen in a card menu outside the window: show that form. */
	$effect(() => {
		const pending = cardDetail.pendingAction;
		if (!task || !isTask || !pending || pending.id !== task.id) return;
		if (pending.action === 'move' && targets.length === 0) return;
		cardDetail.pendingAction = null;
		untrack(() => {
			if (pending.action === 'move') void startMove();
			else if (canEdit) {
				moving = false;
				confirmDelete = true;
			}
		});
	});

	let statusBusy = $state(false);
	async function toggleDone() {
		if (!task || statusBusy || !canEdit) return;
		statusBusy = true;
		try {
			await attempt(async () => {
				await updateStatusUndoable(task, task.status === 'done' ? 'open' : 'done');
				await changed();
				await workspace.reloadTasks();
			}, async () => { await changed(); });
		} finally {
			statusBusy = false;
		}
	}
	/** Only projects with edit right; empty (no menu entry) without edit right on the card's own project. */
	const targets = $derived(canEdit ? moveTargets(workspace.projects, projectID) : []);
	/** A live refresh may take a target away (rights, deleted project): the button then waits for a new choice. */
	const chosenTarget = $derived(targets.find((x) => x.project.id === moveTarget)?.project ?? null);
	async function startMove() {
		confirmDelete = false;
		movedTo = null;
		moveTarget = '';
		moving = true;
		await tick();
		moveSelect?.querySelector('select')?.focus();
	}
	async function moveCard(e: SubmitEvent) {
		e.preventDefault();
		const target = chosenTarget;
		if (!task || !target || moveBusy) return;
		moveBusy = true;
		try {
			await attempt(async () => {
				await api.updateTask(task, { projectID: target.id, withSubtasks: true });
				moving = false;
				movedTo = target.name;
				await changed();
				await Promise.all([workspace.reloadTasks(), pipelineControl.refresh()]);
				await tick();
				movedNote?.focus();
			}, changed);
		} finally {
			moveBusy = false;
		}
	}
	async function setStatus(status: TaskStatus) {
		if (!task || task.status === status) return;
		const current = task;
		await attempt(async () => {
			await updateStatusUndoable(current, status);
			await changed();
			void workspace.reloadTasks();
		}, changed);
	}
	async function copyLink(close: () => void) {
		try {
			await navigator.clipboard.writeText(location.href);
			copied = true;
		} catch {
			copied = false;
		}
		setTimeout(() => {
			copied = false;
			close();
		}, 900);
	}
	async function deleteTask() {
		if (!task) return;
		const id = task.id;
		const ok = await attempt(async () => {
			await api.deleteTask(id);
			await workspace.reloadTasks();
		});
		if (ok) {
			confirmDelete = false;
			cardDetail.close();
			await onchanged?.();
		}
	}
</script>

<div class="flex min-h-0 min-w-0 flex-1 flex-col text-sm" data-testid="card-detail" data-card-type={card.type}>
	<CardHeader
		projectID={projectID}
		crumb={!isTask && task ? { label: task.title, onclick: () => onopentask(task.projectID, task.id) } : null}
		{onopenproject}
	>
		{#snippet menu(close)}
			{#if task && isTask}
				<!-- The same card menu as list rows and the board (konzept.md §4), here with the status of the card. -->
				<TaskMenuItems
					{task}
					{close}
					{canEdit}
					needEdit={canEdit ? undefined : t('access.need', { role: t('sharing.role.edit') })}
					onopenproject={projectID ? () => onopenproject(projectID) : undefined}
					onstatus={setStatus}
					onmove={() => void startMove()}
					ondelete={() => { moving = false; confirmDelete = true; }}
				/>
			{:else}
				<MenuItem testid="card-copy-link" onclick={() => copyLink(close)}><Link2 class="size-4" aria-hidden="true" />{copied ? t('card.linkCopied') : t('card.copyLink')}</MenuItem>
				{#if task}
					<MenuItem testid="card-menu-open-task" onclick={() => { close(); onopentask(task.projectID, task.id); }}><SquareArrowOutUpRight class="size-4" aria-hidden="true" />{t('card.openTask')}</MenuItem>
				{/if}
				{#if projectID}
					<MenuItem onclick={() => { close(); onopenproject(projectID); }}>{t('card.openProject')}</MenuItem>
				{/if}
			{/if}
		{/snippet}
	</CardHeader>

	{#if error}
		<div class="flex flex-col items-start gap-3 p-5" role="alert" data-testid="card-error">
			<p class="text-destructive font-medium">{error.missing ? t('card.missing') : t('card.loadFailed')}</p>
			{#if !error.missing}<p class="text-muted-foreground">{error.text}</p>{/if}
			{#if !error.missing}<Button variant="outline" onclick={() => { error = null; void load(); }}>{t('common.retry')}</Button>{/if}
		</div>
	{:else if !data}
		<div class="flex h-72 flex-col gap-3 p-5 motion-safe:animate-pulse" role="status" aria-label={t('common.loading')} data-testid="card-skeleton">
			<div class="bg-muted h-6 w-1/3 rounded-lg"></div>
			<div class="bg-muted h-4 w-2/3 rounded-lg"></div>
			<div class="bg-muted h-32 w-full rounded-xl"></div>
			<div class="bg-muted h-4 w-1/2 rounded-lg"></div>
		</div>
	{:else}
		<!-- Phone: the main column dissolves (display: contents) so the properties come right after the title, before the tabs
		     with description, notes and conversation (planning in reach, B2 of the acceptance). -->
		<div class="min-h-0 flex-1 overflow-y-auto overscroll-contain max-md:flex max-md:flex-col max-md:gap-5 max-md:px-4 max-md:pt-5 md:grid md:grid-cols-[minmax(0,1fr)_minmax(260px,300px)] md:overflow-hidden lg:grid-cols-[minmax(0,1fr)_320px]" data-testid="card-scroll">
			<!-- Main column -->
			<div class="flex min-w-0 flex-col gap-5 max-md:contents md:overflow-y-auto md:px-8 md:py-6 md:overscroll-contain" data-testid="card-main">
				{#if confirmDelete && task}
					<div class="border-destructive/30 bg-destructive/5 flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3" role="alert" data-testid="card-delete-confirm">
						<p class="min-w-0 font-medium [overflow-wrap:anywhere]">{t('card.deleteConfirm', { title: task.title })}</p>
						<span class="flex gap-2">
							<Button size="sm" variant="destructive" data-testid="card-delete-yes" onclick={deleteTask}>{t('common.delete')}</Button>
							<Button size="sm" variant="ghost" onclick={() => (confirmDelete = false)}>{t('common.cancel')}</Button>
						</span>
					</div>
				{/if}

				{#if moving && task && targets.length > 0}
					<form class="bg-muted/40 flex flex-col gap-2 rounded-xl border p-3" onsubmit={moveCard} data-testid="card-move">
						<label class="flex min-w-0 flex-col gap-1 font-medium" bind:this={moveSelect}>
							{t('card.move.target')}
							<Select bind:value={moveTarget} class="w-full min-w-0 font-normal" data-testid="card-move-target">
								<option value="">{t('card.move.choose')}</option>
								{#each targets as x (x.project.id)}
									<option value={x.project.id}>{'\u2003'.repeat(x.depth)}{x.project.name}</option>
								{/each}
							</Select>
						</label>
						<ul class="text-muted-foreground flex flex-col gap-1 [overflow-wrap:anywhere]">
							{#if ctx && ctx.subtasks.length > 0}<li>{t('card.move.subtasks', { count: ctx.subtasks.length })}</li>{/if}
							{#if ctx?.workflow.parentTaskID}<li>{t('card.move.leavesParent')}</li>{/if}
							<li>{t('card.move.drops')}</li>
						</ul>
						<span class="flex flex-wrap gap-2">
							<Button type="submit" size="sm" disabled={!chosenTarget || moveBusy} data-testid="card-move-submit">{t('card.move.submit')}</Button>
							<Button type="button" size="sm" variant="ghost" data-testid="card-move-cancel" onclick={() => { moving = false; notice.clear(); }}>{t('common.cancel')}</Button>
						</span>
					</form>
				{/if}
				{#if movedTo}
					<p class="bg-muted/40 rounded-xl border p-3 font-medium [overflow-wrap:anywhere] outline-none" role="status" tabindex="-1" bind:this={movedNote} data-testid="card-move-done">{t('card.move.done', { project: movedTo })}</p>
				{/if}

				{#if task && isTask}
					<div class="flex items-start gap-3" data-testid="card-title-row">
						<button
							type="button"
							role="checkbox"
							aria-checked={task.status === 'done'}
							aria-label={task.status === 'done' ? t('tasks.reopen') : t('tasks.done')}
							disabled={statusBusy || !canEdit}
							data-testid="card-done"
							class={['hit-area relative mt-2 inline-flex size-6 shrink-0 items-center justify-center rounded-full border-2 transition-colors disabled:opacity-60', task.status === 'done' ? 'bg-success border-success text-white' : 'border-muted-foreground/60 hover:border-foreground']}
							onclick={toggleDone}
						>
							{#if task.status === 'done'}<Check class="size-3.5" aria-hidden="true" />{/if}
						</button>
						<div class="min-w-0 flex-1"><InlineEdit {task} field="title" editable={canEdit} onchanged={changed} /></div>
					</div>
				{:else}
					<div class="flex min-w-0 flex-col gap-1.5">
						<h2 class="text-2xl leading-tight font-semibold tracking-tight [overflow-wrap:anywhere] md:text-[1.7rem]" data-testid="card-title-static">{task?.title ?? request?.summary ?? title}</h2>
					</div>
				{/if}

				{#if task || request}
					<div class="-mt-2 flex flex-wrap items-center gap-x-4 gap-y-1" role="group" aria-label={t('id.group')} data-testid="card-ids">
						<IdChip id={task?.id ?? request?.id ?? ''} kind="id.kind.card" testid="id-card" />
						{#if task && isTask}
							<!-- The current status, right under the title: a change from the menu shows here at once. -->
							<span class={['inline-flex items-center gap-1.5 text-sm font-medium', task.status === 'in_review' ? 'text-warning' : task.status === 'in_progress' ? 'text-ui-accent' : task.status === 'done' ? 'text-success' : 'text-muted-foreground']} role="status" data-testid="card-status-head">
								<span class="size-2 rounded-full bg-current" aria-hidden="true"></span><span class="sr-only">{t('card.side.status')}: </span>{t(`status.${task.status}` as MessageKey)}
							</span>
						{/if}
						{#if card.type === 'question' && data.question}<IdChip id={data.question.id} kind="id.kind.question" testid="id-question" />{/if}
						{#if card.type === 'review' && review}<IdChip id={review.id} kind="id.kind.review" testid="id-review" />{/if}
					</div>
					{#if task && isTask && (task.createdAt || task.updatedAt)}
						<!-- Phone: the times right under the title, "Details" sits behind "Weitere Felder" there (finding B4). Desktop shows them in "Details". -->
						<p class="text-muted-foreground -mt-2 text-xs md:hidden" data-tabular data-testid="card-times-phone">
							<Timestamp value={task.createdAt} label="time.created" />{#if task.createdAt && task.updatedAt}{' · '}{/if}<Timestamp value={task.updatedAt} label="time.updated" />
						</p>
					{/if}
				{/if}

				{#if card.type === 'confirmation' && confirmation && request}
					<section class="flex flex-col gap-3" data-testid="card-confirmation">
						<ConfirmationCard item={confirmation} outcome={request.state === 'pending' ? null : request} ondecided={(_, result) => { decided = result; void onchanged?.(); }} />
						{#if impact}
							<dl class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm" data-testid="confirm-scope">
								<dt class="text-muted-foreground">{t('card.impact.target')}</dt><dd class="[overflow-wrap:anywhere]">{impact.targetName}</dd>
								{#if impact.targetType === 'project'}
									<dt class="text-muted-foreground">{t('card.impact.subprojects')}</dt><dd data-tabular>{impact.subprojects}</dd>
								{/if}
								<dt class="text-muted-foreground">{t('card.impact.tasks')}</dt><dd data-tabular>{impact.tasks}</dd>
								{#if impact.newOwnerName}<dt class="text-muted-foreground">{t('card.impact.newOwner')}</dt><dd>{impact.newOwnerName}</dd>{/if}
								<dt class="text-muted-foreground">{t('card.impact.expires')}</dt><dd>{formatWhen(request.expiresAt)}</dd>
							</dl>
						{/if}
					</section>
				{/if}

				{#if ctx && task}
					<div class="flex flex-col gap-5 max-md:order-2 max-md:pb-5" bind:this={tabArea} data-testid="card-tabarea">
					<CardTabs value={tab} {tabs} onchange={selectTab} hints={tabHints} />
					<div
						role="tabpanel"
						id="card-tabpanel"
						aria-labelledby="card-tab-{tab}"
						tabindex={tab === 'overview' ? undefined : 0}
						class="focus-visible:ring-ring/50 flex min-w-0 flex-col gap-5 rounded-lg outline-none focus-visible:ring-2"
						data-testid="card-tabpanel"
					>
					{#if tab === 'overview'}
					{#if card.type === 'question' && data.question && data.question.state !== 'open'}
						<section class="bg-muted/40 flex flex-col gap-2 rounded-xl border p-3" data-testid="card-answer">
							<p class="text-muted-foreground text-xs"><Timestamp value={data.question.createdAt} label="time.asked" /></p>
							<div class="min-w-0" data-testid="question-prompt"><Markdown text={data.question.prompt} ordered /></div>
							{#if data.question.state === 'answered'}
								<p class="text-muted-foreground text-xs"><Timestamp value={data.question.answeredAt} label="time.answered" /></p>
								<p class="[overflow-wrap:anywhere] whitespace-pre-wrap" data-testid="question-answered">{data.question.answer}</p>
							{:else}
								<p class="text-muted-foreground">{t('card.withdrawn')}</p>
							{/if}
							<CardConversation taskID={task.id} readOnlyReason={canComment ? undefined : needCommentText} thread={{ questionID: data.question.id }} title={t('card.chat.question')} onchanged={() => onchanged?.()} onattached={changed} />
						</section>
					{/if}

					{#if openQuestions.length > 0 || (review && review.state === 'pending')}
						<section class="flex flex-col gap-3" data-testid="card-decide">
							{#each openQuestions as q (q.id)}
								<!-- Confirmed at once like in the lists, but kept in place (no collapse): the reload after the server's answer swaps
								     the block for the answered one at the same spot, so nothing leaves and comes back (card 82DC34E0). -->
								<SettleSlot keys={[settleKey.question(q.id)]} keep>
									<QuestionAnswer createdAt={q.createdAt} id={q.id} prompt={q.prompt} options={q.options} blocking={q.blocking} askedBy={q.askedByLabel} size="default" projectID={task.projectID} assigneeID={q.assigneeID} assigneeName={q.assigneeName} runner={!!q.agentQuestionID} onanswered={changed} />
									{#if !q.agentQuestionID && ((q.askedByType === 'Person' && q.askedByID === auth.user?.id) || (!!q.assigneeID && q.assigneeID === auth.user?.id))}
										<Button variant="ghost" size="sm" class="self-start" data-testid="question-withdraw" onclick={() => withdrawQuestion(q.id)}>{t('cc.question.withdraw')}</Button>
									{/if}
								</SettleSlot>
								<CardConversation taskID={task.id} readOnlyReason={canComment ? undefined : needCommentText} thread={{ questionID: q.id }} title={t('card.chat.question')} onchanged={() => onchanged?.()} onattached={changed} />
							{/each}
							{#if review && review.state === 'pending'}
								<SettleSlot keys={[settleKey.review(task.id)]} keep>
									{#snippet extra()}
										{@const offered = undoStack.entries.find((e) => e.key === `review:${task?.id}`)}{#if task && offered}<ReviewUndoBar taskID={task.id} until={offered.until} compact onundone={changed} />{/if}
									{/snippet}
									<ReviewDecision createdAt={review.createdAt} decidedAt={review.decidedAt} taskID={task.id} summary={review.summary} requestedBy={review.requestedByLabel} variants={review.variants} attachmentIDs={review.attachmentIDs} markdown reviewID={review.id} projectID={task.projectID} reviewerID={review.reviewerID} assigneeName={review.assigneeName} runner={!!review.agentJobID} ondecided={changed} />
								</SettleSlot>
								<CardConversation taskID={task.id} readOnlyReason={canComment ? undefined : needCommentText} thread={{ reviewID: review.id }} title={t('card.chat.review')} onchanged={() => onchanged?.()} onattached={changed} />
							{/if}
						</section>
					{/if}

					{#each withdrawnQuestions as q (q.id)}
						<section class="bg-muted/40 flex flex-col gap-1.5 rounded-xl border p-3" data-testid="question-withdrawn">
							<p class="text-muted-foreground text-xs"><Timestamp value={q.createdAt} label="time.asked" /> · {t('card.withdrawn')}</p>
							<div class="min-w-0 text-muted-foreground line-through" data-testid="question-prompt"><Markdown text={q.prompt} ordered /></div>
						</section>
					{/each}

					{#if review && review.state !== 'pending'}
						<section class="flex flex-col gap-2 rounded-xl border p-3" data-testid="card-review-result">
							<h3 class="flex flex-wrap items-center gap-2 font-semibold">
								{t(review.state === 'accepted' ? 'card.review.accepted' : review.state === 'changes_requested' ? 'card.review.changes' : 'card.review.withdrawn')}
								{#if chosen}<Badge variant="success" data-testid="review-chosen-badge">{t('cc.review.variants.chosenBadge', { name: variantName(chosen.id) })}</Badge>{/if}
							</h3>
							<p class="text-muted-foreground text-xs">{review.requestedByLabel ?? ''} · <Timestamp value={review.createdAt} label="time.requested" />{#if review.decidedAt}{' · '}<Timestamp value={review.decidedAt} label="time.decided" />{/if}</p>
							{#if review.undoUntil}<ReviewUndoBar taskID={task.id} until={review.undoUntil} message={chosenText(review)} onundone={changed} />{/if}
							{#if chosen}<ReviewChosenVariant {review} {chosen} taskID={task.id} />{/if}
							<Markdown text={review.summary} />
							{#if review.decisionNote}<p class="border-l-2 pl-2 [overflow-wrap:anywhere] whitespace-pre-wrap" data-testid="review-note-shown">{review.decisionNote}</p>{/if}
							<CardConversation taskID={task.id} readOnlyReason={canComment ? undefined : needCommentText} thread={{ reviewID: review.id }} title={t('card.chat.review')} onchanged={() => onchanged?.()} onattached={changed} />
						</section>
					{/if}

					{#if isTask}
						<InlineEdit {task} field="description" editable={canEdit} onchanged={changed} />
					{:else if task.description}
						<section class="flex flex-col gap-1.5">
							<h3 class="text-muted-foreground text-xs font-semibold tracking-wide uppercase">{t('card.description')}</h3>
							<div data-testid="card-description"><Markdown text={task.description} /></div>
						</section>
					{/if}

					{#if images.length > 0 && named.length === 0}
						<section class="flex flex-col gap-1.5">
							<h3 class="text-muted-foreground text-xs font-semibold tracking-wide uppercase">{t('card.images')}</h3>
							<ImageGallery {images} />
						</section>
					{/if}

					{#if isTask}
						<CardSubtasks {task} subtasks={ctx.subtasks} canAdd={canEdit && !ctx.workflow.parentTaskID} readOnlyReason={canEdit ? undefined : needEditText} onchanged={changed} />
					{:else if ctx.subtasks.length > 0}
						<section class="flex flex-col gap-1.5">
							<h3 class="text-muted-foreground text-xs font-semibold tracking-wide uppercase">{t('cc.detail.subtasks')}</h3>
							<ul class="flex flex-col gap-1">
								{#each ctx.subtasks as s (s.id)}
									<li class={['flex items-center gap-2', s.status === 'done' && 'text-muted-foreground line-through']}>
										<span class={['size-1.5 shrink-0 rounded-full', s.status === 'done' ? 'bg-success' : 'bg-muted-foreground/50']} aria-hidden="true"></span>{s.title}
									</li>
								{/each}
							</ul>
						</section>
					{/if}

					{#if isTask && management}
						<section class="flex flex-col gap-1.5" aria-label={t('card.criteria')} data-testid="card-criteria">
							<h3 class="text-muted-foreground text-xs font-semibold tracking-wide uppercase">{t('card.criteria')}</h3>
							<TaskCriteria taskID={task.id} readonly={!canEdit} />
						</section>
					{/if}

					{#if task && (isTask || named.length > 0)}
						<section class="flex flex-col gap-1.5" aria-label={t('card.attachments')} data-testid="card-attachments">
							<h3 class="text-muted-foreground text-xs font-semibold tracking-wide uppercase">{t('card.attachments')}</h3>
							{#key rev}<TaskAttachments taskID={task.id} folded={named} onchanged={changed} readOnlyReason={canEdit ? undefined : needEditText} />{/key}
						</section>
					{/if}

					<!-- Notes and answered questions live in Verlauf (one place, konzept.md §1); here only the newest note. -->
					{#if latestNote}
						<section class="bg-muted/40 flex flex-col gap-1 rounded-xl border p-3" aria-label={t('card.latestNote')} data-testid="card-latest-note">
							<p class="text-muted-foreground text-xs" data-tabular>{t('card.latestNote')} · {latestNote.actorLabel || t('cc.update.anonymous')} · <Timestamp value={latestNote.createdAt} />{latestNote.percent != null ? ` · ${latestNote.percent} %` : ''}</p>
							<p class="line-clamp-3 [overflow-wrap:anywhere] whitespace-pre-wrap">{latestNote.note}</p>
							<button type="button" class="text-ui-accent self-start text-sm font-medium hover:underline" onclick={() => selectTab('history')}>{t('card.latestNote.all', { count: ctx.progressNotes.length })}</button>
						</section>
					{/if}

					<div class="border-t pt-5">
						<CardConversation taskID={task.id} foldFiles={named} readOnlyReason={canComment ? undefined : needCommentText} onchanged={() => onchanged?.()} onattached={changed} />
					</div>

					{:else if tab === 'history'}
						{#if report && !report.isEmpty}
							<section class="flex flex-col gap-1.5" aria-label={t('card.tab.report')} data-testid="card-report">
								<CardReport {report} />
							</section>
						{/if}
						<section class={['flex flex-col gap-1.5', report && !report.isEmpty && 'border-t pt-4']} aria-label={t('card.activity.all')} data-testid="card-activity-all">
							<h3 class="text-muted-foreground text-xs font-semibold tracking-wide uppercase">{t('card.activity.all')}</h3>
							<p class="text-muted-foreground text-xs">{t('card.activity.hint')}</p>
							<TaskActivity taskID={task.id} refreshKey={rev} {review} />
						</section>
					{:else if tab === 'tech'}
						<!-- Both keep their own empty and error states (an old pipeline or tests link lands here, too). -->
						<CardPipeline view={pipeline} controller={pipelineControl} {canEdit} {mayStart} reviewPending={review?.state === 'pending'} onreview={showReview} ondecided={changed} />
						<section class="flex flex-col gap-1.5 border-t pt-4" aria-label={t('card.tab.live')} data-testid="card-live-section">
							<TaskLive taskID={task.id} />
						</section>
					{/if}
					</div>
					</div>
				{/if}
			</div>

			<!-- Properties sidebar -->
			<aside class="bg-muted/50 flex min-w-0 flex-col border-t px-4 py-2 max-md:order-1 max-md:-mx-4 max-md:border-b md:overflow-y-auto md:overscroll-contain md:border-t-0 md:border-l md:px-5" aria-label={t('card.sidebar')} data-testid="card-side">
				{#if isTask && task}
					{#if !canEdit}
						<p class="text-muted-foreground flex items-start gap-2 pt-3 text-xs" data-testid="side-readonly"><Lock class="mt-px size-3.5 shrink-0" aria-hidden="true" />{needEditText}</p>
					{/if}
					<!-- Assignees, dependencies and milestones belong to the project: after a move they load again. -->
					{#key task.projectID}
						<div class={['contents', !moreFields && 'max-md:hidden']}>
						<SideSection title={t('card.side.project')} testid="side-project">
							{#if projectID}
								<button type="button" class="hover:bg-muted -mx-1.5 flex min-h-8 min-w-0 items-center gap-2 rounded-lg px-1.5 text-left" data-testid="side-project-link" aria-label={t('card.side.openProject', { name: pathLabel || (project?.name ?? '') })} onclick={() => onopenproject(projectID)}>
									<span class="shrink-0 font-semibold" style:color={workspace.colorOf(projectID)} aria-hidden="true">#</span>
									<span class="min-w-0 [overflow-wrap:anywhere]">{pathLabel || project?.name || t('card.project')}</span>
								</button>
							{/if}
						</SideSection>
						</div>
						<AssigneeField {task} onchanged={changed} />
						<TaskPlanning taskID={task.id} side readonly={!canEdit} phoneMore={moreFields} onsaved={changed}>
							{#snippet between()}
								<div class={['contents', !moreFields && 'max-md:hidden']}>
								<SideSection title={t('card.side.labels')} addLabel={t('card.side.labelsAdd')} onadd={canEdit ? () => (pickLabel = !pickLabel) : undefined} active={pickLabel} testid="side-labels">
									<TaskLabels taskID={task.id} compact showPicker={pickLabel && canEdit} readonly={!canEdit} />
								</SideSection>
								</div>
							{/snippet}
						</TaskPlanning>
						{#if management}
							<div class={['contents', !moreFields && 'max-md:hidden']}>
							<SideSection title={t('card.side.dependencies')} addLabel={t('card.side.dependenciesAdd')} onadd={canEdit ? () => (pickDependency = !pickDependency) : undefined} active={pickDependency} testid="side-dependencies">
								<TaskDependencies {task} compact adding={pickDependency && canEdit} readonly={!canEdit} onchanged={changed} />
							</SideSection>
							<SideSection title={t('card.side.milestone')} addLabel={t('card.side.milestoneAdd')} onadd={canEdit ? () => (pickMilestone = !pickMilestone) : undefined} active={pickMilestone} testid="side-milestone">
								<TaskMilestone taskID={task.id} projectID={task.projectID} adding={pickMilestone && canEdit} readonly={!canEdit} onchanged={changed} />
							</SideSection>
							</div>
						{/if}
					{/key}
					<button type="button" class="text-ui-accent flex min-h-11 items-center gap-1.5 py-2 text-sm font-medium md:hidden" aria-expanded={moreFields} data-testid="side-more" onclick={() => (moreFields = !moreFields)}>
						<ChevronDown class={['size-4 transition-transform', moreFields && 'rotate-180']} aria-hidden="true" />{moreFields ? t('card.side.fewer') : t('card.side.more')}
					</button>
				{/if}

				<div class={['contents', isTask && !moreFields && 'max-md:hidden']}>
				<SideSection title={t('card.side.meta')} testid="side-meta">
					<dl class="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-1.5">
						<dt class="text-muted-foreground">{t('card.side.type')}</dt>
						<dd><Badge variant="accent" data-testid="card-type">{typeLabel}</Badge></dd>
						{#if task}
							<dt class="text-muted-foreground">{t('card.side.status')}</dt>
							<dd data-testid="card-status">{t(`status.${task.status}` as MessageKey)}</dd>
						{/if}
						{#if who}
							<dt class="text-muted-foreground">{t('card.side.who')}</dt>
							<dd class="[overflow-wrap:anywhere]" data-testid="card-who">{who}</dd>
						{/if}
						{#if at}
							<dt class={['text-muted-foreground', isTask && 'max-md:hidden']}>{t(card.type === 'question' ? 'time.asked' : card.type === 'review' ? 'time.requested' : 'time.created')}</dt>
							<dd class={[isTask && 'max-md:hidden']} data-tabular data-testid="card-time"><Timestamp value={at} /></dd>
						{/if}
						{#if task?.createdAt && !isTask}
							<dt class="text-muted-foreground">{t('time.taskCreated')}</dt>
							<dd data-tabular data-testid="card-created"><Timestamp value={task.createdAt} /></dd>
						{/if}
						{#if task?.createdVia === 'mcp'}
							<dt class="text-muted-foreground">{t('card.side.via')}</dt>
							<dd class="flex min-w-0 items-center gap-1.5 [overflow-wrap:anywhere]" data-testid="card-created-via">
								<ViaMark via={task.createdVia} name={task.createdViaName} />{task.createdViaName ?? t('card.side.viaAgent')}
							</dd>
						{/if}
						{#if task?.updatedAt}
							<!-- Phone: a task's times already stand under the title (card-times-phone). -->
							<dt class={['text-muted-foreground', isTask && 'max-md:hidden']}>{t(isTask ? 'time.updated' : 'time.taskUpdated')}</dt>
							<dd class={[isTask && 'max-md:hidden']} data-tabular data-testid="card-updated"><Timestamp value={task.updatedAt} /></dd>
						{/if}
					</dl>
					{#if ctx}
						<div class="flex items-center gap-2" data-testid="card-progress">
							<div class="bg-muted h-1.5 flex-1 overflow-hidden rounded-full" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-label={t('cc.card.progress', { percent })}>
								<div class="bg-ui-accent h-full rounded-full" style:width="{percent}%"></div>
							</div>
							<span class="text-xs font-medium" data-tabular>{percent} %</span>
						</div>
					{/if}
				</SideSection>
				</div>

				{#if !isTask && projectID}
					<SideSection title={t('card.side.project')} testid="side-project">
						<button type="button" class="hover:bg-muted -mx-1.5 flex min-h-8 min-w-0 items-center gap-2 rounded-lg px-1.5 text-left" data-testid="side-project-link" onclick={() => onopenproject(projectID)}>
							<span class="shrink-0 font-semibold" style:color={workspace.colorOf(projectID)} aria-hidden="true">#</span>
							<span class="min-w-0 [overflow-wrap:anywhere]">{pathLabel || project?.name || t('card.project')}</span>
						</button>
					</SideSection>
					{#if images.length > 0 && named.length === 0}
						<SideSection title={t('card.side.attachments')} testid="side-attachments">
							<ul class="flex flex-wrap gap-2">
								{#each images as img (img.id)}
									<li><a href={img.url} target="_blank" rel="noopener" class="block"><img src={img.url} alt={img.label} class="size-14 rounded-lg border object-cover" loading="lazy" /></a></li>
								{/each}
							</ul>
						</SideSection>
					{/if}
				{/if}

				{#if task && !isTask}
					<div class="py-3">
						<Button variant="outline" size="sm" class="w-full" data-testid="card-open-task" onclick={() => onopentask(task.projectID, task.id)}>{t('card.openTask')}</Button>
					</div>
				{/if}
			</aside>
		</div>
	{/if}
</div>

<script lang="ts">
	import { prefetchTask } from '#lib/cardData.js';
	import { firstOf, nearEnd, PAGE as LONG_PAGE } from '#lib/longList.js';
	import { uniqueKeys } from '#lib/keys.js';
	import { fade } from 'svelte/transition';
	import { flip } from 'svelte/animate';
	import { motionMs } from '#lib/settle.svelte.js';
	import TaskTimes from './TaskTimes.svelte';
	import { api, type BoardResponse, type CommandCard, type ProjectColumn, type Project, type Task, type TaskStatus } from '#lib/api.js';
	import { answerableQuestion, applyMove, cardDate, PROJECT_COLORS, reorderKeys, snippet, toLanes, type Lane } from '#lib/boardLogic.js';
	import { t, type MessageKey } from '#lib/i18n/index.js';
	import { attempt } from '#lib/notice.svelte.js';
	import { formatWhen, isOverdue, STATUSES } from '#lib/planning.js';
	import { filledDots } from '#lib/dotMeter.js';
	import { workspace } from '#lib/workspace.svelte.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Select } from '#lib/components/ui/select/index.js';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import { Card } from '#lib/components/ui/card/index.js';
	import { CheckToggle } from '#lib/components/ui/check-toggle/index.js';
	import { CountScreen } from '#lib/components/ui/count-screen/index.js';
	import { Swatch } from '#lib/components/ui/swatch/index.js';
	import { Ticks } from '#lib/components/ui/ticks/index.js';
	import { cardDetail } from '#lib/cardDetail.svelte.js';
	import { can, roleOf } from '#lib/access.js';
	import { mineOnly } from '#lib/assignment.js';
	import { auth } from '#lib/auth.svelte.js';
	import Dialog from './app/Dialog.svelte';
	import MenuItem from './app/MenuItem.svelte';
	import { parseQuickAdd } from '#lib/quickAdd.js';
	import { createQuickTask } from '#lib/quickAddCreate.js';
	import Popover from './app/Popover.svelte';
	import IdChip from './IdChip.svelte';
	import TaskMenu from './TaskMenu.svelte';
	import AssigneeChip from './AssigneeChip.svelte';
	import ViaMark from './ViaMark.svelte';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
	import Ellipsis from '@lucide/svelte/icons/ellipsis';
	import GripVertical from '@lucide/svelte/icons/grip-vertical';
	import Plus from '@lucide/svelte/icons/plus';
	import Repeat from '@lucide/svelte/icons/repeat';
	import Tag from '@lucide/svelte/icons/tag';

	interface Props {
		project: Project;
		board: BoardResponse;
		/** Tasks of the project with planning summary (the board endpoint does not carry it). */
		tasks: Task[];
		labelsByTask: Record<string, string[]>;
		showDone: boolean;
		/** Filter "Meine": only cards the own account is responsible for. */
		onlyMine?: boolean;
		/** Cards "Meine" shows anyway (just added here). */
		added?: ReadonlySet<string>;
		/** A card was added through a quick-add line (told before the reload). */
		oncreated?: (taskID: string) => void;
		reload: () => Promise<void>;
		/** Progress, questions and reviews per task (command center); empty until it has loaded. */
		cards?: Record<string, CommandCard>;
		onopen: (task: Task, siblings?: Task[]) => void;
	}
	let { project, board, tasks, labelsByTask, showDone, onlyMine = false, added, oncreated, reload, onopen, cards = {} }: Props = $props();
	const canEdit = $derived(can(roleOf(project), 'addTask'));
	const needEdit = $derived(canEdit ? undefined : t('access.need', { role: t('sharing.role.edit') }));

	let lanes = $state<Lane[]>([]);
	$effect(() => {
		lanes = toLanes(board);
	});

	const real = $derived(board.mode === 'columns');
	const realLanes = $derived(lanes.filter((l) => l.id));
	const planningOf = (task: Task) => tasks.find((x) => x.id === task.id)?.planning ?? task.planning;
	const visible = (lane: Lane) => {
		const open = showDone ? lane.tasks : lane.tasks.filter((x) => x.status !== 'done');
		return onlyMine ? mineOnly(open, auth.user?.id, added) : open;
	};
	/** Cards drawn per lane so far (`longList`). */
	let limits = $state<Record<string, number>>({});
	const limitOf = (lane: Lane) => limits[lane.laneKey] ?? LONG_PAGE;
	const showMore = (lane: Lane) => (limits[lane.laneKey] = limitOf(lane) + LONG_PAGE);
	const laneTitle = (lane: Lane) => (lane.laneKey === 'none' ? t('board.noColumn') : lane.name);
	const laneAdd = (lane: Lane) => real || lane.key === 'open';

	// ---- serialised server calls (keeps task versions in order) ------------------------------------------------
	let queue: Promise<unknown> = Promise.resolve();
	const enqueue = <T,>(fn: () => Promise<T>): Promise<T> => {
		const next = queue.then(fn, fn);
		queue = next.catch(() => undefined);
		return next;
	};

	// ---- moving tasks -----------------------------------------------------------------------------------------
	/** `index` counts the visible cards of the target lane without the moved card; it is mapped to the full lane here. */
	async function moveTask(taskID: string, toKey: string, visibleIndex: number) {
		const to = lanes.find((l) => l.laneKey === toKey);
		const from = lanes.find((l) => l.tasks.some((x) => x.id === taskID));
		if (!to || !from || !real) return;
		const others = visible(to).filter((x) => x.id !== taskID);
		const fullOthers = to.tasks.filter((x) => x.id !== taskID);
		const index = visibleIndex < others.length ? fullOthers.indexOf(others[visibleIndex]) : fullOthers.length;
		const before = lanes;
		const task = from.tasks.find((x) => x.id === taskID)!;
		const next = applyMove(lanes, taskID, toKey, index);
		if (next === before) return;
		lanes = next;
		const ok = await attempt(
			() =>
				enqueue(async () => {
					const current = lanes.find((l) => l.tasks.some((x) => x.id === taskID))?.tasks.find((x) => x.id === taskID) ?? task;
					const saved = await api.moveTaskToColumn({ ...current, version: current.version }, to.id, index);
					lanes = lanes.map((l) => ({ ...l, tasks: l.tasks.map((x) => (x.id === saved.id ? { ...x, version: saved.version, status: saved.status, columnID: saved.columnID } : x)) }));
				}),
			reload
		);
		if (ok) attempt(() => workspace.reloadTasks());
		else {
			await reload();
		}
	}

	async function moveToNoColumn(task: Task) {
		await attempt(() => enqueue(() => api.moveTaskToColumn(task, null)), reload);
		await reload();
		attempt(() => workspace.reloadTasks());
	}

	function moveByMenu(task: Task, lane: Lane, delta: number) {
		const list = visible(lane);
		const i = list.findIndex((x) => x.id === task.id);
		const target = i + delta;
		if (i < 0 || target < 0 || target >= list.length) return;
		// "others" excludes the moved card, so the final visible position equals `target`.
		moveTask(task.id, lane.laneKey, target);
	}

	// ---- column operations ------------------------------------------------------------------------------------
	const colOf = (lane: Lane): ProjectColumn => ({ id: lane.id!, projectID: project.id, name: lane.name, color: lane.color, isDone: lane.isDone, position: lane.position, version: lane.version ?? 0 });
	const refreshAfter = async (action: () => Promise<unknown>) => {
		const ok = await attempt(() => enqueue(action), reload);
		await reload();
		return ok;
	};

	let renamingID = $state<string | null>(null);
	let renameText = $state('');
	function startRename(lane: Lane) {
		renamingID = lane.id;
		renameText = lane.name;
	}
	async function finishRename(lane: Lane, save: boolean) {
		const name = renameText.trim();
		renamingID = null;
		if (save && name && name !== lane.name) await refreshAfter(() => api.updateColumn(colOf(lane), { name }));
	}
	const setColor = (lane: Lane, color: string) => refreshAfter(() => api.updateColumn(colOf(lane), { color }));
	const toggleDone = (lane: Lane) => refreshAfter(() => api.updateColumn(colOf(lane), { isDone: !lane.isDone }));
	async function shiftColumn(lane: Lane, delta: number) {
		const keys = realLanes.map((l) => l.id!);
		const to = keys.indexOf(lane.id!) + delta;
		if (to < 0 || to >= keys.length) return;
		await moveColumn(lane.id!, to);
	}
	async function moveColumn(id: string, index: number) {
		const keys = realLanes.map((l) => l.id!);
		const nextKeys = reorderKeys(keys, id, index);
		if (nextKeys === keys) return;
		const byID = new Map(lanes.map((l) => [l.id, l]));
		lanes = [...lanes.filter((l) => !l.id), ...nextKeys.map((k) => byID.get(k)!)];
		const lane = byID.get(id)!;
		await refreshAfter(() => api.updateColumn(colOf(lane), { index }));
	}

	let deleting = $state<Lane | null>(null);
	let deleteOpen = $state(false);
	let moveTo = $state('none');
	function askDelete(lane: Lane) {
		deleting = lane;
		moveTo = realLanes.find((l) => l.id !== lane.id)?.id ?? 'none';
		deleteOpen = true;
	}
	async function confirmDelete() {
		const lane = deleting;
		if (!lane) return;
		deleteOpen = false;
		await refreshAfter(() => api.deleteColumn(colOf(lane), moveTo));
		attempt(() => workspace.reloadTasks());
	}

	let addingColumn = $state(false);
	let columnName = $state('');
	async function addColumn(e: Event) {
		e.preventDefault();
		const name = columnName.trim();
		if (!name) return;
		if (await refreshAfter(() => api.createColumn(project.id, { name }))) {
			columnName = '';
			addingColumn = false;
		}
	}
	let copySource = $state('');
	const statusTemplate = () => refreshAfter(() => api.applyColumnTemplate(project.id, 'status'));
	const copyColumns = () => copySource && refreshAfter(() => api.applyColumnTemplate(project.id, copySource));
	const otherProjects = $derived(workspace.projects.filter((p) => p.id !== project.id));

	// ---- tasks in lanes ---------------------------------------------------------------------------------------
	let addTitles = $state<Record<string, string>>({});
	async function addTask(e: Event, lane: Lane) {
		e.preventDefault();
		const title = (addTitles[lane.laneKey] ?? '').trim();
		if (!title) return;
		const ok = await attempt(async () => {
			await workspace.ensureMeta();
			const out = await createQuickTask(api, parseQuickAdd(title), { projects: workspace.projects, labels: workspace.labels, defaultProjectID: project.id, columnID: lane.id });
			oncreated?.(out.task.id);
		});
		if (ok) {
			addTitles[lane.laneKey] = '';
			await reload();
			attempt(() => workspace.reloadTasks());
		}
	}
	const toggleTask = async (task: Task) => {
		await attempt(() => api.updateTask(task, { status: task.status === 'done' ? 'open' : 'done' }), reload);
		await reload();
		attempt(() => workspace.reloadTasks());
	};
	const setStatus = async (task: Task, status: TaskStatus) => {
		await attempt(() => api.updateTask(task, { status }), reload);
		await reload();
		attempt(() => workspace.reloadTasks());
	};

	// ---- HTML5 drag and drop ----------------------------------------------------------------------------------
	let drag = $state<{ kind: 'task' | 'column'; id: string } | null>(null);
	let taskDrop = $state<{ laneKey: string; index: number } | null>(null);
	let columnDrop = $state<number | null>(null);
	let boardEl = $state<HTMLDivElement | null>(null);

	function startDrag(e: DragEvent, kind: 'task' | 'column', id: string) {
		e.stopPropagation();
		drag = { kind, id };
		if (e.dataTransfer) {
			e.dataTransfer.effectAllowed = 'move';
			e.dataTransfer.setData('text/plain', `${kind}:${id}`);
		}
	}
	const endDrag = () => {
		drag = null;
		taskDrop = null;
		columnDrop = null;
	};
	function overLane(e: DragEvent, lane: Lane, listEl: HTMLElement) {
		if (drag?.kind !== 'task' || !real) return;
		e.preventDefault();
		e.stopPropagation();
		const cards = Array.from(listEl.querySelectorAll<HTMLElement>('[data-card]')).filter((c) => c.dataset.id !== drag!.id);
		let index = 0;
		for (const c of cards) {
			const r = c.getBoundingClientRect();
			if (e.clientY > r.top + r.height / 2) index++;
		}
		if (taskDrop?.laneKey !== lane.laneKey || taskDrop.index !== index) taskDrop = { laneKey: lane.laneKey, index };
	}
	function dropOnLane(e: DragEvent, lane: Lane) {
		if (drag?.kind !== 'task') return;
		e.preventDefault();
		e.stopPropagation();
		const index = taskDrop?.laneKey === lane.laneKey ? taskDrop.index : visible(lane).length;
		const id = drag.id;
		endDrag();
		moveTask(id, lane.laneKey, index);
	}
	/** Scrolls the board sideways while a card or column is dragged near its left or right edge. */
	function edgeScroll(e: DragEvent) {
		if (!boardEl || !drag) return;
		const r = boardEl.getBoundingClientRect();
		const zone = 64;
		if (e.clientX > r.right - zone) boardEl.scrollLeft += 24;
		else if (e.clientX < r.left + zone) boardEl.scrollLeft -= 24;
	}
	function overBoard(e: DragEvent) {
		edgeScroll(e);
		if (drag?.kind !== 'column' || !boardEl) return;
		e.preventDefault();
		const heads = Array.from(boardEl.querySelectorAll<HTMLElement>('[data-lane-real]')).filter((h) => h.dataset.id !== drag!.id);
		let index = 0;
		for (const h of heads) {
			const r = h.getBoundingClientRect();
			if (e.clientX > r.left + r.width / 2) index++;
		}
		columnDrop = index;
	}
	function dropOnBoard(e: DragEvent) {
		if (drag?.kind !== 'column') return;
		e.preventDefault();
		const index = columnDrop ?? 0;
		const id = drag.id;
		endDrag();
		moveColumn(id, index);
	}
	const columnIndicatorBefore = (lane: Lane) => {
		if (drag?.kind !== 'column' || columnDrop === null || !lane.id) return false;
		const others = realLanes.filter((l) => l.id !== drag!.id);
		return others[columnDrop]?.id === lane.id;
	};
	const columnIndicatorEnd = () => drag?.kind === 'column' && columnDrop !== null && columnDrop >= realLanes.filter((l) => l.id !== drag!.id).length;
	const cardIndicatorBefore = (lane: Lane, task: Task) => {
		if (drag?.kind !== 'task' || taskDrop?.laneKey !== lane.laneKey) return false;
		const others = visible(lane).filter((x) => x.id !== drag!.id);
		return others[taskDrop.index]?.id === task.id;
	};
	const cardIndicatorEnd = (lane: Lane) =>
		drag?.kind === 'task' && taskDrop?.laneKey === lane.laneKey && taskDrop.index >= visible(lane).filter((x) => x.id !== drag!.id).length;

	/** Done counts as full; otherwise what the server derived (criteria, subtasks, agent), nothing when it knows nothing. */
	const percentOfTask = (task: Task) => {
		if (task.status === 'done') return 100;
		const progress = cards[task.id]?.progress;
		return progress && progress.source !== 'none' ? Math.round(progress.percent) : 0;
	};
	const questionOf = (task: Task) => answerableQuestion(task, cards[task.id]?.questions ?? [], auth.user?.id, roleOf(project));
	const inReview = (task: Task) => task.status === 'in_review' || (task.status !== 'done' && !!cards[task.id]?.pendingReview);
	const toneOf = (lane: Lane) => (lane.isDone ? 'muted' : visible(lane).some((x) => x.status === 'in_progress') ? 'signal' : 'ink');
	const dueTone = (iso: string, done: boolean) => {
		if (isOverdue(iso, done)) return 'text-destructive';
		const d = new Date(iso);
		const now = new Date();
		return d.toDateString() === now.toDateString() ? 'text-success' : 'text-muted-foreground';
	};
</script>

{#snippet card(lane: Lane, task: Task)}
	{@const pl = planningOf(task)}
	{@const labels = labelsByTask[task.id] ?? []}
	{#if cardIndicatorBefore(lane, task)}<div class="bg-ui-accent -mt-1 mb-1 h-0.5 rounded-full" aria-hidden="true"></div>{/if}
	{@const percent = percentOfTask(task)}
	{@const question = questionOf(task)}
	<Card
		lifts
		hatched={inReview(task)}
		signal={!!question}
		class={['group/card relative rounded-2xl p-2.5 text-sm', drag?.id === task.id && 'opacity-40']}
		data-card
		data-id={task.id}
		data-review={inReview(task) ? '' : undefined}
		data-testid="board-card"
		{@attach prefetchTask(task.id)}
		draggable={real && canEdit}
		ondragstart={(e: DragEvent) => startDrag(e, 'task', task.id)}
		ondragend={endDrag}
	>
		<div class="flex items-start gap-2">
			<CheckToggle
				class="mt-0.5"
				checked={task.status === 'done'}
				priority={pl?.priority ?? 0}
				aria-label={task.status === 'done' ? t('tasks.reopen') : t('tasks.done')}
				data-testid="board-card-check"
				disabled={!canEdit}
				title={needEdit}
				onclick={() => toggleTask(task)}
			/>
			<div class="min-w-0 flex-1 pr-4">
				<Button variant="ghost" class={['block h-auto w-full rounded-md border-0 p-0 text-left text-sm whitespace-normal break-words hyphens-auto hover:bg-transparent', task.status === 'done' && 'text-muted-foreground font-medium']} onclick={() => onopen(task, visible(lane))}>{task.title}</Button>
			</div>
		</div>
		{#if task.description.trim()}
			<p class="text-muted-foreground mt-0.5 line-clamp-2 text-[13px] break-words">{snippet(task.description, 120)}</p>
		{/if}
		{#if pl?.dueAt || percent > 0}
			<div class="mt-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5">
				{#if pl?.dueAt}
					{@const due = cardDate(pl.dueAt)}
					{@const comma = due.lastIndexOf(', ')}
					{@const cut = comma < 0 ? due.length : comma + 1}
					<!-- Day and time may break apart: the narrow card holds them, beside the ticks they always stack. -->
					<Badge variant="chip" class={['max-w-full whitespace-normal', dueTone(pl.dueAt, task.status === 'done')]} title={formatWhen(pl.dueAt)} data-testid="card-due">
						<!-- Never by colour alone: overdue has its own sign and word. -->
						{#if isOverdue(pl.dueAt, task.status === 'done')}<TriangleAlert aria-hidden="true" />{/if}
						<span class="min-w-0">
							{#if isOverdue(pl.dueAt, task.status === 'done')}{t('planning.overdue')} ·{/if}
							<span class={['whitespace-nowrap', percent > 0 && 'block']}>{due.slice(0, cut)}</span>
							<span class={['whitespace-nowrap', percent > 0 && 'block']}>{due.slice(cut).trim()}</span>
						</span>
					</Badge>
				{/if}
				{#if percent > 0}
					<Ticks {percent} class="min-w-14 flex-1 justify-end" marks={question ? { [Math.min(filledDots(percent, 12), 11)]: 'signal' } : {}} aria-label={t('board.progress', { percent })} data-testid="card-progress" />
				{/if}
			</div>
		{/if}
		<div class="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs empty:hidden">
			<IdChip id={task.id} subtle testid="board-card-id" />
			<AssigneeChip {task} />
			<ViaMark via={task.createdVia} name={task.createdViaName} />
			{#if pl?.hasRecurrence}<Repeat class="text-muted-foreground size-3.5" aria-label={t('planning.chip.recurrence')} />{/if}
			{#each uniqueKeys(labels, (x) => x) as { item: l, key } (key)}
				<Badge class="max-w-full font-sans font-normal whitespace-normal [overflow-wrap:anywhere]" data-testid="card-label"><Tag class="shrink-0" aria-hidden="true" /><span class="min-w-0">{l}</span></Badge>
			{/each}
		</div>
		{#if question}
			<div class="mt-2 flex flex-col gap-2" data-testid="card-question">
				<p class="text-muted-foreground line-clamp-3 text-[13px] break-words">{question.prompt}</p>
				<Button class="mb-1 h-auto min-h-9 w-full py-1.5 whitespace-normal" onclick={() => cardDetail.open({ type: 'question', id: question.id })}>{t('board.answerQuestion')}</Button>
			</div>
		{/if}
		<TaskMenu
			{task}
			{canEdit}
			{needEdit}
			onopen={() => onopen(task, visible(lane))}
			onstatus={real ? undefined : (s) => setStatus(task, s)}
			class="hit-area text-muted-foreground hover:bg-accent absolute top-2 right-1.5 inline-flex size-6 items-center justify-center rounded-md opacity-0 group-hover/card:opacity-100 group-focus-within/card:opacity-100 focus-visible:opacity-100 aria-expanded:opacity-100 [@media(hover:none)]:opacity-100"
		>
			{#snippet extra(close)}
				{#if real}
					<MenuItem disabled={!canEdit} title={needEdit} onclick={() => { close(); moveByMenu(task, lane, -1); }}>{t('board.moveUp')}</MenuItem>
					<MenuItem disabled={!canEdit} title={needEdit} onclick={() => { close(); moveByMenu(task, lane, 1); }}>{t('board.moveDown')}</MenuItem>
					<p class="text-muted-foreground px-2.5 pt-2 pb-1 text-xs font-semibold" id="move-{task.id}">{t('board.moveTo')}</p>
					<div role="group" aria-labelledby="move-{task.id}">
						{#each lanes.filter((l) => l.laneKey !== lane.laneKey) as target (target.laneKey)}
							<MenuItem disabled={!canEdit} title={needEdit} onclick={() => { close(); moveTask(task.id, target.laneKey, visible(target).filter((x) => x.id !== task.id).length); }}>{laneTitle(target)}</MenuItem>
						{/each}
						{#if lane.id && !lanes.some((l) => l.laneKey === 'none')}
							<MenuItem onclick={() => { close(); moveToNoColumn(task); }}>{t('board.noColumn')}</MenuItem>
						{/if}
					</div>
				{/if}
			{/snippet}
		</TaskMenu>
		<div class="mt-1"><TaskTimes created={task.createdAt} updated={task.updatedAt} /></div>
	</Card>
{/snippet}

{#if !real}
	<Card class="mb-4 flex max-w-3xl flex-col gap-2 p-3 text-sm" data-testid="board-status-hint">
		<p class="font-medium">{t('board.statusMode.title')}</p>
		<p class="text-muted-foreground">{t('board.statusMode.hint')}</p>
		<div class="flex flex-wrap items-center gap-2">
			<Button size="sm" onclick={statusTemplate} data-testid="template-status">{t('board.template.status')}</Button>
			{#if otherProjects.length > 0}
				<Select bind:value={copySource} aria-label={t('board.template.copyFrom')} class="max-w-56 [&_select]:h-8 [&_select]:text-xs">
					<option value="">{t('board.template.copyFrom')}</option>
					{#each otherProjects as p (p.id)}<option value={p.id}>{p.name}</option>{/each}
				</Select>
				<Button size="sm" variant="outline" disabled={!copySource} onclick={copyColumns}>{t('board.template.copy')}</Button>
			{/if}
		</div>
	</Card>
{/if}

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
	bind:this={boardEl}
	class="-mx-4 flex snap-x snap-mandatory items-stretch gap-3 overflow-x-auto px-4 pt-1 pb-6 menu:-mx-8 menu:snap-none menu:gap-3 menu:px-4 xl:px-8"
	data-testid="board"
	data-mode={board.mode}
	ondragover={overBoard}
	ondrop={dropOnBoard}
>
	{#each lanes as lane (lane.laneKey)}
		{#if columnIndicatorBefore(lane)}<div class="bg-ui-accent h-40 w-0.5 shrink-0 self-stretch rounded-full" aria-hidden="true"></div>{/if}
		<section
			class="surface-module flex min-h-[55vh] w-[82vw] max-w-80 shrink-0 snap-start flex-col gap-2.5 rounded-[20px] p-2 menu:w-80 menu:min-w-40 menu:shrink"
			aria-label={laneTitle(lane)}
			data-testid="board-lane"
			data-name={laneTitle(lane)}
			data-lane-real={lane.id ? '' : undefined}
			data-id={lane.id ?? lane.laneKey}
			ondragover={(e) => overLane(e, lane, e.currentTarget.querySelector('[data-cards]') as HTMLElement)}
			ondrop={(e) => dropOnLane(e, lane)}
		>
			<CountScreen
				class={['group/head relative', lane.id && real && 'cursor-grab']}
				count={visible(lane).length}
				tone={toneOf(lane)}
				data-testid="lane-screen"
				draggable={!!lane.id && real && canEdit && renamingID !== lane.id}
				ondragstart={(e: DragEvent) => lane.id && startDrag(e, 'column', lane.id)}
				ondragend={endDrag}
			>
				{#snippet title()}
					{#if lane.id && real}<GripVertical class="text-screen-ink-2 absolute left-0 size-3.5 opacity-0 group-hover/head:opacity-100 [@media(hover:none)]:hidden" aria-hidden="true" />{/if}
					{#if lane.color}<span class="size-2.5 shrink-0 rounded-full" style:background={lane.color} aria-hidden="true"></span>{/if}
					{#if renamingID === lane.id && lane.id}
						<Input
							class="text-foreground h-7 min-w-0 flex-1 rounded-md px-2 font-semibold"
							aria-label={t('board.renameColumn')}
							bind:value={renameText}
							autofocus
							onkeydown={(e) => {
								if (e.key === 'Enter') finishRename(lane, true);
								else if (e.key === 'Escape') finishRename(lane, false);
							}}
							onblur={() => finishRename(lane, true)}
						/>
					{:else}
						<h3 class="min-w-0 flex-1 truncate" data-testid="lane-title">{laneTitle(lane)}</h3>
					{/if}
				{/snippet}
				{#snippet actions()}
					{#if lane.id && real}
						<Popover
							label={t('board.columnMenu', { name: lane.name })}
							align="end"
							class="hit-area relative text-screen-ink-2 hover:text-screen-ink inline-flex size-7 shrink-0 items-center justify-center rounded-md"
						>
							{#snippet trigger()}<Ellipsis class="size-4" aria-hidden="true" />{/snippet}
							{#snippet children(close)}
								<MenuItem onclick={() => { close(); startRename(lane); }}>{t('common.rename')}</MenuItem>
								<MenuItem onclick={() => { close(); toggleDone(lane); }}>
									{lane.isDone ? t('board.unsetDone') : t('board.setDone')}
								</MenuItem>
								<MenuItem onclick={() => { close(); shiftColumn(lane, -1); }} disabled={realLanes[0]?.id === lane.id}>{t('board.moveLeft')}</MenuItem>
								<MenuItem onclick={() => { close(); shiftColumn(lane, 1); }} disabled={realLanes[realLanes.length - 1]?.id === lane.id}>{t('board.moveRight')}</MenuItem>
								<p class="text-muted-foreground px-2.5 pt-2 pb-1 text-xs font-semibold">{t('board.color')}</p>
								<div class="flex flex-wrap items-center gap-1.5 px-2.5 pb-2" role="group" aria-label={t('board.color')}>
									{#each PROJECT_COLORS as c (c)}
										<Swatch class="size-6" color={c} selected={lane.color === c} aria-label={t('board.colorOption', { hex: c })} onclick={() => { close(); setColor(lane, c); }} />
									{/each}
									<Button variant="ghost" size="xs" onclick={() => { close(); setColor(lane, ''); }}>{t('board.colorNone')}</Button>
								</div>
								<MenuItem danger onclick={() => { close(); askDelete(lane); }}>{t('board.deleteColumn')}</MenuItem>
							{/snippet}
						</Popover>
					{/if}
				{/snippet}
			</CountScreen>

			<div class="flex min-h-12 flex-col gap-2" data-cards>
				{#each firstOf(visible(lane), limitOf(lane), added) as task (task.id)}
					<div animate:flip={{ duration: motionMs(200) }} in:fade={{ duration: motionMs(200) }} data-testid="board-card-motion">{@render card(lane, task)}</div>
				{/each}
				{#if cardIndicatorEnd(lane)}<div class="bg-ui-accent h-0.5 rounded-full" aria-hidden="true"></div>{/if}
				{#if visible(lane).length > limitOf(lane)}
					<!-- Finished cards only on request; open ones follow while scrolling. -->
					{#key limitOf(lane)}
						<div class="flex justify-center" {@attach lane.isDone ? undefined : nearEnd(() => showMore(lane))}>
							<Button variant="ghost" size="sm" onclick={() => showMore(lane)} data-testid="lane-more">{t('common.more')}</Button>
						</div>
					{/key}
				{/if}
				{#if visible(lane).length === 0 && !drag}<p class="text-muted-foreground px-1 text-xs">{t('board.empty')}</p>{/if}
			</div>

			{#if laneAdd(lane)}
				<form class="flex items-center gap-1.5" onsubmit={(e) => addTask(e, lane)}>
					<Plus class="text-muted-foreground ml-1 size-4 shrink-0" aria-hidden="true" />
					<Input
						flat
						class="h-8 min-w-0 flex-1 rounded-md px-1 text-ellipsis"
						placeholder={t('board.addTaskShort')}
						aria-label={t('board.addTaskIn', { name: laneTitle(lane) })}
						disabled={!canEdit}
						title={needEdit}
						value={addTitles[lane.laneKey] ?? ''}
						oninput={(e) => (addTitles[lane.laneKey] = e.currentTarget.value)}
					/>
				</form>
			{/if}
		</section>
	{/each}
	{#if columnIndicatorEnd()}<div class="bg-ui-accent h-40 w-0.5 shrink-0 self-stretch rounded-full" aria-hidden="true"></div>{/if}

	<div class="flex w-[82vw] max-w-72 shrink-0 snap-start flex-col gap-2 menu:w-44 menu:min-w-9 menu:shrink menu:overflow-hidden" data-testid="board-add-column">
		{#if addingColumn}
			<form class="flex flex-col gap-2" onsubmit={addColumn}>
				<Input data-autofocus bind:value={columnName} placeholder={t('board.columnName')} aria-label={t('board.columnName')} />
				<div class="flex gap-1.5">
					<Button type="submit" size="sm" disabled={!columnName.trim()}>{t('board.addColumnSubmit')}</Button>
					<Button type="button" size="sm" variant="ghost" onclick={() => { addingColumn = false; columnName = ''; }}>{t('common.cancel')}</Button>
				</div>
			</form>
		{:else}
			<Button
				variant="ghost"
				class="text-muted-foreground h-9 w-9 rounded-lg px-0 font-normal 2xl:w-auto 2xl:justify-start 2xl:px-2.5"
				data-testid="add-column"
				disabled={!canEdit}
				title={needEdit ?? t('board.addColumn')}
				aria-label={t('board.addColumn')}
				onclick={() => (addingColumn = true)}
			>
				<Plus class="shrink-0" aria-hidden="true" /><span class="hidden truncate 2xl:inline">{t('board.addColumn')}</span>
			</Button>
		{/if}
	</div>
</div>

<Dialog bind:open={deleteOpen} title={t('board.deleteColumn')} testid="delete-column-dialog">
	{#if deleting}
		<div class="flex flex-col gap-3 text-sm">
			<p>{t('board.deleteConfirm', { name: deleting.name, count: deleting.tasks.length })}</p>
			<label class="flex flex-col gap-1 text-xs font-medium">
				{t('board.deleteMoveTo')}
				<Select bind:value={moveTo}>
					{#each realLanes.filter((l) => l.id !== deleting?.id) as l (l.id)}<option value={l.id}>{l.name}</option>{/each}
					<option value="none">{t('board.noColumn')}</option>
				</Select>
			</label>
			<div class="flex justify-end gap-2">
				<Button variant="ghost" onclick={() => (deleteOpen = false)}>{t('common.cancel')}</Button>
				<Button variant="destructive" onclick={confirmDelete}>{t('common.delete')}</Button>
			</div>
		</div>
	{/if}
</Dialog>

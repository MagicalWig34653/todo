<script lang="ts">
	import { ModeTag, ZergFacts, ZergSurface } from '#lib/components/ui/task-mode/index.js';
	import { contextMenu, type Point } from '#lib/contextMenu.js';
	import { LockNote } from '#lib/components/ui/lock-note/index.js';
	import { needSentence } from '#lib/lockSentences.js';
	import { prefetchTask } from '#lib/cardData.js';
	import { withoutHandled } from '#lib/handled.js';
	import { firstOf, nearEnd, LANE_PAGE } from '#lib/longList.js';
	import { uniqueKeys } from '#lib/keys.js';
	import { tick } from 'svelte';
	import { hiddenInColumn } from '#lib/projectLoad.js';
	import { fade } from 'svelte/transition';
	import { flip } from 'svelte/animate';
	import { motionMs } from '#lib/settle.svelte.js';
	import { api, type BoardResponse, type CommandCard, type ProjectColumn, type Project, type Task } from '#lib/api.js';
	import { answerableQuestion, applyMove, cardDate, PROJECT_COLORS, reorderKeys, toLanes, type Lane } from '#lib/boardLogic.js';
	import { t, type MessageKey } from '#lib/i18n/index.js';
	import { attempt } from '#lib/notice.svelte.js';
	import { formatWhen, isOverdue, STATUSES } from '#lib/planning.js';
	import { filledDots } from '#lib/dotMeter.js';
	import { workspace } from '#lib/workspace.svelte.js';
	import { ui } from '#lib/ui.svelte.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Select } from '#lib/components/ui/select/index.js';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import { Card, CardQuestion, DropSlot } from '#lib/components/ui/card/index.js';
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
	import { instant } from '#lib/instant.svelte.js';
	import { addCard, unsentCard } from '#lib/pendingCards.js';
	import { changeTask, placeTask, toggleTask } from '#lib/taskChanges.js';
	import PendingCards from './PendingCards.svelte';
	import UnsentText from './UnsentText.svelte';
	import Popover from './app/Popover.svelte';
	import TaskMenu from './TaskMenu.svelte';
	import AssigneeChip from './AssigneeChip.svelte';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
	import ArrowDown from '@lucide/svelte/icons/arrow-down';
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import ArrowRight from '@lucide/svelte/icons/arrow-right';
	import ArrowUp from '@lucide/svelte/icons/arrow-up';
	import Check from '@lucide/svelte/icons/check';
	import Ellipsis from '@lucide/svelte/icons/ellipsis';
	import Pencil from '@lucide/svelte/icons/pencil';
	import Trash2 from '@lucide/svelte/icons/trash-2';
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
		/** Fetches the finished cards the server left out. */
		loadAll: () => Promise<void>;
		/** Progress, questions and reviews per task (command center); empty until it has loaded. */
		cards?: Record<string, CommandCard>;
		onopen: (task: Task, siblings?: Task[]) => void;
	}
	let { project, board, tasks, labelsByTask, showDone, onlyMine = false, added, oncreated, reload, loadAll, onopen, cards = {} }: Props = $props();
	const canEdit = $derived(can(roleOf(project), 'addTask'));
	const needEdit = $derived(canEdit ? undefined : needSentence(project, 'edit'));

	const orderKey = $derived(`lanes:${project.id}`);
	const lanes = $derived(instant.show(orderKey, toLanes(board)));
	const behind = () => [reload, workspace.refreshTasks];

	const real = $derived(board.mode === 'columns');
	const realLanes = $derived(lanes.filter((l) => l.id));
	const planningOf = (task: Task) => tasks.find((x) => x.id === task.id)?.planning ?? task.planning;
	const visible = (lane: Lane) => {
		const open = showDone ? lane.tasks : lane.tasks.filter((x) => x.status !== 'done');
		return onlyMine ? mineOnly(open, auth.user?.id, added) : open;
	};
	/** Cards drawn per lane so far (`longList`). */
	let limits = $state<Record<string, number>>({});
	/** Finished cards of the lane the server left out, when finished ones are shown at all. */
	const moreDone = (lane: Lane) => (showDone && !onlyMine ? hiddenInColumn(lane) : 0);
	const limitOf = (lane: Lane) => limits[lane.laneKey] ?? LANE_PAGE;
	const showMore = (lane: Lane) => (limits[lane.laneKey] = limitOf(lane) + LANE_PAGE);
	const laneTitle = (lane: Lane) => (lane.laneKey === 'none' ? t('board.noColumn') : lane.name);
	const laneAdd = (lane: Lane) => real || lane.key === 'open';

	// ---- moving tasks -----------------------------------------------------------------------------------------
	/** `visibleIndex` counts the visible cards of the target lane without the moved card; it is mapped to the full lane here. */
	function moveTask(task: Task, toKey: string, visibleIndex: number) {
		const to = lanes.find((l) => l.laneKey === toKey);
		if (!to || !real) return;
		const others = to.tasks.filter((x) => x.id !== task.id);
		// The card it goes in front of; none = at the end.
		const anchor = visible(to).filter((x) => x.id !== task.id)[visibleIndex]?.id;
		const before = (cards: Task[]) => {
			const i = cards.filter((x) => x.id !== task.id).findIndex((x) => x.id === anchor);
			return i < 0 ? undefined : i;
		};
		const index = before(others);
		if (applyMove(lanes, task.id, toKey, index ?? others.length) === lanes) return;
		const partial = hiddenInColumn(to) > 0;
		void placeTask(
			task,
			{
				column: to.id ? to : null,
				also: [{ key: orderKey, patch: (shown: Lane[]) => applyMove(shown, task.id, toKey, before(shown.find((l) => l.laneKey === toKey)?.tasks ?? []) ?? Infinity) as never }],
				index: async () => {
					if (anchor === undefined || !partial) return index;
					// The position counts every card of the column, also the finished ones that are not here.
					const full = toLanes(await api.projectBoard(project.id));
					return before(full.find((l) => l.laneKey === toKey)?.tasks ?? []);
				}
			},
			behind()
		);
	}
	const moveToNoColumn = (task: Task) => void placeTask(task, { column: null }, behind());

	function moveByMenu(task: Task, lane: Lane, delta: number) {
		const list = visible(lane);
		const i = list.findIndex((x) => x.id === task.id);
		const target = i + delta;
		if (i < 0 || target < 0 || target >= list.length) return;
		// "others" excludes the moved card, so the final visible position equals `target`.
		moveTask(task, lane.laneKey, target);
	}

	// ---- column operations ------------------------------------------------------------------------------------
	const colOf = (lane: Lane): ProjectColumn => ({ id: lane.id!, projectID: project.id, name: lane.name, color: lane.color, isDone: lane.isDone, position: lane.position, version: Math.max(versions.get(lane.id!) ?? 0, lane.version ?? 0) });
	/** Newest version the server gave out per column, so the second tap on one does not send the first one's. */
	const versions = new Map<string, number>();
	const changeColumn = (lane: Lane, changes: { name?: string; color?: string; isDone?: boolean; index?: number }, patch: (shown: Lane[]) => Lane[]) =>
		void instant.run<Lane[], void>(orderKey, {
			what: lane.name,
			patch,
			send: async () => {
				const saved = await api.updateColumn(colOf(lane), changes);
				versions.set(saved.id, saved.version);
			},
			refresh: [reload]
		});
	const editColumn = (lane: Lane, changes: { name?: string; color?: string; isDone?: boolean }) =>
		changeColumn(lane, changes, (shown) => shown.map((l) => (l.id === lane.id ? { ...l, ...changes } : l)));
	/** Making and deleting columns waits for the server (the key shows it), not for the board. */
	let columnBusy = $state(false);
	async function columnWrite(action: () => Promise<unknown>) {
		if (columnBusy) return false;
		columnBusy = true;
		const ok = await attempt(action, reload);
		columnBusy = false;
		instant.refresh([reload]);
		return ok;
	}

	let renamingID = $state<string | null>(null);
	let renameText = $state('');
	function startRename(lane: Lane) {
		renamingID = lane.id;
		renameText = lane.name;
	}
	function finishRename(lane: Lane, save: boolean) {
		// Enter closes the field, and closing it blurs it: only the first of the two counts.
		if (renamingID !== lane.id) return;
		const name = renameText.trim();
		renamingID = null;
		if (save && name && name !== lane.name) editColumn(lane, { name });
	}
	const setColor = (lane: Lane, color: string) => editColumn(lane, { color });
	const toggleDone = (lane: Lane) => editColumn(lane, { isDone: !lane.isDone });
	function shiftColumn(lane: Lane, delta: number) {
		const keys = realLanes.map((l) => l.id!);
		const to = keys.indexOf(lane.id!) + delta;
		if (to < 0 || to >= keys.length) return;
		moveColumn(lane.id!, to);
	}
	function moveColumn(id: string, index: number) {
		const keys = realLanes.map((l) => l.id!);
		if (reorderKeys(keys, id, index) === keys) return;
		changeColumn(lanes.find((l) => l.id === id)!, { index }, (shown) => {
			const byID = new Map(shown.map((l) => [l.id, l]));
			return [...shown.filter((l) => !l.id), ...reorderKeys(shown.flatMap((l) => l.id ?? []), id, index).map((k) => byID.get(k)!)];
		});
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
		await columnWrite(() => api.deleteColumn(colOf(lane), moveTo));
		deleteOpen = false;
		instant.refresh([workspace.refreshTasks]);
	}

	let addingColumn = $state(false);
	let columnName = $state('');
	let columnForm = $state<HTMLFormElement | null>(null);
	/** "Spalte hinzufügen" sits in the project menu; the form opens as a new column at the end of the board. */
	export async function addColumnHere() {
		addingColumn = true;
		await tick();
		columnForm?.scrollIntoView({ inline: 'end', block: 'nearest' });
		columnForm?.querySelector('input')?.focus();
	}
	async function addColumn(e: Event) {
		e.preventDefault();
		const name = columnName.trim();
		if (!name) return;
		if (await columnWrite(() => api.createColumn(project.id, { name }))) {
			columnName = '';
			addingColumn = false;
		}
	}
	let copySource = $state('');
	const statusTemplate = () => columnWrite(() => api.applyColumnTemplate(project.id, 'status'));
	const copyColumns = () => copySource && columnWrite(() => api.applyColumnTemplate(project.id, copySource));
	const otherProjects = $derived(workspace.projects.filter((p) => p.id !== project.id));

	// ---- tasks in lanes ---------------------------------------------------------------------------------------
	let addTitles = $state<Record<string, string>>({});
	/** Touch screens have no hover: there the quick-add line of a column comes from its menu. */
	let addingIn = $state<string | null>(null);
	async function addHere(lane: Lane) {
		addingIn = lane.laneKey;
		await tick();
		boardEl?.querySelector<HTMLInputElement>(`[data-add="${CSS.escape(lane.laneKey)}"]`)?.focus();
	}
	function addTask(e: Event, lane: Lane) {
		e.preventDefault();
		const title = (addTitles[lane.laneKey] ?? '').trim();
		if (!title) return;
		addTitles[lane.laneKey] = '';
		void addCard(project.id, lane.laneKey, lane.id, title, reload, oncreated);
	}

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
		const task = lanes.flatMap((l) => l.tasks).find((x) => x.id === drag!.id);
		endDrag();
		if (task) moveTask(task, lane.laneKey, index);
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
	const questionOf = (task: Task) => answerableQuestion(task, withoutHandled(cards[task.id]?.questions ?? []), auth.user?.id, roleOf(project));
	const inReview = (task: Task) => task.status === 'in_review' || (task.status !== 'done' && !!cards[task.id]?.pendingReview);
	const toneOf = (lane: Lane) => (lane.isDone ? 'muted' : visible(lane).some((x) => x.status === 'in_progress') ? 'signal' : 'ink');

	// ---- a card as one surface ----------------------------------------------------------------------------------
	/** Card whose menu is open: from its key, a right click or a long press. */
	let menuFor = $state<string | null>(null);
	let menuAt = $state<Point | null>(null);
	let pressTimer: ReturnType<typeof setTimeout> | null = null;
	/** The click that ends a long press must not open the card behind its menu. */
	let pressed = false;
	function pressStart(e: PointerEvent, task: Task) {
		pressed = false;
		if (e.pointerType !== 'touch') return;
		pressTimer = setTimeout(() => {
			pressed = true;
			menuFor = task.id;
		}, 550);
	}
	function pressEnd() {
		if (pressTimer) clearTimeout(pressTimer);
		pressTimer = null;
	}
	function openCard(e: MouseEvent, task: Task, lane: Lane) {
		if (pressed) return void (pressed = false);
		// The keys on the card do their own thing; its title is the key that opens it.
		if ((e.target as Element).closest('button, a, input')?.hasAttribute('data-title') === false) return;
		onopen(task, visible(lane));
	}
</script>

{#snippet card(lane: Lane, task: Task)}
	{@const pl = planningOf(task)}
	{@const labels = labelsByTask[task.id] ?? []}
	{@const done = task.status === 'done'}
	{@const late = isOverdue(pl?.dueAt, done)}
	{@const percent = percentOfTask(task)}
	{@const question = questionOf(task)}
	{@const steps = ui.wide ? 12 : 8}
	{#if cardIndicatorBefore(lane, task)}<DropSlot line class="-mt-1 mb-1" />{/if}
	<Card
		lifts
		hatched={inReview(task)}
		signal={!!question}
		{late}
		{done}
		dragging={drag?.id === task.id}
		class={['group/card relative flex cursor-pointer flex-col gap-[9px] px-3.5 py-[13px] menu:max-[85rem]:px-3', task.mode === 'zerg' && 'isolate']}
		data-card
		data-mode={task.mode}
		data-zerg={task.mode === 'zerg' ? '' : undefined}
		data-id={task.id}
		data-review={inReview(task) ? '' : undefined}
		data-late={late ? '' : undefined}
		data-testid="board-card"
		{@attach prefetchTask(task.id)}
		draggable={real && canEdit}
		ondragstart={(e: DragEvent) => { pressEnd(); startDrag(e, 'task', task.id); }}
		ondragend={endDrag}
	>
		{#if task.mode === 'zerg'}<ZergSurface />{/if}
		<Button variant="ghost" data-title class={['block h-auto w-full rounded-md border-0 p-0 text-left text-[0.9375rem] leading-[1.35] font-semibold whitespace-normal [overflow-wrap:anywhere] hyphens-auto hover:bg-transparent', task.mode === 'zerg' && 'text-base font-bold']}>{task.title}</Button>
		{#if task.mode}<div class="flex"><ModeTag mode={task.mode} /></div>{/if}
		{#if task.mode === 'zerg'}
			<ZergSurface strip />
			<ZergFacts agents={task.zerg?.agents} quotaPercent={task.zerg?.quotaPercent} />
		{/if}
		{#if pl?.dueAt || percent > 0 || task.assigneeID || pl?.hasRecurrence}
			<div class="flex flex-wrap items-center justify-between gap-x-1.5 gap-y-1.5">
				<span class="flex min-w-0 items-center gap-1.5 empty:hidden">
					{#if pl?.dueAt}
						<!-- Never by colour alone: too late has its own sign and word. -->
						<Badge variant="chip" class={late ? 'text-destructive' : ''} title={formatWhen(pl.dueAt)} data-testid="card-due">
							{#if late}<TriangleAlert aria-hidden="true" /><span class="sr-only">{t('planning.overdue')}: </span>{/if}{cardDate(pl.dueAt)}
						</Badge>
					{/if}
					{#if pl?.hasRecurrence}<Repeat class="text-text-2 size-3.5" aria-label={t('planning.chip.recurrence')} />{/if}
					<AssigneeChip {task} />
				</span>
				{#if percent > 0}
					<Ticks {percent} count={steps} marks={question ? { [Math.min(filledDots(percent, steps), steps - 1)]: 'signal' } : {}} aria-label={t('board.progress', { percent })} data-testid="card-progress" />
				{/if}
			</div>
		{/if}
		{#if labels.length > 0}
			<div class="flex flex-wrap gap-1.5">
				{#each uniqueKeys(labels, (x) => x) as { item: l, key } (key)}
					<Badge class="max-w-full font-sans font-normal whitespace-normal [overflow-wrap:anywhere]" data-testid="card-label"><Tag class="shrink-0" aria-hidden="true" /><span class="min-w-0">{l}</span></Badge>
				{/each}
			</div>
		{/if}
		{#if question}
			<CardQuestion alarm={question.alarm} prompt={question.prompt} compact={!ui.wide} onanswer={() => cardDetail.open({ type: 'question', id: question.id })} />
		{/if}
		<!-- Quiet until the pointer or the keyboard is on the card; touch screens open the menu with a long press. -->
		<div class="bg-well absolute top-2 right-2 flex items-center gap-1 rounded-lg p-0.5 opacity-0 group-focus-within/card:opacity-100 group-hover/card:opacity-100 has-aria-expanded:opacity-100 [@media(hover:none)]:pointer-events-none [@media(hover:none)]:opacity-0!">
			<CheckToggle
				class="m-1"
				checked={done}
				priority={pl?.priority ?? 0}
				aria-label={done ? t('tasks.reopen') : t('tasks.done')}
				data-testid="board-card-check"
				disabled={!canEdit}
				title={needEdit}
				onclick={() => void toggleTask(task, behind())}
			/>
			<TaskMenu
				{task}
				bind:open={() => menuFor === task.id, (open) => (menuFor = open ? task.id : null)}
				bind:at={() => (menuFor === task.id ? menuAt : null), (at) => { if (menuFor === task.id) menuAt = at; }}
				{canEdit}
				{needEdit}
				onopen={() => onopen(task, visible(lane))}
				onstatus={real ? undefined : (status) => void changeTask(task, { status }, behind())}
				class="hit-area text-text-2 hover:bg-accent hover:text-foreground relative inline-flex size-6 items-center justify-center rounded-md"
			>
				{#snippet extra(close)}
					{#if real}
						<div class="[@media(hover:hover)]:hidden">
							<MenuItem testid="task-menu-done" disabled={!canEdit} title={needEdit} onclick={() => { close(); void toggleTask(task, behind()); }}><Check class="size-4" aria-hidden="true" />{done ? t('tasks.reopen') : t('tasks.done')}</MenuItem>
						</div>
						{#if needEdit}<LockNote class="px-2.5 py-1.5" sentence={needEdit} testid="card-menu-lock" />{/if}
						<MenuItem disabled={!canEdit} title={needEdit} onclick={() => { close(); moveByMenu(task, lane, -1); }}><ArrowUp class="size-4" aria-hidden="true" />{t('board.moveUp')}</MenuItem>
						<MenuItem disabled={!canEdit} title={needEdit} onclick={() => { close(); moveByMenu(task, lane, 1); }}><ArrowDown class="size-4" aria-hidden="true" />{t('board.moveDown')}</MenuItem>
						<p class="text-muted-foreground px-2.5 pt-2 pb-1 text-xs font-semibold" id="move-{task.id}">{t('board.moveTo')}</p>
						<div role="group" aria-labelledby="move-{task.id}">
							{#each lanes.filter((l) => l.laneKey !== lane.laneKey) as target (target.laneKey)}
								<MenuItem disabled={!canEdit} title={needEdit} onclick={() => { close(); moveTask(task, target.laneKey, visible(target).filter((x) => x.id !== task.id).length); }}>{laneTitle(target)}</MenuItem>
							{/each}
							{#if lane.id && !lanes.some((l) => l.laneKey === 'none')}
								<MenuItem onclick={() => { close(); moveToNoColumn(task); }}>{t('board.noColumn')}</MenuItem>
							{/if}
						</div>
					{/if}
				{/snippet}
			</TaskMenu>
		</div>
	</Card>
{/snippet}

{#if !real}
	<Card class="mb-3.5 flex max-w-3xl shrink-0 flex-col gap-2 p-3.5 text-sm" data-testid="board-status-hint">
		<p class="font-medium">{t('board.statusMode.title')}</p>
		<p class="text-muted-foreground">{t('board.statusMode.hint')}</p>
		{#if needEdit}<LockNote sentence={needEdit} testid="template-lock" />{/if}
		<div class="flex flex-wrap items-center gap-2">
			<Button size="sm" disabled={!canEdit} class="h-auto min-h-8 max-w-full whitespace-normal" loading={columnBusy} onclick={statusTemplate} data-testid="template-status">{t('board.template.status')}</Button>
			{#if otherProjects.length > 0}
				<Select bind:value={copySource} aria-label={t('board.template.copyFrom')} class="max-w-56 [&_select]:h-8 [&_select]:text-xs">
					<option value="">{t('board.template.copyFrom')}</option>
					{#each otherProjects as p (p.id)}<option value={p.id}>{p.name}</option>{/each}
				</Select>
				<Button size="sm" variant="outline" disabled={!copySource || !canEdit} loading={columnBusy} onclick={copyColumns}>{t('board.template.copy')}</Button>
			{/if}
		</div>
	</Card>
{/if}

<!-- svelte-ignore a11y_no_static_element_interactions -->
<!-- Two columns side by side on the phone; from the menu breakpoint on all of them, as high as the window. -->
<div
	bind:this={boardEl}
	class="-mx-3.5 flex min-h-0 flex-1 scroll-px-3.5 snap-x snap-mandatory items-stretch gap-3 overflow-x-auto px-3.5 pt-1 pb-6 menu:-mx-5 menu:-mb-[18px] menu:snap-none menu:px-5 menu:pt-0 menu:pb-[18px]"
	data-testid="board"
	data-mode={board.mode}
	ondragover={overBoard}
	ondrop={dropOnBoard}
>
	{#each lanes as lane (lane.laneKey)}
		{#if columnIndicatorBefore(lane)}<div class="bg-foreground h-40 w-0.5 shrink-0 self-stretch rounded-full" aria-hidden="true"></div>{/if}
		<section
			class="group/lane menu:surface-module flex w-[calc(50vw-20px)] shrink-0 snap-start flex-col gap-3 menu:min-h-0 menu:w-auto menu:max-w-96 menu:min-w-48 menu:flex-1 menu:gap-[11px] menu:rounded-[20px] menu:p-2.5 min-[85rem]:p-3"
			aria-label={laneTitle(lane)}
			data-testid="board-lane"
			data-name={laneTitle(lane)}
			data-lane-real={lane.id ? '' : undefined}
			data-id={lane.id ?? lane.laneKey}
			ondragover={(e) => overLane(e, lane, e.currentTarget.querySelector('[data-cards]') as HTMLElement)}
			ondrop={(e) => dropOnLane(e, lane)}
		>
			<CountScreen
				class={['group/head shrink-0', lane.id && real && canEdit && 'cursor-grab']}
				count={visible(lane).length + moreDone(lane)}
				tone={toneOf(lane)}
				data-testid="lane-screen"
				draggable={!!lane.id && real && canEdit && renamingID !== lane.id}
				ondragstart={(e: DragEvent) => lane.id && startDrag(e, 'column', lane.id)}
				ondragend={endDrag}
			>
				{#snippet title()}
					{#if lane.color}<span class="size-2.5 shrink-0 rounded-full" style:background={lane.color} aria-hidden="true"></span>{/if}
					{#if renamingID === lane.id && lane.id}
						<Input
							class="text-foreground h-7 min-w-0 flex-1 rounded-md px-2 font-sans font-semibold"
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
					{#if lane.id && real && renamingID !== lane.id}
						<!-- With a pointer a key in the corner; on touch screens the whole screen opens the menu. -->
						<Popover
							label={t('board.columnMenu', { name: lane.name })}
							align="end"
							testid="column-menu"
							class="text-screen-ink-2 hover:text-screen-ink absolute top-1.5 right-1.5 inline-flex size-8 items-center justify-center rounded-lg opacity-0 group-hover/head:opacity-100 focus-visible:opacity-100 aria-expanded:opacity-100 [@media(hover:none)]:inset-0 [@media(hover:none)]:size-full [@media(hover:none)]:items-start [@media(hover:none)]:justify-end [@media(hover:none)]:rounded-[inherit] [@media(hover:none)]:p-3"
						>
							{#snippet trigger()}<Ellipsis class="size-4" aria-hidden="true" />{/snippet}
							{#snippet children(close)}
								<div class="[@media(hover:hover)]:hidden">
									<MenuItem testid="column-add-task" disabled={!canEdit} title={needEdit} onclick={() => { close(); void addHere(lane); }}><Plus class="size-4" aria-hidden="true" />{t('board.addTask')}</MenuItem>
								</div>
								{#if needEdit}<LockNote class="px-2.5 py-1.5" sentence={needEdit} testid="column-menu-lock" />{/if}
								<MenuItem onclick={() => { close(); startRename(lane); }}><Pencil class="size-4" aria-hidden="true" />{t('common.rename')}</MenuItem>
								<MenuItem onclick={() => { close(); toggleDone(lane); }}>
									<Check class="size-4" aria-hidden="true" />{lane.isDone ? t('board.unsetDone') : t('board.setDone')}
								</MenuItem>
								<MenuItem onclick={() => { close(); shiftColumn(lane, -1); }} disabled={realLanes[0]?.id === lane.id}><ArrowLeft class="size-4" aria-hidden="true" />{t('board.moveLeft')}</MenuItem>
								<MenuItem onclick={() => { close(); shiftColumn(lane, 1); }} disabled={realLanes[realLanes.length - 1]?.id === lane.id}><ArrowRight class="size-4" aria-hidden="true" />{t('board.moveRight')}</MenuItem>
								<p class="text-muted-foreground px-2.5 pt-2 pb-1 text-xs font-semibold">{t('board.color')}</p>
								<div class="flex flex-wrap items-center gap-1.5 px-2.5 pb-2" role="group" aria-label={t('board.color')}>
									{#each PROJECT_COLORS as c (c)}
										<Swatch class="size-6" color={c} selected={lane.color === c} aria-label={t('board.colorOption', { hex: c })} onclick={() => { close(); setColor(lane, c); }} />
									{/each}
									<Button variant="ghost" size="xs" onclick={() => { close(); setColor(lane, ''); }}>{t('board.colorNone')}</Button>
								</div>
								<div class="my-1 border-t"></div>
								<MenuItem danger onclick={() => { close(); askDelete(lane); }}><Trash2 class="size-4" aria-hidden="true" />{t('board.deleteColumn')}</MenuItem>
							{/snippet}
						</Popover>
					{/if}
				{/snippet}
			</CountScreen>

			<!-- The list scrolls in its column; the negative margins leave room for rings and shadows of the cards. -->
			<div class="flex min-h-12 flex-1 flex-col gap-3 menu:-mx-2.5 menu:-mt-1 menu:-mb-2.5 menu:gap-[11px] menu:scroll-fade menu:overflow-y-auto menu:rounded-b-[20px] menu:px-2.5 menu:pt-1 menu:pb-4 min-[85rem]:-mx-3 min-[85rem]:-mb-3 min-[85rem]:px-3" data-cards data-testid="lane-cards">
				{#each firstOf(visible(lane), limitOf(lane), added) as task (task.id)}
					<!-- svelte-ignore a11y_click_events_have_key_events -->
					<div
						animate:flip={{ duration: motionMs(200) }}
						in:fade={{ duration: motionMs(200) }}
						data-testid="board-card-motion"
						onclick={(e) => openCard(e, task, lane)}
						{@attach contextMenu((at) => ((menuAt = at), (menuFor = task.id)))}
						onpointerdown={(e) => pressStart(e, task)}
						onpointerup={pressEnd}
						onpointercancel={pressEnd}
						onpointermove={(e) => { if (e.pointerType === 'touch' && (Math.abs(e.movementX) > 4 || Math.abs(e.movementY) > 4)) pressEnd(); }}
					>{@render card(lane, task)}</div>
				{/each}
				{#if cardIndicatorEnd(lane)}<DropSlot line={visible(lane).some((x) => x.id !== drag?.id)} />{/if}
				{#if visible(lane).length > limitOf(lane)}
					<!-- Finished cards only on request; open ones follow while scrolling. -->
					{#key limitOf(lane)}
						<div class="flex shrink-0 justify-center" {@attach lane.isDone ? undefined : nearEnd(() => showMore(lane))}>
							<Button variant="ghost" size="sm" onclick={() => showMore(lane)} data-testid="lane-more">{t('common.more')}</Button>
						</div>
					{/key}
				{:else if moreDone(lane) > 0}
					<div class="flex shrink-0 justify-center">
						<Button variant="ghost" size="sm" onclick={() => void attempt(loadAll)} data-testid="lane-more-done">{t('project.moreDone', { count: moreDone(lane) })}</Button>
					</div>
				{/if}
				{#if tasks.length === 0 && canEdit && lane.laneKey === lanes[0]?.laneKey && addingIn !== lane.laneKey}
					<!-- A board without any task says what comes first; the quick-add line only shows on hover. -->
					<Button size="sm" class="h-auto min-h-11 w-full shrink-0 whitespace-normal" data-testid="board-first-task" onclick={() => addHere(lane)}>{t('board.firstTask')}</Button>
				{:else if visible(lane).length === 0 && !drag && moreDone(lane) === 0}<p class="text-text-2 px-1 text-xs">{t('board.empty')}</p>{/if}
				{#if laneAdd(lane) && canEdit}
					<PendingCards projectID={project.id} place={lane.laneKey} />
					<UnsentText name={unsentCard(project.id, lane.laneKey)} empty={!addTitles[lane.laneKey]} onrestore={(text) => { addTitles[lane.laneKey] = text; addingIn = lane.laneKey; }} />
					<form
						class={['flex shrink-0 items-center gap-1.5 px-1 opacity-0 group-hover/lane:opacity-100 focus-within:opacity-100', addingIn === lane.laneKey ? 'opacity-100' : '[@media(hover:none)]:hidden']}
						data-testid="lane-add"
						onsubmit={(e) => addTask(e, lane)}
					>
						<Plus class="text-text-2 size-4 shrink-0" aria-hidden="true" />
						<Input
							flat
							class="h-9 min-w-0 flex-1 rounded-md px-1 text-ellipsis"
							placeholder={t('board.addTaskShort')}
							aria-label={t('board.addTaskIn', { name: laneTitle(lane) })}
							data-add={lane.laneKey}
							value={addTitles[lane.laneKey] ?? ''}
							oninput={(e) => (addTitles[lane.laneKey] = e.currentTarget.value)}
							onblur={() => { if (addingIn === lane.laneKey && !(addTitles[lane.laneKey] ?? '').trim()) addingIn = null; }}
						/>
					</form>
				{/if}
			</div>
		</section>
	{/each}
	{#if columnIndicatorEnd()}<div class="bg-foreground h-40 w-0.5 shrink-0 self-stretch rounded-full" aria-hidden="true"></div>{/if}

	{#if addingColumn}
		<form bind:this={columnForm} class="menu:surface-module flex w-[calc(50vw-20px)] shrink-0 snap-start flex-col gap-2.5 self-start menu:w-56 menu:rounded-[20px] menu:p-3" data-testid="board-add-column" onsubmit={addColumn}>
			<Input bind:value={columnName} placeholder={t('board.columnName')} aria-label={t('board.columnName')} />
			<Button type="submit" size="sm" class="w-full" disabled={!columnName.trim()} loading={columnBusy}>{t('board.addColumnSubmit')}</Button>
			<Button type="button" size="sm" variant="ghost" class="w-full" onclick={() => { addingColumn = false; columnName = ''; }}>{t('common.cancel')}</Button>
		</form>
	{/if}
</div>

<Dialog bind:open={deleteOpen} title={t('board.deleteColumn')} testid="delete-column-dialog">
	{#if deleting}
		<div class="flex flex-col gap-3 text-sm">
			<p>{t('board.deleteConfirm', { name: deleting.name, count: deleting.tasks.length + hiddenInColumn(deleting) })}</p>
			<label class="flex flex-col gap-1 text-xs font-medium">
				{t('board.deleteMoveTo')}
				<Select bind:value={moveTo}>
					{#each realLanes.filter((l) => l.id !== deleting?.id) as l (l.id)}<option value={l.id}>{l.name}</option>{/each}
					<option value="none">{t('board.noColumn')}</option>
				</Select>
			</label>
			<div class="flex justify-end gap-2">
				<Button variant="ghost" onclick={() => (deleteOpen = false)}>{t('common.cancel')}</Button>
				<Button variant="destructive" loading={columnBusy} onclick={confirmDelete}>{t('common.delete')}</Button>
			</div>
		</div>
	{/if}
</Dialog>

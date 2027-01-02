<script lang="ts">
	import { contextMenu, type Point } from '#lib/contextMenu.js';
	import { prefetchTask } from '#lib/cardData.js';
	import type { ComponentProps, Snippet } from 'svelte';
	import { api, type Task, type TaskStatus } from '#lib/api.js';
	import { changeTask, toggleTask } from '#lib/taskChanges.js';
	import { type MessageKey, t } from '#lib/i18n/index.js';
	import { instant } from '#lib/instant.svelte.js';
	import { attempt } from '#lib/notice.svelte.js';
	import { openProjectRoute } from '#lib/navigate.js';
	import { workspace } from '#lib/workspace.svelte.js';
	import { cardDetail } from '#lib/cardDetail.svelte.js';
	import type { CardRef } from '#lib/cardRef.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Checkbox } from '#lib/components/ui/checkbox/index.js';
	import { Status } from '#lib/components/ui/status/index.js';
	import { ModeTag } from '#lib/components/ui/task-mode/index.js';
	import AssigneeChip from './AssigneeChip.svelte';
	import TaskChips from './TaskChips.svelte';
	import TaskMenu from './TaskMenu.svelte';
	import ViaMark from './ViaMark.svelte';

	/**
	 * One list row of a card (UX step 2, konzept.md §4): check box and title, nothing else to click. The title opens the card
	 * window, where everything else is edited. Status, move and delete sit in the row menu ("⋯" on hover or focus, always on
	 * touch screens; right click and long press open it too). Used by the project list, the planning lists and the inbox.
	 */
	interface Props {
		task: Task;
		testid?: string;
		/** Roles below Bearbeiten: controls stay visible, disabled, with the reason (`needEdit`). */
		canEdit?: boolean;
		needEdit?: string;
		/** Neighbours for "previous/next" in the card window. */
		siblings?: () => CardRef[];
		/** Planning chips (defaults to the task's own summary); `chipsBelow` puts them on a second line (project list). */
		pt?: ComponentProps<typeof TaskChips>['pt'] | null;
		chipsBelow?: boolean;
		/** Planning lists and inbox show which project the card belongs to. */
		showProject?: boolean;
		/** Project list: the description as a short grey preview. */
		description?: boolean;
		/** The surrounding list reads itself again, in the background: the line shows a change at once. */
		onchanged: () => unknown;
		trailing?: Snippet;
	}
	let { task, testid = 'task-item', canEdit = true, needEdit, siblings, pt, chipsBelow = false, showProject = false, description = false, onchanged, trailing }: Props = $props();

	let deleting = $state(false);
	let menuOpen = $state(false);
	let menuAt = $state<Point | null>(null);
	let confirmDelete = $state(false);
	const done = $derived(task.status === 'done');
	const chips = $derived(pt ?? task.planning);
	const hasChips = $derived(!!chips && (chips.priority > 0 || !!chips.dueAt || !!chips.plannedAt || chips.hasRecurrence || (chips.reminderCount ?? 0) > 0));
	const project = $derived(showProject ? workspace.projects.find((p) => p.id === task.projectID) : undefined);

	const behind = () => [onchanged, workspace.refreshTasks];
	const toggle = () => void toggleTask(task, behind());
	const setStatus = (status: TaskStatus) => void changeTask(task, { status }, behind());
	/** Waits for the server (the card is gone after it), not for the lists: `handled` takes the card out of them. */
	async function remove() {
		if (deleting) return;
		deleting = true;
		const ok = await attempt(() => api.deleteTask(task.id), async () => instant.refresh(behind()));
		deleting = false;
		if (!ok) return;
		confirmDelete = false;
		instant.refresh(behind());
	}
	const openCard = () => cardDetail.open({ type: 'task', id: task.id }, siblings?.() ?? []);

	// Long press on touch screens opens the row menu (iOS fires no contextmenu event).
	let pressTimer: ReturnType<typeof setTimeout> | null = null;
	let pressed = false;
	function pressStart(e: PointerEvent) {
		if (e.pointerType !== 'touch') return;
		pressed = false;
		pressTimer = setTimeout(() => {
			pressed = true;
			menuOpen = true;
		}, 550);
	}
	function pressEnd() {
		if (pressTimer) clearTimeout(pressTimer);
		pressTimer = null;
	}
</script>

<li
	{@attach prefetchTask(task.id)}
	class="group/row surface-module relative min-w-0 rounded-xl border border-transparent p-[min(0.75rem,12px)] transition-colors hover:border-foreground/20"
	data-testid={testid}
	{@attach contextMenu((at) => ((menuAt = at), (menuOpen = true)))}
	onpointerdown={pressStart}
	onpointerup={pressEnd}
	onpointercancel={pressEnd}
	onpointermove={(e) => { if (e.pointerType === 'touch' && (Math.abs(e.movementX) > 4 || Math.abs(e.movementY) > 4)) pressEnd(); }}
>
	<div class="flex items-start gap-2 pointer-coarse:gap-3">
		<!-- The mark stays 20 px; its label takes taps around it (the input lies above, so it is still hit itself). -->
		<label class="hit-area relative mt-0.5 flex size-5 shrink-0">
			<Checkbox
				class="relative z-10 size-5"
				checked={done}
				disabled={!canEdit}
				title={canEdit ? undefined : needEdit}
				aria-label={done ? t('tasks.reopen') : t('tasks.done')}
				onchange={toggle}
			/>
		</label>
		<div class="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
			<!-- Title and status belong together: the status follows the title, on the phone it sits under it. -->
			<div class="flex min-w-0 flex-1 basis-40 flex-col sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-2">
				<button
					type="button"
					class={['min-h-6 max-w-full min-w-0 text-left text-sm font-medium break-words hover:underline focus-visible:underline', done && 'text-muted-foreground line-through']}
					data-testid="task-title"
					onclick={(e) => { if (pressed) { pressed = false; e.preventDefault(); return; } openCard(); }}
				>{task.title}</button>
				{#if task.status === 'in_progress' || task.status === 'in_review'}
					<!-- Traffic light with its word, as plain text: it is no control (the status sits in "⋯"). -->
					<Status state={task.status === 'in_review' ? 'waiting' : 'progress'} plain class="self-start sm:self-auto" data-testid="task-status">{t(`status.${task.status}` as MessageKey)}</Status>
				{/if}
			</div>
			<ModeTag mode={task.mode} />
			<AssigneeChip {task} />
			<ViaMark via={task.createdVia} name={task.createdViaName} />
			{#if hasChips && chips && !chipsBelow}<TaskChips pt={chips} status={task.status} />{/if}
			{#if project}
				<a
					href="/project/{project.id}"
					class="text-muted-foreground hover:text-foreground inline-flex min-h-8 items-center gap-1 text-xs"
					data-testid="task-project-link"
					onclick={(e) => { e.preventDefault(); openProjectRoute(project.id); }}
				><span style:color={workspace.colorOf(project.id)} aria-hidden="true">#</span>{project.name}</a>
			{/if}
			{@render trailing?.()}
		</div>
		<TaskMenu {task} bind:open={menuOpen} bind:at={menuAt} {canEdit} {needEdit} onopen={openCard} onstatus={setStatus} ondelete={() => (confirmDelete = true)} />
	</div>

	{#if hasChips && chips && chipsBelow}
		<div class="mt-2 flex flex-wrap gap-1.5 pl-7" data-testid="task-chips"><TaskChips pt={chips} status={task.status} /></div>
	{/if}
	{#if description && task.description.trim()}
		<p class="text-muted-foreground mt-1 line-clamp-2 pl-7 text-sm break-words whitespace-pre-wrap" data-testid="task-description">{task.description}</p>
	{/if}
	{#if confirmDelete}
		<div class="border-destructive/30 bg-destructive/5 mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border p-2 pl-3" role="alert" data-testid="task-delete-confirm">
			<p class="min-w-0 text-sm font-medium [overflow-wrap:anywhere]">{t('card.deleteConfirm', { title: task.title })}</p>
			<span class="flex gap-2">
				<Button size="sm" variant="destructive" loading={deleting} data-testid="task-delete-yes" onclick={remove}>{t('common.delete')}</Button>
				<Button size="sm" variant="ghost" onclick={() => (confirmDelete = false)}>{t('common.cancel')}</Button>
			</span>
		</div>
	{/if}
</li>

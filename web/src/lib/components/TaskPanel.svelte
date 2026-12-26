<script lang="ts">
	import { LockNote } from '#lib/components/ui/lock-note/index.js';
	import { needSentence } from '#lib/lockSentences.js';
	import { api, type BoardResponse, type Project, type Task } from '#lib/api.js';
	import { t, type MessageKey } from '#lib/i18n/index.js';
	import { attempt } from '#lib/notice.svelte.js';
	import { groupTasks, type Display } from '#lib/listLogic.js';
	import { workspace } from '#lib/workspace.svelte.js';
	import { can, roleOf } from '#lib/access.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { parseQuickAdd } from '#lib/quickAdd.js';
	import { createQuickTask } from '#lib/quickAddCreate.js';
	import { firstOf, nearEnd, PAGE } from '#lib/longList.js';
	import { hiddenInColumn } from '#lib/projectLoad.js';
	import TaskLine from './TaskLine.svelte';
	import EmptyState from './app/EmptyState.svelte';
	import CardSkeleton from './app/CardSkeleton.svelte';
	import ListTodo from '@lucide/svelte/icons/list-todo';
	import Plus from '@lucide/svelte/icons/plus';

	interface Props {
		project: Project;
		tasks: Task[];
		board: BoardResponse | null;
		display: Display;
		loaded: boolean;
		/** The first load failed: show no placeholder. */
		failed?: boolean;
		reload: () => Promise<void>;
		/** Finished cards the server left out (only counted when finished ones are shown). */
		moreDone?: number;
		loadAll?: () => Promise<void>;
		/** Replaces the empty-list message while a filter is active (shown with own columns too). */
		emptyTitle?: string;
		/** A card was added through a quick-add line (told before the reload). */
		oncreated?: (taskID: string) => void;
	}
	let { project, tasks, board, display, loaded, failed = false, reload, emptyTitle, oncreated, moreDone = 0, loadAll }: Props = $props();

	let addTitles = $state<Record<string, string>>({});
	/** Lines drawn per group so far (`longList`). */
	let limits = $state<Record<string, number>>({});
	const showMore = (key: string) => (limits[key] = (limits[key] ?? PAGE) + PAGE);

	/** Roles below Bearbeiten may read and comment but not change tasks; the controls stay visible, disabled, with the reason. */
	const canEdit = $derived(can(roleOf(project), 'addTask'));
	const needEdit = $derived(canEdit ? undefined : needSentence(project, 'edit'));
	const shown = $derived(display.showDone ? tasks : tasks.filter((x) => x.status !== 'done'));
	const groups = $derived(groupTasks(shown, display.grouping, board?.mode === 'columns' ? board.columns : [], display.sort));
	const realColumns = $derived(board?.mode === 'columns');

	/** Lines of a group including the finished cards left out; where the group cannot be known, "12+". */
	function groupCount(group: (typeof groups)[number]) {
		if (moreDone === 0) return group.tasks.length;
		if (display.grouping !== 'column' || !board || !realColumns) return `${group.tasks.length}+`;
		const column = board.columns.find((c) => c.id === group.columnID);
		const total = column ? column.doneTotal : board.unassignedDoneTotal;
		return group.tasks.length + hiddenInColumn({ tasks: group.tasks, doneTotal: total });
	}

	async function after(action: () => Promise<unknown>) {
		const ok = await attempt(action, reload);
		if (ok) {
			await reload();
			attempt(() => workspace.reloadTasks());
		}
		return ok;
	}

	async function add(e: Event, key: string, columnID: string | null) {
		e.preventDefault();
		const title = (addTitles[key] ?? '').trim();
		if (!title) return;
		const create = async () => {
			await workspace.ensureMeta();
			const out = await createQuickTask(api, parseQuickAdd(title), { projects: workspace.projects, labels: workspace.labels, defaultProjectID: project.id, columnID });
			oncreated?.(out.task.id);
		};
		if (await after(create)) addTitles[key] = '';
	}
</script>

{#snippet addRow(key: string, columnID: string | null, label: string)}
	<form class="flex items-center gap-2" onsubmit={(e) => add(e, key, columnID)}>
		<Plus class="text-muted-foreground ml-1 size-4 shrink-0" aria-hidden="true" />
		<Input
			class="h-9 border-transparent bg-transparent shadow-none"
			value={addTitles[key] ?? ''}
			oninput={(e) => (addTitles[key] = e.currentTarget.value)}
			placeholder={t('board.addTask')}
			aria-label={label}
			disabled={!canEdit}
			title={needEdit}
		/>
	</form>
{/snippet}

<section class="flex flex-col gap-4">
	<!-- One visible sentence for the disabled add fields and checkboxes: a tooltip does not exist on a phone. -->
	{#if needEdit}<LockNote testid="list-lock" sentence={needEdit} />{/if}
	{#if loaded && tasks.length === 0 && (!realColumns || emptyTitle)}
		<EmptyState title={emptyTitle ?? t('tasks.empty')} icon={ListTodo} />
	{/if}

	{#if !loaded && !failed}<CardSkeleton count={4} />{/if}

	{#each groups as group (group.key)}
		<div class="flex flex-col gap-2" data-testid="task-group" data-group={group.key}>
			{#if group.title || group.titleKey}
				<h3 class="label-mono flex items-center gap-2 pb-1">
					{#if group.color}<span class="size-2.5 rounded-full" style:background={group.color} aria-hidden="true"></span>{/if}
					{group.title ?? t(group.titleKey as MessageKey)}
					<span data-tabular>{groupCount(group)}</span>
				</h3>
			{/if}
			<ul class="flex flex-col gap-2">
				{#each firstOf(group.tasks, limits[group.key] ?? PAGE) as task (task.id)}
					<TaskLine {task} {canEdit} {needEdit} chipsBelow description siblings={() => groups.flatMap((g) => g.tasks).map((x) => ({ type: 'task' as const, id: x.id }))} onchanged={reload} />
				{/each}
			</ul>
			{#if group.tasks.length > (limits[group.key] ?? PAGE)}
				{#key limits[group.key]}
					<div class="flex justify-center" {@attach nearEnd(() => showMore(group.key))}>
						<Button variant="ghost" size="sm" onclick={() => showMore(group.key)} data-testid="list-more">{t('common.more')}</Button>
					</div>
				{/key}
			{/if}
			{#if realColumns && group.columnID !== undefined}
				{@render addRow(group.key, group.columnID, t('board.addTaskIn', { name: group.title ?? t('board.noColumn') }))}
			{/if}
		</div>
	{/each}

	{#if moreDone > 0 && loadAll}
		<div class="flex justify-center">
			<Button variant="ghost" size="sm" onclick={() => void attempt(loadAll)} data-testid="more-done">{t('project.moreDone', { count: moreDone })}</Button>
		</div>
	{/if}

	<!-- Not while the placeholder stands in for the cards: the row would jump out of the screen when they arrive (phone CLS). -->
	{#if (loaded || failed) && (!realColumns || display.grouping !== 'column')}
		{@render addRow('__main', null, t('tasks.quickPlaceholder'))}
	{/if}
</section>

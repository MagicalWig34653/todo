<script lang="ts">
	import { api, type BoardResponse, type Project, type Task, type TaskStatus } from '#lib/api.js';
	import { t, type MessageKey } from '#lib/i18n/index.js';
	import { attempt } from '#lib/notice.svelte.js';
	import { groupTasks, type Display } from '#lib/listLogic.js';
	import { workspace } from '#lib/workspace.svelte.js';
	import { can, roleOf } from '#lib/access.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Label } from '#lib/components/ui/label/index.js';
	import { parseQuickAdd } from '#lib/quickAdd.js';
	import { createQuickTask } from '#lib/quickAddCreate.js';
	import { cardDetail } from '#lib/cardDetail.svelte.js';
	import Maximize2 from '@lucide/svelte/icons/maximize-2';
	import TaskDetail from './TaskDetail.svelte';
	import TaskChips from './TaskChips.svelte';
	import ViaMark from './ViaMark.svelte';
	import AssigneeChip from './AssigneeChip.svelte';
	import { Textarea } from '#lib/components/ui/textarea/index.js';
	import { Select } from '#lib/components/ui/select/index.js';
	import { Checkbox } from '#lib/components/ui/checkbox/index.js';
	import EmptyState from './app/EmptyState.svelte';
	import CardSkeleton from './app/CardSkeleton.svelte';
	import { slide } from 'svelte/transition';
	import { motionMs } from '#lib/settle.svelte.js';
	import ListTodo from '@lucide/svelte/icons/list-todo';
	import Plus from '@lucide/svelte/icons/plus';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import Pencil from '@lucide/svelte/icons/pencil';

	interface Props {
		project: Project;
		tasks: Task[];
		board: BoardResponse | null;
		display: Display;
		loaded: boolean;
		/** The first load failed: show no placeholder. */
		failed?: boolean;
		reload: () => Promise<void>;
		/** Replaces the empty-list message while a filter is active (shown with own columns too). */
		emptyTitle?: string;
		/** A card was added through a quick-add line (told before the reload). */
		oncreated?: (taskID: string) => void;
	}
	let { project, tasks, board, display, loaded, failed = false, reload, emptyTitle, oncreated }: Props = $props();

	const STATUSES: TaskStatus[] = ['open', 'in_progress', 'in_review', 'done'];

	let editingID = $state<string | null>(null);
	let draftTitle = $state('');
	let draftDescription = $state('');
	let deletingID = $state<string | null>(null);
	let detailID = $state<string | null>(null);
	let addTitles = $state<Record<string, string>>({});

	// Reset transient state when another project is shown.
	/** Primitive on purpose: a live refresh replaces the object, the effects below must only rerun for another id. */
	const projectKey = $derived(project.id);
	$effect(() => {
		void projectKey;
		editingID = null;
		deletingID = null;
		detailID = null;
	});

	/** Roles below Bearbeiten may read and comment but not change tasks; the controls stay visible, disabled, with the reason. */
	const canEdit = $derived(can(roleOf(project), 'addTask'));
	const needEdit = $derived(canEdit ? undefined : t('access.need', { role: t('sharing.role.edit') }));
	const shown = $derived(display.showDone ? tasks : tasks.filter((x) => x.status !== 'done'));
	const groups = $derived(groupTasks(shown, display.grouping, board?.mode === 'columns' ? board.columns : [], display.sort));
	const realColumns = $derived(board?.mode === 'columns');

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
	const toggle = (task: Task) => after(() => api.updateTask(task, { status: task.status === 'done' ? 'open' : 'done' }));
	const setStatus = (task: Task, status: TaskStatus) => after(() => api.updateTask(task, { status }));

	function edit(task: Task) {
		editingID = task.id;
		draftTitle = task.title;
		draftDescription = task.description;
	}

	async function save(task: Task) {
		const ok = await after(() => api.updateTask(task, { title: draftTitle, description: draftDescription }));
		if (ok || !tasks.some((x) => x.id === task.id)) editingID = null;
	}

	async function remove(task: Task) {
		const ok = await after(async () => {
			await api.deleteTask(task.id);
			deletingID = null;
		});
		if (!ok) await reload();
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
	{#if loaded && tasks.length === 0 && (!realColumns || emptyTitle)}
		<EmptyState title={emptyTitle ?? t('tasks.empty')} icon={ListTodo} />
	{/if}

	{#if !loaded && !failed}<CardSkeleton count={4} />{/if}

	{#each groups as group (group.key)}
		<div class="flex flex-col gap-2" data-testid="task-group" data-group={group.key}>
			{#if group.title || group.titleKey}
				<h3 class="flex items-center gap-2 border-b pb-1 text-sm font-semibold">
					{#if group.color}<span class="size-2.5 rounded-full" style:background={group.color} aria-hidden="true"></span>{/if}
					{group.title ?? t(group.titleKey as MessageKey)}
					<span class="text-muted-foreground font-normal" data-tabular>{group.tasks.length}</span>
				</h3>
			{/if}
			<ul class="flex flex-col gap-2">
				{#each group.tasks as task (task.id)}
					<li class="bg-card min-w-0 rounded-xl border p-3 shadow-card transition-colors hover:border-foreground/20" data-testid="task-item">
						<div class="flex flex-wrap items-center gap-2">
							<Checkbox
								class="size-5"
								checked={task.status === 'done'}
								aria-label={task.status === 'done' ? t('tasks.reopen') : t('tasks.done')}
								disabled={!canEdit}
								title={needEdit}
								onchange={() => toggle(task)}
							/>
							<span class={['min-w-0 flex-1 basis-40 text-sm break-words', task.status === 'done' && 'text-muted-foreground line-through']}>
								{task.title}
								<AssigneeChip {task} />
								<ViaMark via={task.createdVia} name={task.createdViaName} />
							</span>
							<Select
								class="w-32 [&_select]:h-8 [&_select]:text-xs"
								aria-label={t('tasks.status')}
								disabled={!canEdit}
								title={needEdit}
								value={task.status}
								onchange={(e) => setStatus(task, e.currentTarget.value as TaskStatus)}
							>
								{#each STATUSES as s (s)}
									<option value={s}>{t(`status.${s}` as MessageKey)}</option>
								{/each}
							</Select>
							<Button
								size="sm"
								variant="ghost"
								aria-expanded={detailID === task.id}
								onclick={() => (detailID = detailID === task.id ? null : task.id)}
								>{t('task.details')}<ChevronDown class={['transition-transform', detailID === task.id && 'rotate-180']} aria-hidden="true" /></Button
							>
							<Button size="sm" variant="ghost" data-testid="task-open-large" aria-label={t('card.openLarge', { title: task.title })} title={t('card.openLarge', { title: task.title })} onclick={() => cardDetail.open({ type: 'task', id: task.id }, groups.flatMap((g) => g.tasks).map((x) => ({ type: 'task' as const, id: x.id })))}>
								<Maximize2 aria-hidden="true" />
							</Button>
							<Button size="sm" variant="ghost" disabled={!canEdit} title={needEdit} onclick={() => (editingID === task.id ? (editingID = null) : edit(task))}>
								<Pencil aria-hidden="true" />{t('tasks.edit')}
							</Button>
						</div>

						{#if task.planning && (task.planning.priority > 0 || task.planning.dueAt || task.planning.plannedAt || task.planning.hasRecurrence || task.planning.reminderCount > 0)}
							<div class="mt-2 flex flex-wrap gap-1.5 pl-8" data-testid="task-chips"><TaskChips pt={task.planning} status={task.status} /></div>
						{/if}

						{#if detailID === task.id}
							<div transition:slide={{ duration: motionMs(200) }} data-testid="expand-motion"><TaskDetail {task} onplanned={reload} /></div>
						{/if}

						{#if editingID === task.id}
							<div class="mt-2 flex flex-col gap-2">
								<Label for="title-{task.id}">{t('tasks.titleLabel')}</Label>
								<Input id="title-{task.id}" bind:value={draftTitle} />
								<Label for="desc-{task.id}">{t('tasks.description')}</Label>
								<Textarea id="desc-{task.id}" bind:value={draftDescription} placeholder={t('tasks.descriptionPlaceholder')} />
								<div class="flex flex-wrap gap-1">
									<Button size="sm" onclick={() => save(task)}>{t('common.save')}</Button>
									<Button size="sm" variant="ghost" onclick={() => (editingID = null)}>{t('common.cancel')}</Button>
									{#if deletingID === task.id}
										<span class="self-center text-sm">{t('tasks.deleteConfirm', { title: task.title })}</span>
										<Button size="sm" variant="destructive" onclick={() => remove(task)}>{t('common.delete')}</Button>
									{:else}
										<Button size="sm" variant="destructive" onclick={() => (deletingID = task.id)}>{t('common.delete')}</Button>
									{/if}
								</div>
							</div>
						{:else if task.description}
							<p class="text-muted-foreground mt-1.5 pl-8 text-sm whitespace-pre-wrap">{task.description}</p>
						{/if}
					</li>
				{/each}
			</ul>
			{#if realColumns && group.columnID !== undefined}
				{@render addRow(group.key, group.columnID, t('board.addTaskIn', { name: group.title ?? t('board.noColumn') }))}
			{/if}
		</div>
	{/each}

	<!-- Not while the placeholder stands in for the cards: the row would jump out of the screen when they arrive (phone CLS). -->
	{#if (loaded || failed) && (!realColumns || display.grouping !== 'column')}
		{@render addRow('__main', null, t('tasks.quickPlaceholder'))}
	{/if}
</section>

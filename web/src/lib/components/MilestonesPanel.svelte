<script lang="ts">
	import { Ticks } from '#lib/components/ui/ticks/index.js';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import { Card } from '#lib/components/ui/card/index.js';
	import { untrack } from 'svelte';
	import { Select } from '#lib/components/ui/select/index.js';
	import { api, type Milestone, type MilestoneWithTasks, type Project, type Task } from '#lib/api.js';
	import { instant, isTemporary, temporaryID } from '#lib/instant.svelte.js';
	import UnsentText from './UnsentText.svelte';
	import { t, type MessageKey } from '#lib/i18n/index.js';
	import { attempt, attemptLoad } from '#lib/notice.svelte.js';
	import { candidateTasks, formatWhen, fromLocalInput, isOverdue, milestoneProgress } from '#lib/planning.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Input } from '#lib/components/ui/input/index.js';

	let { project }: { project: Project } = $props();

	let items = $state<MilestoneWithTasks[]>([]);
	let projectTasks = $state<Task[]>([]);
	let loaded = $state(false);
	let title = $state('');
	let due = $state('');
	let picks = $state<Record<string, string>>({});
	let deletingID = $state<string | null>(null);

	async function load() {
		[items, projectTasks] = await Promise.all([api.milestones(project.id), api.listTasks(project.id, false, { compact: true })]);
		loaded = true;
	}
	/** Primitive on purpose: a live refresh replaces the object, the effects below must only rerun for another id. */
	const projectKey = $derived(project.id);
	$effect(() => {
		void projectKey;
		loaded = false;
		deletingID = null;
		picks = {};
		untrack(() => attemptLoad(load));
	});

	const key = $derived(`milestones:${project.id}`);
	const shown = $derived(instant.show(key, items));
	const behind = () => instant.refresh([load]);

	async function create(e: Event) {
		e.preventDefault();
		const name = title.trim();
		if (!name) return;
		const id = project.id;
		const when = due;
		const dueAt = fromLocalInput(when);
		const added: MilestoneWithTasks = { milestone: { id: temporaryID(), projectID: id, title: name, dueAt }, tasks: [] };
		title = '';
		due = '';
		const ok = await instant.run<MilestoneWithTasks[], Milestone>(key, {
			what: name,
			patch: (list) => [...list, added],
			send: () => api.createMilestone(id, name, dueAt),
			adopt: (milestone) => {
				if (id === project.id) items = [...items, { milestone, tasks: [] }];
			},
			refresh: [load],
			text: { key: `milestone:${id}`, value: name },
			created: !loaded ? undefined : {
				title: name,
				known: items.map((m) => m.milestone.id),
				list: async () => (await api.milestones(id)).map((m) => ({ id: m.milestone.id, title: m.milestone.title }))
			}
		});
		if (!ok && !due) due = when;
	}
	function put(m: MilestoneWithTasks, task: Task, on: boolean) {
		const id = m.milestone.id;
		const patch = (list: MilestoneWithTasks[]) =>
			list.map((x) => (x.milestone.id !== id ? x : { ...x, tasks: on ? [...x.tasks, task] : x.tasks.filter((y) => y.id !== task.id) }));
		void instant.run<MilestoneWithTasks[], void>(key, {
			what: task.title,
			patch,
			send: () => (on ? api.assignMilestoneTask(id, task.id) : api.unassignMilestoneTask(id, task.id)),
			adopt: () => (items = patch(items)),
			refresh: [load]
		});
	}
	function assign(m: MilestoneWithTasks) {
		const task = projectTasks.find((x) => x.id === picks[m.milestone.id]);
		if (!task) return;
		picks[m.milestone.id] = '';
		put(m, task, true);
	}
	const remove = (m: MilestoneWithTasks) =>
		attempt(async () => {
			await api.deleteMilestone(m.milestone.id);
			deletingID = null;
			items = items.filter((x) => x.milestone.id !== m.milestone.id);
			behind();
		}, load);
</script>

<section class="flex flex-col gap-4" data-testid="milestones">
	<Card>
	<form class="flex flex-wrap items-end gap-2" onsubmit={create}>
		<Input class="min-w-40 flex-1" bind:value={title} placeholder={t('milestones.new')} aria-label={t('milestones.new')} />
		<Input class="w-auto" type="datetime-local" bind:value={due} aria-label={t('milestones.due')} />
		<Button type="submit" size="lg">{t('milestones.create')}</Button>
	</form>
	</Card>

	<UnsentText name={`milestone:${project.id}`} empty={!title.trim()} onrestore={(text) => (title = text)} />

	{#if loaded && shown.length === 0}<p class="text-muted-foreground text-sm">{t('milestones.empty')}</p>{/if}
	<ul class="flex flex-col gap-3">
		{#each shown as m (m.milestone.id)}
			{@const progress = milestoneProgress(m.tasks)}
			{@const options = candidateTasks(projectTasks, null, m.tasks)}
			<li data-testid="milestone" aria-busy={isTemporary(m.milestone.id) || undefined} inert={isTemporary(m.milestone.id)}>
			<Card class="flex flex-col gap-2">
				<div class="flex flex-wrap items-center gap-2">
					<h3 class="flex-1 font-medium break-words">{m.milestone.title}</h3>
					{#if m.milestone.dueAt}
						<Badge variant={isOverdue(m.milestone.dueAt, progress.total > 0 && progress.done === progress.total) ? 'destructive' : 'default'}>
							{t('planning.due')} {formatWhen(m.milestone.dueAt)}
						</Badge>
					{/if}
					<span class="text-muted-foreground text-xs" data-testid="milestone-progress">
						{t('milestones.progress', { done: progress.done, total: progress.total })}
					</span>
					{#if deletingID === m.milestone.id}
						<span class="text-sm">{t('milestones.deleteConfirm', { title: m.milestone.title })}</span>
						<Button size="xs" variant="destructive" waits onclick={() => remove(m)}>{t('common.delete')}</Button>
						<Button size="xs" variant="ghost" onclick={() => (deletingID = null)}>{t('common.cancel')}</Button>
					{:else}
						<Button size="xs" variant="ghost" onclick={() => (deletingID = m.milestone.id)}>{t('common.delete')}</Button>
					{/if}
				</div>
				{#if progress.total > 0}
					<Ticks percent={Math.round((progress.done / progress.total) * 100)} count={24} aria-label={m.milestone.title} />
				{/if}
				<ul class="divide-border flex flex-col divide-y divide-dotted">
					{#each m.tasks as task (task.id)}
						<li class="flex items-center gap-2 py-1 text-sm" data-testid="milestone-task">
							<Badge>{t(`status.${task.status}` as MessageKey)}</Badge>
							<span class={['flex-1 break-words', task.status === 'done' && 'text-muted-foreground line-through']}>{task.title}</span>
							<Button size="xs" variant="ghost" aria-label={t('milestones.unassign', { title: task.title })} onclick={() => put(m, task, false)}>
								{t('milestones.unassignShort')}
							</Button>
						</li>
					{/each}
				</ul>
				<div class="flex flex-wrap gap-2">
					<Select
						
						aria-label={t('milestones.pickTask')}
						bind:value={picks[m.milestone.id]}
					>
						<option value="">{t('milestones.pickTask')}</option>
						{#each options as o (o.id)}<option value={o.id}>{o.title}</option>{/each}
					</Select>
					<Button size="sm" variant="outline" disabled={!picks[m.milestone.id]} onclick={() => assign(m)}>{t('milestones.assign')}</Button>
				</div>
			</Card>
			</li>
		{/each}
	</ul>
	<p class="text-muted-foreground text-xs">{t('milestones.hint')}</p>
</section>

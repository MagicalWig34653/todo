<script lang="ts">
	import { Button } from '#lib/components/ui/button/index.js';
	import { untrack } from 'svelte';
	import { Select } from '#lib/components/ui/select/index.js';
	import { api, type MilestoneWithTasks, type Task } from '#lib/api.js';
	import { instant } from '#lib/instant.svelte.js';
	import { t } from '#lib/i18n/index.js';
	import { attemptLoad } from '#lib/notice.svelte.js';
	import { formatWhen } from '#lib/planning.js';
	import X from '@lucide/svelte/icons/x';

	/** Milestones of the task's project the task belongs to, with a picker to assign another one (card sidebar). */
	let { taskID, projectID, adding = false, readonly = false, onchanged }: { taskID: string; projectID: string; adding?: boolean; readonly?: boolean; onchanged?: () => unknown } = $props();

	/** As read from the server; `items` shows the changes of this tab over it. */
	let read = $state.raw<MilestoneWithTasks[]>([]);
	const key = $derived(`milestones:${taskID}`);
	const items = $derived(instant.show(key, read));
	const mine = $derived(items.filter((m) => m.tasks.some((x) => x.id === taskID)));
	const free = $derived(items.filter((m) => !m.tasks.some((x) => x.id === taskID)));

	async function load() {
		read = await api.milestones(projectID);
	}
	/** Primitive on purpose: `taskID={task.id}` reads `task`, so a reloaded task list would rerun the effect (a needless refetch). */
	const taskKey = $derived(taskID);
	const projectKey = $derived(projectID);
	$effect(() => {
		void taskKey;
		void projectKey;
		untrack(() => attemptLoad(load));
	});

	function put(id: string, on: boolean) {
		const card = taskID;
		const milestone = items.find((m) => m.milestone.id === id)?.milestone;
		if (!milestone) return;
		// Only whether the card is in it is shown here.
		const line = { id: card, projectID, title: '', description: '', status: 'open', version: 0 } satisfies Task;
		void instant.run<MilestoneWithTasks[], void>(key, {
			what: milestone.title,
			patch: (list) => list.map((m) => (m.milestone.id !== id ? m : { ...m, tasks: on ? [...m.tasks, line] : m.tasks.filter((x) => x.id !== card) })),
			send: async () => void (await (on ? api.assignMilestoneTask(id, card) : api.unassignMilestoneTask(id, card))),
			refresh: onchanged ? [load, onchanged] : [load]
		});
	}
</script>

<div class="flex flex-col gap-2" data-testid="task-milestones">
	{#each mine as m (m.milestone.id)}
		<div class="flex items-center justify-between gap-2" data-testid="task-milestone">
			<span class="min-w-0 [overflow-wrap:anywhere]">{m.milestone.title}{#if m.milestone.dueAt}<span class="text-muted-foreground" data-tabular> · {formatWhen(m.milestone.dueAt)}</span>{/if}</span>
			{#if !readonly}<Button variant="ghost" size="icon-xs" class="text-muted-foreground hit-area" aria-label={t('milestones.unassign', { title: m.milestone.title })} onclick={() => put(m.milestone.id, false)}><X class="size-3.5" aria-hidden="true" /></Button>{/if}
		</div>
	{/each}
	{#if readonly}
	{:else if adding && free.length > 0}
		<Select aria-label={t('card.side.milestonePick')} value="" onchange={(e) => { const id = e.currentTarget.value; e.currentTarget.value = ''; if (id) put(id, true); }}>
			<option value="">{t('card.side.milestonePick')}</option>
			{#each free as m (m.milestone.id)}<option value={m.milestone.id}>{m.milestone.title}</option>{/each}
		</Select>
	{:else if adding}
		<p class="text-muted-foreground text-xs">{t('card.side.milestoneNone')}</p>
	{/if}
</div>

<script lang="ts">
	import { Button } from '#lib/components/ui/button/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { api, type Task } from '#lib/api.js';
	import { cardDetail } from '#lib/cardDetail.svelte.js';
	import { t } from '#lib/i18n/index.js';
	import { instant, isTemporary, temporaryID } from '#lib/instant.svelte.js';
	import { toggleTask } from '#lib/taskChanges.js';
	import UnsentText from '../UnsentText.svelte';
	import { workspace } from '#lib/workspace.svelte.js';
	import Check from '@lucide/svelte/icons/check';
	import Plus from '@lucide/svelte/icons/plus';
	import Lock from '@lucide/svelte/icons/lock';

	/**
	 * Subtasks of the card with "+ Unteraufgabe hinzufügen". A subtask is a normal task of the same project whose workflow
	 * parent is this task (only one level deep, the server refuses more). Completing one needs no extra window.
	 */
	/** `readOnlyReason`: without edit rights the circles are locked and this reason stands under the list (also their description). */
	let { task, subtasks, canAdd = true, readOnlyReason, onchanged }: { task: Task; subtasks: Task[]; canAdd?: boolean; readOnlyReason?: string; onchanged: () => unknown } = $props();
	const reasonID = $props.id();

	let adding = $state(false);
	let title = $state('');
	let input = $state<HTMLInputElement | null>(null);

	const key = $derived(`subtasks:${task.id}`);
	const shown = $derived(instant.show(key, subtasks));
	const behind = () => [onchanged, workspace.refreshTasks];
	function add(e: Event) {
		e.preventDefault();
		const v = title.trim();
		if (!v) return;
		title = '';
		const line: Task = { id: temporaryID(), projectID: task.projectID, title: v, description: '', status: 'open', version: 0 };
		const parent = task;
		const known = [...shown, ...workspace.tasks].map((s) => s.id);
		/** The server's subtasks; a card made just now whose parent was not set (lost answer) is attached first. */
		const list = async () => {
			const subs = (await api.taskContext(parent.id)).subtasks;
			if (subs.some((s) => !known.includes(s.id) && s.title === v)) return subs;
			const loose = (await api.listTasks(parent.projectID, false, { compact: true })).find(
				(s) => !known.includes(s.id) && s.title === v && Date.parse(s.createdAt ?? '') > Date.now() - 10 * 60_000
			);
			if (!loose) return subs;
			await api.setTaskStructure(loose.id, { parentTaskID: parent.id });
			return [...subs, loose];
		};
		void instant.run<Task[], void>(key, {
			what: v,
			patch: (list) => [...list, line],
			send: async () => {
				const created = await api.createTask(parent.projectID, v);
				try {
					await api.setTaskStructure(created.id, { parentTaskID: parent.id });
				} catch (e) {
					// Not a loose card in the project: the text goes back into the field and is sent anew.
					await api.deleteTask(created.id).catch(() => undefined);
					throw e;
				}
			},
			refresh: behind(),
			text: { key, value: v },
			created: { title: v, known, list }
		});
		input?.focus();
	}
	const toggle = (s: Task) => void (isTemporary(s.id) || toggleTask(s, behind()));
	function startAdd() {
		adding = true;
		queueMicrotask(() => input?.focus());
	}
</script>

<section class="flex flex-col gap-1" aria-label={t('cc.detail.subtasks')} data-testid="card-subtasks">
	{#if shown.length > 0}
		<ul class="flex flex-col">
			{#each shown as s (s.id)}
				<li class="border-border/60 flex min-h-10 items-center gap-2.5 border-b py-1" data-testid="card-subtask" aria-busy={isTemporary(s.id) || undefined}>
					<Button
						variant="outline"
						size="icon-xs"
						role="checkbox"
						aria-checked={s.status === 'done'}
						aria-label={s.status === 'done' ? t('tasks.reopen') : t('tasks.done')}
						disabled={!!readOnlyReason}
						aria-describedby={readOnlyReason ? reasonID : undefined}
						class={['hit-area rounded-full border-[1.5px]', s.status === 'done' ? 'bg-success-fill border-success-fill text-card bg-none' : 'border-muted-foreground'].join(' ')}
						onclick={() => toggle(s)}
					>
						{#if s.status === 'done'}<Check class="size-3" aria-hidden="true" />{/if}
					</Button>
					<Button variant="ghost" size="sm" class={['h-auto min-h-8 min-w-0 flex-1 shrink justify-start text-left text-sm font-medium whitespace-normal [overflow-wrap:anywhere]', s.status === 'done' && 'text-muted-foreground line-through'].filter(Boolean).join(' ')} onclick={() => isTemporary(s.id) || cardDetail.open({ type: 'task', id: s.id }, subtasks.map((x) => ({ type: 'task' as const, id: x.id })))}>{s.title}</Button>
				</li>
			{/each}
		</ul>
		{#if readOnlyReason}<p id={reasonID} class="text-muted-foreground flex items-start gap-2 pt-1 text-xs" data-testid="subtasks-readonly"><Lock class="mt-px size-3.5 shrink-0" aria-hidden="true" />{readOnlyReason}</p>{/if}
	{/if}
	{#if canAdd}
		<UnsentText name={key} empty={!title.trim()} onrestore={(text) => { title = text; adding = true; }} />
		{#if adding}
			<form class="flex items-center gap-2 py-1" onsubmit={add}>
				<Input
					{@attach (node: HTMLInputElement) => {
						input = node;
					}}
					bind:value={title}
					class="h-9 flex-1"
					placeholder={t('card.subtask.placeholder')}
					aria-label={t('card.subtask.placeholder')}
					onkeydown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); adding = false; title = ''; } }}
				/>
				<Button type="submit" disabled={!title.trim()}>{t('card.subtask.add')}</Button>
			</form>
		{:else}
			<Button variant="ghost" class="text-muted-foreground -ml-2 h-auto min-h-9 w-fit max-w-full whitespace-normal" data-testid="card-subtask-add" onclick={startAdd}>
				<Plus class="size-4" aria-hidden="true" />{t('card.subtask.addRow')}
			</Button>
		{/if}
	{/if}
</section>

<script lang="ts">
	import { Button } from '#lib/components/ui/button/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { api, type Task } from '#lib/api.js';
	import { cardDetail } from '#lib/cardDetail.svelte.js';
	import { t } from '#lib/i18n/index.js';
	import { attempt } from '#lib/notice.svelte.js';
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
	let busy = $state(false);
	let input = $state<HTMLInputElement | null>(null);

	async function add(e: Event) {
		e.preventDefault();
		const v = title.trim();
		if (!v || busy) return;
		busy = true;
		try {
			const ok = await attempt(async () => {
				const created = await api.createTask(task.projectID, v);
				await api.setTaskStructure(created.id, { parentTaskID: task.id });
			}, async () => { await onchanged(); });
			if (ok) {
				title = '';
				await onchanged();
				await workspace.reloadTasks();
				input?.focus();
			}
		} finally {
			busy = false;
		}
	}
	async function toggle(s: Task) {
		await attempt(async () => {
			await api.updateTask(s, { status: s.status === 'done' ? 'open' : 'done' });
			await onchanged();
			await workspace.reloadTasks();
		}, async () => { await onchanged(); });
	}
	function startAdd() {
		adding = true;
		queueMicrotask(() => input?.focus());
	}
</script>

<section class="flex flex-col gap-1" aria-label={t('cc.detail.subtasks')} data-testid="card-subtasks">
	{#if subtasks.length > 0}
		<ul class="flex flex-col">
			{#each subtasks as s (s.id)}
				<li class="border-border/60 flex min-h-10 items-center gap-2.5 border-b py-1" data-testid="card-subtask">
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
					<Button variant="ghost" size="sm" class={['h-auto min-h-8 min-w-0 flex-1 shrink justify-start text-left text-sm font-medium whitespace-normal [overflow-wrap:anywhere]', s.status === 'done' && 'text-muted-foreground line-through'].filter(Boolean).join(' ')} onclick={() => cardDetail.open({ type: 'task', id: s.id }, subtasks.map((x) => ({ type: 'task' as const, id: x.id })))}>{s.title}</Button>
				</li>
			{/each}
		</ul>
		{#if readOnlyReason}<p id={reasonID} class="text-muted-foreground flex items-start gap-2 pt-1 text-xs" data-testid="subtasks-readonly"><Lock class="mt-px size-3.5 shrink-0" aria-hidden="true" />{readOnlyReason}</p>{/if}
	{/if}
	{#if canAdd}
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
					disabled={busy}
					onkeydown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); adding = false; title = ''; } }}
				/>
				<Button type="submit" disabled={busy || !title.trim()}>{t('card.subtask.add')}</Button>
			</form>
		{:else}
			<Button variant="ghost" class="text-muted-foreground -ml-2 h-auto min-h-9 w-fit max-w-full whitespace-normal" data-testid="card-subtask-add" onclick={startAdd}>
				<Plus class="size-4" aria-hidden="true" />{t('card.subtask.addRow')}
			</Button>
		{/if}
	{/if}
</section>

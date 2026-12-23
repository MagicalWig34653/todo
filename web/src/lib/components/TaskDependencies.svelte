<script lang="ts">
	import { untrack } from 'svelte';
	import { Select } from '#lib/components/ui/select/index.js';
	import { api, type Task } from '#lib/api.js';
	import { t, type MessageKey } from '#lib/i18n/index.js';
	import { attempt, attemptLoad } from '#lib/notice.svelte.js';
	import { candidateTasks } from '#lib/planning.js';
	import { Button } from '#lib/components/ui/button/index.js';

	/** `compact` (card sidebar): no placeholder or hint; the add form shows only while `adding`. `readonly`: without edit rights, no removing. */
	let { task, onchanged, compact = false, adding = true, readonly = false }: { task: Task; onchanged?: () => unknown; compact?: boolean; adding?: boolean; readonly?: boolean } = $props();

	let prerequisites = $state<Task[]>([]);
	let projectTasks = $state<Task[]>([]);
	let pick = $state('');

	const options = $derived(candidateTasks(projectTasks, task.id, prerequisites));

	async function load() {
		[prerequisites, projectTasks] = await Promise.all([api.dependencies(task.id), api.listTasks(task.projectID, false, { compact: true })]);
	}
	/** Primitive on purpose: a live refresh replaces the object, the effects below must only rerun for another id. */
	const taskKey = $derived(task.id);
	$effect(() => {
		void taskKey;
		pick = '';
		untrack(() => attemptLoad(load));
	});

	async function add(e: Event) {
		e.preventDefault();
		if (!pick) return;
		// A cycle is answered with 422; the generic mapping explains it.
		if (await attempt(async () => { await api.addDependency(task.id, pick); await load(); }, load)) {
			pick = '';
			await onchanged?.();
		}
	}
	const remove = (p: Task) =>
		attempt(async () => {
			await api.removeDependency(task.id, p.id);
			await load();
			await onchanged?.();
		}, load);
</script>

<div class="flex flex-col gap-2" data-testid="dependencies">
	{#if prerequisites.length === 0 && !compact}<p class="text-muted-foreground text-xs">{t('dependencies.empty')}</p>{/if}
	<ul class="flex flex-col gap-1">
		{#each prerequisites as p (p.id)}
			<li class="flex items-center gap-2 text-sm" data-testid="dependency">
				<span class="bg-muted text-muted-foreground rounded-full px-2 py-0.5 text-xs font-medium">{t(`status.${p.status}` as MessageKey)}</span>
				<span class={['flex-1 break-words', p.status === 'done' && 'text-muted-foreground line-through']}>{p.title}</span>
				{#if !readonly}<Button size="xs" variant="ghost" aria-label={t('dependencies.remove', { title: p.title })} onclick={() => remove(p)}>
					{t('dependencies.removeShort')}
				</Button>{/if}
			</li>
		{/each}
	</ul>
	{#if adding && !readonly}<form class="flex flex-wrap gap-2" onsubmit={add}>
		<Select  aria-label={t('dependencies.pick')} bind:value={pick}>
			<option value="">{t('dependencies.pick')}</option>
			{#each options as o (o.id)}<option value={o.id}>{o.title}</option>{/each}
		</Select>
		<Button type="submit" size="sm" variant="outline" disabled={!pick}>{t('dependencies.add')}</Button>
	</form>{/if}
	{#if !compact}<p class="text-muted-foreground text-xs">{t('dependencies.hint')}</p>{/if}
</div>

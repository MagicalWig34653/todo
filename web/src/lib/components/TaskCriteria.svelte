<script lang="ts">
	import { untrack } from 'svelte';
	import { Checkbox } from '#lib/components/ui/checkbox/index.js';
	import { api, type Criterion } from '#lib/api.js';
	import { t } from '#lib/i18n/index.js';
	import { instant, isTemporary, temporaryID } from '#lib/instant.svelte.js';
	import { attempt, attemptLoad } from '#lib/notice.svelte.js';
	import { onMount } from 'svelte';
	import { sameList, startLiveRefresh } from '#lib/liveRefresh.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import UnsentText from './UnsentText.svelte';
	import { Input } from '#lib/components/ui/input/index.js';

	/** `readonly`: without edit rights the criteria are only shown (no adding, ticking or deleting). */
	let { taskID, readonly = false }: { taskID: string; readonly?: boolean } = $props();

	/** As read from the server; `items` shows the changes of this tab over it. */
	let read = $state.raw<Criterion[]>([]);
	const key = $derived(`criteria:${taskID}`);
	const items = $derived(instant.show(key, read));
	let text = $state('');
	const doneCount = $derived(items.filter((c) => c.completed).length);

	async function load() {
		read = await api.listCriteria(taskID);
	}
	/** Primitive on purpose: `taskID={task.id}` reads `task`, so a reloaded task list would rerun the effect (a needless refetch). */
	const taskKey = $derived(taskID);
	$effect(() => {
		void taskKey;
		untrack(() => attemptLoad(load));
	});
	onMount(() =>
		startLiveRefresh(async () => {
			const before = read;
			const next = await api.listCriteria(taskID);
			// A local change during the fetch makes the answer stale; the next hint reloads.
			if (read === before && !sameList(read, next)) read = next;
		}, { guardEditing: true })
	);

	function add(e: Event) {
		e.preventDefault();
		const v = text.trim();
		if (!v) return;
		text = '';
		const to = taskID;
		const line: Criterion = { id: temporaryID(), taskID: to, text: v, completed: false, version: 0 };
		void instant.run<Criterion[], Criterion>(key, {
			what: v,
			patch: (list) => [...list, line],
			send: () => api.createCriterion(to, v),
			adopt: (made) => (read = [...read.filter((x) => x.id !== made.id), made]),
			text: { key, value: v },
			created: {
				title: v,
				known: read.map((c) => c.id),
				list: async () => {
					const next = await api.listCriteria(to);
					if (to === taskID) read = next;
					return next.map((c) => ({ id: c.id, title: c.text }));
				}
			}
		});
	}
	const newest = (c: Criterion) => read.find((x) => x.id === c.id) ?? c;
	function toggle(c: Criterion) {
		const completed = !c.completed;
		void instant.run<Criterion[], Criterion>(key, {
			what: c.text,
			queue: `criterion:${c.id}`,
			patch: (list) => list.map((x) => (x.id === c.id ? { ...x, completed } : x)),
			send: () => api.updateCriterion(newest(c), { completed }),
			adopt: (saved) => (read = read.map((x) => (x.id === saved.id ? saved : x)))
		});
	}
	/** Gone for good: this one waits for the server, the key shows it. */
	let deletingID = $state<string | null>(null);
	async function remove(c: Criterion) {
		if (deletingID) return;
		deletingID = c.id;
		await attempt(async () => {
			await api.deleteCriterion(newest(c));
			read = read.filter((x) => x.id !== c.id);
		}, load);
		deletingID = null;
	}
</script>

<div class="flex flex-col gap-1">
	{#if items.length > 0}
		<p class="text-muted-foreground text-xs" data-testid="criteria-progress">
			{t('criteria.progress', { done: doneCount, total: items.length })}
		</p>
	{:else}
		<p class="text-muted-foreground text-xs">{t('criteria.empty')}</p>
	{/if}
	<ul class="flex flex-col gap-1">
		{#each items as c (c.id)}
			<li class="flex items-center gap-2 text-sm" data-testid="criterion" aria-busy={isTemporary(c.id) || undefined} inert={isTemporary(c.id)}>
				<Checkbox  class="size-4" checked={c.completed} disabled={readonly} aria-label={c.text} onchange={() => toggle(c)} />
				<span class={['flex-1', c.completed && 'text-muted-foreground line-through']}>{c.text}</span>
				{#if !readonly}<Button size="xs" variant="ghost" loading={deletingID === c.id} aria-label={t('criteria.remove', { text: c.text })} onclick={() => remove(c)}>×</Button>{/if}
			</li>
		{/each}
	</ul>
	{#if !readonly}<UnsentText name={key} empty={!text.trim()} onrestore={(refused) => (text = refused)} />
	<form class="flex gap-1" onsubmit={add}>
		<Input bind:value={text} placeholder={t('criteria.new')} aria-label={t('criteria.new')} />
		<Button type="submit" size="lg" variant="outline">{t('criteria.add')}</Button>
	</form>{/if}
</div>

<script lang="ts">
	import LoadFailed from './app/LoadFailed.svelte';
	import { Card } from '#lib/components/ui/card/index.js';
	import { onMount, untrack } from 'svelte';
	import { api, type PlanningTask } from '#lib/api.js';
	import { t, type MessageKey } from '#lib/i18n/index.js';
	import { startLiveRefresh, sameList } from '#lib/liveRefresh.js';
	import { attempt, notice } from '#lib/notice.svelte.js';
	import { browserTimeZone, sameRound, type ReadStamp } from '#lib/planning.js';
	import { readStamp, rememberView, seenView } from '#lib/viewCache.js';
	import { ui } from '#lib/ui.svelte.js';
	import { showPlanned } from '#lib/taskChanges.js';
	import { workspace } from '#lib/workspace.svelte.js';
	import TaskLine from './TaskLine.svelte';
	import Explainer from './app/Explainer.svelte';
	import EmptyState from './app/EmptyState.svelte';
	import { cardDetail } from '#lib/cardDetail.svelte.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import CircleCheck from '@lucide/svelte/icons/circle-check';

	/** A segment of "Aufgaben" (UX step 3): the page brings the heading, this view only its one-line hint. */
	let { mode, oninbox }: { mode: 'today' | 'upcoming' | 'upNext'; oninbox: () => void } = $props();
	/** An empty day still leads on: tasks without a date wait in the inbox. */
	const inboxHint = $derived(mode === 'today' ? workspace.inboxCount : 0);

	/** As read from the server; `items` shows the changes of this tab over it. */
	let read = $state.raw<PlanningTask[]>([]);
	const items = $derived(showPlanned(read));
	let loaded = $state(false);
	/** The first load failed: the list says so (with "Erneut versuchen") instead of a false empty state. */
	let failed = $state(false);
	let seq = 0;
	/** The start of the newest read of this list. */
	let asked: ReadStamp = { at: 0, writes: 0 };

	/** Only the newest answer counts; unchanged lists are not re-assigned (open details and drafts stay untouched). */
	async function fetchItems() {
		const mine = ++seq;
		const stamp = (asked = readStamp());
		const tz = browserTimeZone();
		const next = await (mode === 'today' ? api.today(tz) : mode === 'upcoming' ? api.upcoming(tz) : api.upNext(tz));
		if (mine !== seq) return;
		rememberView(`planning:${mode}`, next, stamp.writes);
		if (!sameList(read, next)) read = next;
		loaded = true;
	}
	async function load() {
		failed = false;
		failed = !(await attempt(fetchItems)) && !loaded;
		// One failure is said once: the list says it itself, so the message on top goes.
		if (failed) notice.clear();
	}
	/** Background refresh: failures keep the shown list. */
	const refresh = () => fetchItems().catch(() => undefined);

	$effect(() => {
		void mode;
		untrack(() => {
			// A list seen before stays on screen while the fresh answer is on its way.
			const seen = seenView<PlanningTask[]>(`planning:${mode}`);
			loaded = !!seen;
			read = seen ?? [];
			void load();
		});
	});
	// The shell refreshes workspace.tasks (sidebar counters) on every live tick and after local changes; reload the list
	// from the same source so counter and list cannot drift apart. Quick add bumps changeTick.
	let seenTasks = workspace.tasksRead;
	$effect(() => {
		const tasks = workspace.tasksRead;
		if (tasks === seenTasks) return;
		seenTasks = tasks;
		// Page opening and live hints read both at the same time; only cards asked for later can carry something new.
		untrack(() => sameRound(asked, workspace.tasksAsked) || void refresh());
	});
	let seenTick = ui.changeTick;
	$effect(() => {
		if (ui.changeTick === seenTick) return;
		seenTick = ui.changeTick;
		untrack(() => void refresh());
	});
	onMount(() => startLiveRefresh(refresh, { guardEditing: true }));
</script>

<section class="flex flex-col gap-3">
	<Explainer text={t(`planning.${mode}.hint` as MessageKey)} />
	{#if failed}
		<LoadFailed text={t('common.loadFailed')} onretry={load} testid="planning-failed" />
	{:else if !loaded}
		<div class="skeleton-wait flex flex-col gap-2" role="status" aria-busy="true" aria-label={t('common.loading')} data-testid="planning-loading">
			<Card loading />
			<Card loading />
		</div>
	{:else if items.length === 0}<EmptyState title={t(`planning.${mode}.empty` as MessageKey)} icon={CircleCheck}>
			{#if inboxHint > 0}<p data-testid="planning-inbox-hint">{inboxHint === 1 ? t('planning.today.inbox.one') : t('planning.today.inbox', { count: inboxHint })}</p>{/if}
			<div class="flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
				<Button variant="outline" size="sm" onclick={() => cardDetail.openDraft()} data-testid="planning-empty-add">{t('draft.open')}</Button>
				{#if inboxHint > 0}<a href="/tasks/inbox" class="text-ui-accent-ink inline-flex min-h-9 items-center font-medium underline underline-offset-2" onclick={(e) => { e.preventDefault(); oninbox(); }}>{t('planning.today.openInbox')}</a>{/if}
			</div>
		</EmptyState>{/if}
	<ul class="flex flex-col gap-2">
		{#each items as pt (pt.task.id)}
			<TaskLine task={pt.task} {pt} testid="planning-item" showProject siblings={() => items.map((x) => ({ type: 'task' as const, id: x.task.id }))} onchanged={refresh} />
		{/each}
	</ul>
</section>

<script lang="ts">
	import { untrack } from 'svelte';
	import { inboxTasks } from '#lib/counts.js';
	import { cardDetail } from '#lib/cardDetail.svelte.js';
	import { t } from '#lib/i18n/index.js';
	import { attempt, notice } from '#lib/notice.svelte.js';
	import { workspace } from '#lib/workspace.svelte.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Card } from '#lib/components/ui/card/index.js';
	import TaskLine from './TaskLine.svelte';
	import Explainer from './app/Explainer.svelte';
	import EmptyState from './app/EmptyState.svelte';
	import Inbox from '@lucide/svelte/icons/inbox';

	const items = $derived(inboxTasks(workspace.tasks));

	/** The first load failed: say so with a retry instead of placeholders that never end. */
	let failed = $state(false);
	async function load() {
		failed = false;
		failed = !(await attempt(() => workspace.ensureTasks()));
	}
	$effect(() => {
		untrack(() => void load());
	});
</script>

<section class="flex flex-col gap-3">
	<!-- Segment of "Aufgaben" (UX step 3): the page brings the heading. -->
	<Explainer text={t('inbox.hint')} />
	{#if items.length === 0}
		<!-- Before the first answer an empty list says nothing: show placeholders, not "empty". -->
		{#if workspace.tasksLoaded}<EmptyState title={t('inbox.empty')} icon={Inbox}>
				<Button variant="outline" size="sm" onclick={() => cardDetail.openDraft()} data-testid="inbox-empty-add">{t('draft.open')}</Button>
			</EmptyState>{:else if failed}
			<div class="surface-well flex flex-wrap items-center gap-3 rounded-2xl px-4 py-3 text-sm" role="alert" data-testid="inbox-failed">
				{#if !notice.text}<span>{t('common.loadFailed')}</span>{/if}
				<Button variant="outline" size="sm" onclick={load}>{t('common.retry')}</Button>
			</div>
		{:else}
			<div class="skeleton-wait flex flex-col gap-2" role="status" aria-busy="true" aria-label={t('common.loading')} data-testid="inbox-loading">
				<Card loading aria-hidden="true" />
				<Card loading aria-hidden="true" />
			</div>
		{/if}
	{/if}
	<ul class="flex flex-col gap-2">
		{#each items as task (task.id)}
			<TaskLine {task} testid="inbox-item" showProject siblings={() => items.map((x) => ({ type: 'task' as const, id: x.id }))} onchanged={() => workspace.reloadTasks()} />
		{/each}
	</ul>
</section>

<script lang="ts">
	import { inboxTasks } from '#lib/counts.js';
	import { t } from '#lib/i18n/index.js';
	import { attempt } from '#lib/notice.svelte.js';
	import { workspace } from '#lib/workspace.svelte.js';
	import TaskLine from './TaskLine.svelte';
	import Explainer from './app/Explainer.svelte';
	import EmptyState from './app/EmptyState.svelte';
	import Inbox from '@lucide/svelte/icons/inbox';

	const items = $derived(inboxTasks(workspace.tasks));

	$effect(() => {
		attempt(() => workspace.ensureTasks());
	});
</script>

<section class="flex flex-col gap-3">
	<!-- Segment of "Aufgaben" (UX step 3): the page brings the heading. -->
	<Explainer text={t('inbox.hint')} />
	{#if items.length === 0}<EmptyState title={t('inbox.empty')} icon={Inbox} />{/if}
	<ul class="flex flex-col gap-2">
		{#each items as task (task.id)}
			<TaskLine {task} testid="inbox-item" showProject siblings={() => items.map((x) => ({ type: 'task' as const, id: x.id }))} onchanged={() => workspace.reloadTasks()} />
		{/each}
	</ul>
</section>

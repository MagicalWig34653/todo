<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { Task, TaskStatus } from '#lib/api.js';
	import { t } from '#lib/i18n/index.js';
	import { cardDetail } from '#lib/cardDetail.svelte.js';
	import { openProjectRoute } from '#lib/navigate.js';
	import type { Point } from '#lib/contextMenu.js';
	import Popover from './app/Popover.svelte';
	import TaskMenuItems from './TaskMenuItems.svelte';
	import Ellipsis from '@lucide/svelte/icons/ellipsis';

	/**
	 * The "⋯" of a card in lists and on the board. Its entries are the shared card menu (TaskMenuItems, also in the card
	 * window). The trigger shows on hover or focus and always on touch screens; the row opens it on right click and long press.
	 */
	interface Props {
		task: Task;
		open?: boolean;
		/** Pointer position of a right click (see Popover). */
		at?: Point | null;
		canEdit?: boolean;
		needEdit?: string;
		onopen: () => void;
		/** Absent: no status group (a board with real columns moves cards between columns instead). */
		onstatus?: (status: TaskStatus) => void;
		/** Absent: "Löschen" opens the card window with its delete question (board). */
		ondelete?: () => void;
		/** Board only: up/down and the target columns. */
		extra?: Snippet<[() => void]>;
		class?: string;
	}
	let { task, open = $bindable(false), at = $bindable(null), canEdit = true, needEdit, onopen, onstatus, ondelete, extra, class: className }: Props = $props();
</script>

<Popover
	bind:open
	bind:at
	label={t('row.menu', { title: task.title })}
	align="end"
	testid="task-menu"
	class={className ?? 'hit-area text-muted-foreground hover:bg-accent relative inline-flex size-[min(1.75rem,28px)] shrink-0 items-center justify-center rounded-md opacity-0 group-hover/row:opacity-100 group-focus-within/row:opacity-100 focus-visible:opacity-100 aria-expanded:opacity-100 [@media(hover:none)]:opacity-100'}
>
	{#snippet trigger()}<Ellipsis class="size-4" aria-hidden="true" />{/snippet}
	{#snippet children(close)}
		<TaskMenuItems
			{task}
			{close}
			{canEdit}
			{needEdit}
			{onopen}
			onopenproject={() => openProjectRoute(task.projectID)}
			{onstatus}
			onmove={() => cardDetail.openWith(task.id, 'move')}
			ondelete={ondelete ?? (() => cardDetail.openWith(task.id, 'delete'))}
			{extra}
		/>
	{/snippet}
</Popover>

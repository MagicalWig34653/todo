<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { Task, TaskStatus } from '#lib/api.js';
	import { type MessageKey, t } from '#lib/i18n/index.js';
	import { cardDetail } from '#lib/cardDetail.svelte.js';
	import { buildCardParam } from '#lib/cardRef.js';
	import Popover from './app/Popover.svelte';
	import MenuItem from './app/MenuItem.svelte';
	import Ellipsis from '@lucide/svelte/icons/ellipsis';
	import FolderInput from '@lucide/svelte/icons/folder-input';
	import Link2 from '@lucide/svelte/icons/link-2';
	import SquareArrowOutUpRight from '@lucide/svelte/icons/square-arrow-out-up-right';
	import Trash2 from '@lucide/svelte/icons/trash-2';

	/**
	 * The one menu of a card in lists and on the board (konzept.md §4): open, copy link, (board: up/down, column), status,
	 * move to another project (in the card window, with its notes on subtasks) and delete (the row asks first).
	 * The trigger shows on hover or focus and always on touch screens; the row opens it on right click and long press.
	 */
	interface Props {
		task: Task;
		open?: boolean;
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
	let { task, open = $bindable(false), canEdit = true, needEdit, onopen, onstatus, ondelete, extra, class: className }: Props = $props();

	const STATUSES: TaskStatus[] = ['open', 'in_progress', 'in_review', 'done'];
	let copied = $state(false);

	async function copyLink(close: () => void) {
		const url = new URL(location.href);
		url.searchParams.set('card', buildCardParam({ type: 'task', id: task.id }));
		url.searchParams.delete('tab');
		try {
			await navigator.clipboard.writeText(url.origin + url.pathname + url.search.replace(/%3A/gi, ':'));
			copied = true;
		} catch {
			copied = false;
		}
		setTimeout(() => {
			copied = false;
			close();
		}, 700);
	}
	const move = () => cardDetail.openWith(task.id, 'move');
</script>

<Popover
	bind:open
	label={t('row.menu', { title: task.title })}
	align="end"
	testid="task-menu"
	class={className ?? 'hit-area text-muted-foreground hover:bg-muted relative inline-flex size-7 shrink-0 items-center justify-center rounded-md opacity-0 group-hover/row:opacity-100 group-focus-within/row:opacity-100 focus-visible:opacity-100 aria-expanded:opacity-100 [@media(hover:none)]:opacity-100'}
>
	{#snippet trigger()}<Ellipsis class="size-4" aria-hidden="true" />{/snippet}
	{#snippet children(close)}
		<MenuItem testid="task-menu-open" onclick={() => { close(); onopen(); }}><SquareArrowOutUpRight class="size-4" aria-hidden="true" />{t('row.open')}</MenuItem>
		<MenuItem testid="task-menu-link" onclick={() => copyLink(close)}><Link2 class="size-4" aria-hidden="true" />{copied ? t('card.linkCopied') : t('card.copyLink')}</MenuItem>
		{@render extra?.(close)}
		{#if onstatus}
			<p class="text-muted-foreground px-2.5 pt-2 pb-1 text-xs font-semibold" id="row-status-{task.id}">{t('board.setStatus')}</p>
			<div role="group" aria-labelledby="row-status-{task.id}">
				{#each STATUSES as s (s)}
					<MenuItem testid="task-menu-status-{s}" active={task.status === s} disabled={!canEdit} title={needEdit} onclick={() => { close(); onstatus(s); }}>{t(`status.${s}` as MessageKey)}</MenuItem>
				{/each}
			</div>
		{/if}
		{#if canEdit}
			<div class="my-1 border-t"></div>
			<MenuItem testid="task-menu-move" onclick={() => { close(); move(); }}><FolderInput class="size-4" aria-hidden="true" />{t('card.move.menu')}</MenuItem>
			<MenuItem testid="task-menu-delete" danger onclick={() => { close(); if (ondelete) ondelete(); else cardDetail.openWith(task.id, 'delete'); }}><Trash2 class="size-4" aria-hidden="true" />{t('common.delete')}</MenuItem>
		{/if}
	{/snippet}
</Popover>

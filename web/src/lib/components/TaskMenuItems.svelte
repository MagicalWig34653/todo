<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { Task, TaskStatus } from '#lib/api.js';
	import { type MessageKey, t } from '#lib/i18n/index.js';
	import { buildCardParam } from '#lib/cardRef.js';
	import MenuItem from './app/MenuItem.svelte';
	import FolderInput from '@lucide/svelte/icons/folder-input';
	import FolderOpen from '@lucide/svelte/icons/folder-open';
	import Link2 from '@lucide/svelte/icons/link-2';
	import Lock from '@lucide/svelte/icons/lock';
	import SquareArrowOutUpRight from '@lucide/svelte/icons/square-arrow-out-up-right';
	import Trash2 from '@lucide/svelte/icons/trash-2';

	/**
	 * The entries of THE card menu (konzept.md §4 "ein gemeinsames Menü"): list rows, board cards and the card window show
	 * the same items in the same order. Open (not in the card window itself), copy link, open project, board moves (`extra`),
	 * status, move to another project, delete. Without edit rights the menu says why and keeps every entry visible, disabled.
	 */
	interface Props {
		task: Task;
		close: () => void;
		canEdit?: boolean;
		/** Reason shown when editing is not allowed. */
		needEdit?: string;
		/** Absent in the card window (it is the card). */
		onopen?: () => void;
		onopenproject?: () => void;
		/** Absent: no status group (a board with real columns moves cards between columns instead). */
		onstatus?: (status: TaskStatus) => void;
		onmove: () => void;
		ondelete: () => void;
		/** Board only: up/down and the target columns. */
		extra?: Snippet<[() => void]>;
	}
	let { task, close, canEdit = true, needEdit, onopen, onopenproject, onstatus, onmove, ondelete, extra }: Props = $props();

	const STATUSES: TaskStatus[] = ['open', 'in_progress', 'in_review', 'done'];
	let copied = $state(false);

	async function copyLink() {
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
	const run = (fn: () => void) => () => {
		close();
		fn();
	};
</script>

{#if !canEdit && needEdit}
	<p class="text-muted-foreground flex items-start gap-2 px-2.5 pt-1 pb-2 text-xs" data-testid="task-menu-readonly">
		<Lock class="mt-px size-3.5 shrink-0" aria-hidden="true" />{needEdit}
	</p>
{/if}
{#if onopen}
	<MenuItem testid="task-menu-open" onclick={run(onopen)}><SquareArrowOutUpRight class="size-4" aria-hidden="true" />{t('row.open')}</MenuItem>
{/if}
<MenuItem testid="task-menu-link" onclick={copyLink}><Link2 class="size-4" aria-hidden="true" />{copied ? t('card.linkCopied') : t('card.copyLink')}</MenuItem>
{#if onopenproject}
	<MenuItem testid="task-menu-project" onclick={run(onopenproject)}><FolderOpen class="size-4" aria-hidden="true" />{t('card.openProject')}</MenuItem>
{/if}
{@render extra?.(close)}
{#if onstatus}
	<p class="text-muted-foreground px-2.5 pt-2 pb-1 text-xs font-semibold" id="row-status-{task.id}">{t('board.setStatus')}</p>
	<div role="group" aria-labelledby="row-status-{task.id}">
		{#each STATUSES as s (s)}
			<MenuItem testid="task-menu-status-{s}" pressed={task.status === s} active={task.status === s} disabled={!canEdit} onclick={run(() => onstatus(s))}>{t(`status.${s}` as MessageKey)}</MenuItem>
		{/each}
	</div>
{/if}
<div class="my-1 border-t"></div>
<MenuItem testid="task-menu-move" disabled={!canEdit} onclick={run(onmove)}><FolderInput class="size-4" aria-hidden="true" />{t('card.move.menu')}</MenuItem>
<MenuItem testid="task-menu-delete" danger disabled={!canEdit} onclick={run(ondelete)}><Trash2 class="size-4" aria-hidden="true" />{t('common.delete')}</MenuItem>

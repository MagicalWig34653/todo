<script lang="ts">
	import { t } from '#lib/i18n/index.js';
	import { cardDetail } from '#lib/cardDetail.svelte.js';
	import { formatUndoRemaining, undoRemainingMs } from '#lib/reviewUndo.js';
	import { undoStack } from '#lib/undoStack.svelte.js';
	import { isEditableTarget, isMac, isUndoShortcut } from '#lib/undoKeys.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import Check from '@lucide/svelte/icons/check';
	import Undo2 from '@lucide/svelte/icons/undo-2';

	/**
	 * The one "Rückgängig" toast (card 0261A61C): shows the latest action that can still be taken back, with the time left.
	 * Outside the card window there is one in the Workspace (`inCard` false); inside it the large card dialog makes the page
	 * behind inert, so the dialog carries its own. Entries with their own bar in the card (review decision) stay out of the latter.
	 * The Workspace instance also listens for Cmd+Z / Ctrl+Z (`shortcut`), never in text fields.
	 */
	let { inCard = false, shortcut = false }: { inCard?: boolean; shortcut?: boolean } = $props();

	const entry = $derived(undoStack.current);
	const shown = $derived(entry && (inCard ? !entry.inline : !cardDetail.visible) ? entry : null);

	function onkeydown(e: KeyboardEvent) {
		if (!shortcut || e.defaultPrevented || e.isComposing || !isUndoShortcut(e, isMac()) || isEditableTarget(e.target) || !undoStack.current) return;
		e.preventDefault();
		void undoStack.undo();
	}
</script>

<svelte:window {onkeydown} />

{#if shown}
	<div
		class="bg-card text-card-foreground fixed inset-x-4 bottom-[calc(5rem+var(--tabbar-extra)+var(--safe-bottom))] z-[70] mx-auto flex w-fit max-w-[calc(100vw-2rem)] flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border px-3 py-2 shadow-lg menu:bottom-4"
		role="status"
		data-testid="undo-toast"
	>
		<span class="inline-flex min-w-0 items-center gap-1.5 text-sm font-medium" data-testid="undo-message"><Check class="text-success size-4 shrink-0" aria-hidden="true" /><span class="break-words">{shown.message}</span></span>
		<Button size="sm" variant="outline" disabled={undoStack.busy} data-testid="undo-button" aria-keyshortcuts={isMac() ? 'Meta+Z' : 'Control+Z'} onclick={() => undoStack.undo()}>
			<Undo2 class="size-3.5" aria-hidden="true" />{t('cc.review.undo')}
		</Button>
		<span class="text-muted-foreground text-xs tabular-nums" data-testid="undo-time">{t('cc.review.undoLeft', { time: formatUndoRemaining(undoRemainingMs(shown.until, undoStack.now)) })}</span>
	</div>
{/if}

<script lang="ts">
	import { t } from '#lib/i18n/index.js';
	import { cardDetail } from '#lib/cardDetail.svelte.js';
	import { undoRemainingMs } from '#lib/reviewUndo.js';
	import { reviewUndo } from '#lib/reviewUndo.svelte.js';
	import { Toast } from '#lib/components/ui/toast/index.js';
	import ReviewUndoBar from './ReviewUndoBar.svelte';

	/**
	 * The undo banner of the PWA, right after a decision outside the card window (inside it, the result section carries the
	 * same bar with the full server window). Card 4411DBA1: one line with a short text and "Rückgängig", above the tab bar
	 * and the safe area, gone after 30 s (`bannerUntil`).
	 */
	let now = $state(Date.now());
	const timer = setInterval(() => (now = Date.now()), 1000);
	$effect(() => () => clearInterval(timer));
	$effect(() => {
		if (reviewUndo.until && undoRemainingMs(reviewUndo.until, now) <= 0) reviewUndo.clear();
	});
</script>

{#if reviewUndo.taskID && reviewUndo.until && !cardDetail.visible}
	<Toast class="fixed inset-x-3 bottom-[calc(4.25rem+var(--tabbar-extra)+var(--safe-bottom))] z-50 mx-auto max-w-[calc(100vw-1.5rem)] menu:bottom-4" data-testid="review-undo-toast">
		<span class="line-clamp-1" data-testid="review-undo-message">{reviewUndo.message ?? t('cc.review.decided')}</span>
		{#snippet action()}<ReviewUndoBar taskID={reviewUndo.taskID!} until={reviewUndo.until!} compact />{/snippet}
	</Toast>
{/if}

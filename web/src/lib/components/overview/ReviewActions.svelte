<script lang="ts">
	import { LockNote } from '#lib/components/ui/lock-note/index.js';
	import { decideLock } from '#lib/lockSentences.js';
	import { auth } from '#lib/auth.svelte.js';
	import { workspace } from '#lib/workspace.svelte.js';
	import { untrack } from 'svelte';
	import { api, type Review } from '#lib/api.js';
	import { decisionNeedsNote, type ReviewDecision } from '#lib/commandCenter.js';
	import { t } from '#lib/i18n/index.js';
	import { attempt } from '#lib/notice.svelte.js';
	import { settle, settleKey } from '#lib/settle.svelte.js';
	import { decisionLocked, hasReviewText, LOCKED_BUTTON } from '#lib/reviewNoteLock.js';
	import { reviewUndo } from '#lib/reviewUndo.svelte.js';
	import { chosenText, variantsOf } from '#lib/reviewVariants.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import ChatField from '../card/ChatField.svelte';
	import ReviewVariants from './ReviewVariants.svelte';

	/** The two decisions of a pending review: the one set of controls for every place that offers them. */
	interface Props {
		taskID: string;
		/** The review's project: its mark in the sidebar goes at once. */
		projectID?: string | null;
		/** Offered variants (card 1D9C8B0C): "Freigeben" is replaced by one "Wählen" per variant. Absent or malformed = a plain review. */
		variants?: unknown;
		/** The named reviewer, if the review is for one person. */
		reviewerID?: string | null;
		reviewerName?: string | null;
		/** A review of a local runner job: deciding it continues an agent run. */
		runner?: boolean;
		ondecided: () => void | Promise<void>;
		/** Whether the note field holds text (false again when this entry goes away): the bulk bar locks with it. */
		onnotetext?: (hasText: boolean) => void;
	}
	let { taskID, projectID, variants: rawVariants, reviewerID, reviewerName, runner = false, ondecided, onnotetext }: Props = $props();

	/** Why this account cannot decide; the variants are then read-only and the sentence stands where the buttons would. */
	const lock = $derived(decideLock(workspace.projects.find((p) => p.id === projectID), { kind: 'review', runner, reviewerID, reviewerName, meID: auth.user?.id }));

	const uid = $props.id();
	let note = $state('');
	/** Text in the field is a change request: nothing accepts the review then (card 05B87E9E). */
	const locked = $derived(hasReviewText(note));
	$effect(() => {
		const hasText = locked;
		untrack(() => onnotetext?.(hasText));
		return () => untrack(() => onnotetext?.(false));
	});
	let busy = $state(false);
	let needNote = $state(false);
	let choosing = $state<string | null>(null);
	const variants = $derived(variantsOf({ variants: rawVariants }));
	async function decide(decision: ReviewDecision, variantID?: string) {
		if (busy || decisionLocked(decision, note)) return;
		if (decisionNeedsNote(decision, note)) {
			needNote = true;
			return;
		}
		needNote = false;
		busy = true;
		choosing = variantID ?? null;
		let decided: Review | undefined;
		const picked = variantID ? variants.find((v) => v.id === variantID) : undefined;
		const confirmation = picked ? t('settle.chosen', { variant: picked.label }) : t(decision === 'accept' ? 'settle.accepted' : 'settle.changes');
		// Confirmed at once, the card collapses while the server decides; a failure brings it back (card E6895483).
		const key = settleKey.review(taskID);
		const ok = await settle.run(key, confirmation, () =>
			attempt(async () => {
				decided = await api.decideReview(taskID, decision, note.trim(), variantID);
			}),
			undefined,
			projectID ?? undefined
		);
		busy = false;
		choosing = null;
		if (ok) {
			note = '';
			reviewUndo.offer(taskID, decided?.undoUntil, picked ? chosenText({ variants, chosenVariantID: picked.id }) : null);
		}
		// Also after a conflict (already decided elsewhere): show the real state.
		await ondecided();
		settle.release(key);
	}
</script>

{#if variants.length > 0}
	<ReviewVariants {taskID} {variants} {busy} {choosing} {locked} readonly={!!lock} onchoose={(id) => decide('accept', id)} />
{/if}
{#if lock}
	{#if variants.length === 0}
		<Button type="button" class={['min-w-40 self-end max-sm:w-full max-sm:self-stretch', LOCKED_BUTTON]} size="lg" disabled aria-describedby="{uid}-denied" data-testid="review-accept">{t('cc.review.accept')}</Button>
	{/if}
	<div id="{uid}-denied"><LockNote testid="review-lock" sentence={lock} /></div>
{:else}
<form
	class="flex min-w-0 flex-col gap-1.5"
	onsubmit={(e) => {
		e.preventDefault();
		decide('request_changes');
	}}
>
	<ChatField
		bind:value={note}
		enterSends={false}
		maxlength={4000}
		busy={busy}
		canSend={true}
		onsend={() => decide('request_changes')}
		placeholder={t('cc.review.note')}
		label={t('cc.review.note')}
		sendLabel={t('cc.review.changes')}
		fieldTestid="review-note"
		sendTestid="review-changes"
	/>
	{#if needNote}<p class="text-destructive px-4 text-xs" role="alert">{t('cc.review.noteRequired')}</p>{/if}
	<div class="flex flex-wrap items-center justify-between gap-2 px-1">
		<p class="text-muted-foreground text-xs">{t('cc.review.sendHint')}</p>
		{#if variants.length === 0}
			<div class="flex flex-col items-end max-sm:w-full max-sm:items-center">
				<Button
					type="button"
					class={['min-w-40 max-sm:w-full', locked && LOCKED_BUTTON]}
					size="lg"
					disabled={busy || locked}
					aria-describedby={locked ? `${uid}-lock` : undefined}
					data-testid="review-accept"
					onclick={() => decide('accept')}>{t('cc.review.accept')}</Button
				>
				<p id="{uid}-lock" class={['text-xs font-medium', locked && 'mt-1']} aria-live="polite" data-testid="review-lock-hint">{locked ? t('cc.review.lock.hint') : ''}</p>
			</div>
		{/if}
	</div>
</form>
{/if}

<script lang="ts">
	import { untrack } from 'svelte';
	import Timestamp from '../Timestamp.svelte';
	import { api, type Review } from '#lib/api.js';
	import { roleOf } from '#lib/access.js';
	import { mayDecideReview } from '#lib/assignment.js';
	import { auth } from '#lib/auth.svelte.js';
	import { workspace } from '#lib/workspace.svelte.js';
	import Responsibility from '../Responsibility.svelte';
	import { decisionNeedsNote, type ReviewDecision } from '#lib/commandCenter.js';
	import { t } from '#lib/i18n/index.js';
	import { attempt } from '#lib/notice.svelte.js';
	import { settle, settleKey } from '#lib/settle.svelte.js';
	import { decisionLocked, hasReviewText, LOCKED_BUTTON } from '#lib/reviewNoteLock.js';
	import { reviewUndo } from '#lib/reviewUndo.svelte.js';
	import { chosenText, variantsOf } from '#lib/reviewVariants.js';
	import ReviewFiles from './ReviewFiles.svelte';
	import ReviewVariants from './ReviewVariants.svelte';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Card } from '#lib/components/ui/card/index.js';
	import ChatField from '../card/ChatField.svelte';
	import Markdown from '../card/Markdown.svelte';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import ClipboardCheck from '@lucide/svelte/icons/clipboard-check';

	/** A pending review: summary, optional note and the two decisions. */
	interface Props {
		createdAt?: string | null;
		decidedAt?: string | null;
		taskID: string;
		summary: string;
		requestedBy?: string | null;
		context?: string;
		/** The brain recommended this review (derived by the server). */
		brainRecommended?: boolean;
		/** Render the summary's bullet points and emphasis (card detail) instead of plain text. */
		markdown?: boolean;
		/** Opens the card detail; renders a button inside the card. */
		onopen?: () => void;
		/** Offered variants (card 1D9C8B0C): "Freigeben" is replaced by one "Wählen" per variant. Absent or malformed = a plain review. */
		variants?: unknown;
		/** The attachments the review names (card 4667F414): only these are shown here. */
		attachmentIDs?: string[] | null;
		/** The pending review's ID, project and named person: who may decide and whom it can be handed to. */
		reviewID?: string;
		projectID?: string | null;
		reviewerID?: string | null;
		assigneeName?: string | null;
		/** A review of a local runner job: it cannot be handed over. */
		runner?: boolean;
		ondecided: () => void | Promise<void>;
		/** In a personal list the card leaves at once when it is handed to somebody else. */
		handoverLeaves?: boolean;
		/** Whether the note field holds text (false again when this entry goes away): the bulk bar locks with it. */
		onnotetext?: (hasText: boolean) => void;
	}
	let { createdAt, decidedAt, taskID, summary, requestedBy, context, brainRecommended = false, markdown = false, onopen, variants: rawVariants, attachmentIDs, reviewID, projectID, reviewerID, assigneeName, runner = false, ondecided, onnotetext, handoverLeaves = false }: Props = $props();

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
	/** A named review belongs to that person (and the project management): others only see who decides. */
	const mayDecide = $derived.by(() => {
		const project = workspace.projects.find((p) => p.id === projectID);
		return mayDecideReview(reviewerID, auth.user?.id, project ? roleOf(project) : 'read');
	});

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
			})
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

<Card class="flex flex-col gap-3 text-sm" data-testid="review" data-task-id={taskID}>
	<div class="min-w-0">
		<Badge variant="warning" class="mb-1.5"><ClipboardCheck aria-hidden="true" />{t('forYou.kind.review')}</Badge>
		{#if context}<p class="text-muted-foreground mb-0.5 text-xs">{context}</p>{/if}
			{#if requestedBy}<p class="text-muted-foreground text-xs">{t('cc.review.title', { who: requestedBy })}</p>{/if}
			<p class="text-muted-foreground text-xs"><Timestamp value={createdAt} label="time.requested" />{#if decidedAt}{' · '}<Timestamp value={decidedAt} label="time.decided" />{/if}</p>
			{#if brainRecommended}<Badge variant="accent" class="my-1" data-testid="review-brain-badge">{t('cc.review.brain')}</Badge>{/if}
			{#if variants.length > 0}<Badge variant="warning" class="my-1" data-testid="review-choice-badge">{t('cc.review.variants.badge')}</Badge>{/if}
			{#if markdown}
				<div data-testid="review-summary"><Markdown text={summary} /></div>
			{:else}
				<p class="break-words whitespace-pre-wrap" data-testid="review-summary">{summary}</p>
			{/if}
		</div>
	{#if attachmentIDs?.length}
		<ReviewFiles {taskID} ids={attachmentIDs} />
	{/if}
	{#if reviewID}
		<Responsibility kind="review" id={reviewID} {projectID} assigneeID={reviewerID} {assigneeName} {runner} leaveKey={handoverLeaves ? settleKey.review(taskID) : undefined} onchanged={ondecided} />
	{/if}
	{#if variants.length > 0}
		<ReviewVariants {taskID} {variants} {busy} {choosing} {locked} readonly={!mayDecide} onchoose={(id) => decide('accept', id)} />
	{/if}
	{#if mayDecide}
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
	{#if onopen}
		<div class="-mx-4 -mb-4 flex border-t px-2.5 py-1.5">
			<Button variant="ghost" size="sm" class="text-ui-accent-ink ml-auto max-sm:w-full max-sm:justify-between" data-testid="card-open" onclick={onopen}>{t('cc.card.open')}<ChevronRight class="size-4" aria-hidden="true" /></Button>
		</div>
	{/if}
</Card>

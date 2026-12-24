<script lang="ts">
	import Timestamp from '../Timestamp.svelte';
	import { api, type Review } from '#lib/api.js';
	import { roleOf } from '#lib/access.js';
	import { mayDecideReview } from '#lib/assignment.js';
	import { auth } from '#lib/auth.svelte.js';
	import { workspace } from '#lib/workspace.svelte.js';
	import Responsibility from '../Responsibility.svelte';
	import { t } from '#lib/i18n/index.js';
	import { settleKey } from '#lib/settle.svelte.js';
	import { variantsOf } from '#lib/reviewVariants.js';
	import ReviewActions from './ReviewActions.svelte';
	import ReviewFiles from './ReviewFiles.svelte';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import { Status } from '#lib/components/ui/status/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Card } from '#lib/components/ui/card/index.js';
	import Markdown from '../card/Markdown.svelte';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';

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
		/** Stripes: there is something to look at ("Für dich"). */
		hatched?: boolean;
		/** Whether the note field holds text (false again when this entry goes away): the bulk bar locks with it. */
		onnotetext?: (hasText: boolean) => void;
	}
	let { createdAt, decidedAt, taskID, summary, requestedBy, context, brainRecommended = false, markdown = false, onopen, variants: rawVariants, attachmentIDs, reviewID, projectID, reviewerID, assigneeName, runner = false, ondecided, onnotetext, handoverLeaves = false, hatched = false }: Props = $props();

	const variants = $derived(variantsOf({ variants: rawVariants }));
	/** A named review belongs to that person (and the project management): others only see who decides. */
	const mayDecide = $derived.by(() => {
		const project = workspace.projects.find((p) => p.id === projectID);
		return mayDecideReview(reviewerID, auth.user?.id, project ? roleOf(project) : 'read');
	});
</script>

<Card {hatched} class="flex flex-col gap-2 p-3 text-sm" data-testid="review" data-task-id={taskID}>
	<div class="min-w-0">
		<Status state="waiting" class="mb-1.5">{t('forYou.kind.review')}</Status>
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
	<ReviewActions {projectID} {taskID} variants={rawVariants} {mayDecide} {ondecided} {onnotetext} />
	{#if onopen}
		<div class="-mx-3 -mb-3 flex border-t px-2 py-1">
			<Button variant="ghost" size="sm" class="text-ui-accent-ink ml-auto max-sm:w-full max-sm:justify-between" data-testid="card-open" onclick={onopen}>{t('cc.card.open')}<ChevronRight class="size-4" aria-hidden="true" /></Button>
		</div>
	{/if}
</Card>

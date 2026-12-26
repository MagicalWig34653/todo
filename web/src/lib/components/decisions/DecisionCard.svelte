<script lang="ts">
	import type { DecisionItem } from '#lib/decisionStack.js';
	import { yesNo } from '#lib/decisionStack.js';
	import type { ForYouImage } from '#lib/forYou.js';
	import { t } from '#lib/i18n/index.js';
	import { previewText } from '#lib/previewText.js';
	import { LOCKED_BUTTON } from '#lib/reviewNoteLock.js';
	import { variantsOf } from '#lib/reviewVariants.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Card } from '#lib/components/ui/card/index.js';
	import { Status } from '#lib/components/ui/status/index.js';
	import { Choices } from '#lib/components/ui/question/index.js';
	import ChatField from '../card/ChatField.svelte';
	import Markdown from '../card/Markdown.svelte';
	import ReviewFiles from '../overview/ReviewFiles.svelte';
	import ReviewVariants from '../overview/ReviewVariants.svelte';
	import PhoneEntryButton from '../PhoneEntryButton.svelte';
	import Responsibility from '../Responsibility.svelte';
	import Timestamp from '../Timestamp.svelte';
	import ArrowDown from '@lucide/svelte/icons/arrow-down';

	/** One entry of the decision stack: picture, question, recommendation and the keys that answer it. */
	export type ReplyMode = 'answer' | 'comment' | 'changes';

	interface Props {
		item: DecisionItem;
		draft: string;
		mode: ReplyMode | null;
		/** A comment is on its way. */
		sending?: boolean;
		onmode: (mode: ReplyMode | null) => void;
		/** "Ja" and "Nein" where they exist, an option of a question, a variant, the approval of a plan. */
		onyes: () => void;
		onno: () => void;
		onoption: (option: string) => void;
		onvariant: (variantID: string) => void;
		onapprove: () => void;
		onsend: () => void;
		onlater: () => void;
		onopen: () => void;
		onzoom: (image: ForYouImage) => void;
		onchanged: () => void | Promise<void>;
	}
	let { item, draft = $bindable(), mode, sending = false, onmode, onyes, onno, onoption, onvariant, onapprove, onsend, onlater, onopen, onzoom, onchanged }: Props = $props();

	const uid = $props.id();
	const pair = $derived(yesNo(item));
	const variants = $derived(variantsOf({ variants: item.variants }));
	/** Text in the field of a review or plan is meant as a change request: nothing accepts it then (card 05B87E9E). */
	const locked = $derived(item.kind !== 'question' && draft.trim() !== '');
	/** Read out with a locked key; variants bring their own hint. */
	const lockHint = $derived(locked && !variants.length ? `${uid}-lock` : undefined);
	/** A question without options is answered by writing. */
	const free = $derived(item.kind === 'question' && item.options.length === 0);
	const field = $derived<ReplyMode | null>(mode ?? (free ? 'answer' : null));
	/** The files of a review and the pictures of its variants have their own tiles: nothing is shown twice. */
	const pictures = $derived(item.attachmentIDs?.length || variants.length ? [] : item.images);
	const fieldLabel = $derived(
		field === 'changes' ? t(item.kind === 'plan' ? 'stack.field.planChanges' : 'stack.field.changes') : field === 'comment' ? t('stack.field.comment') : item.options.length ? t('cc.question.ownAnswer') : t('cc.question.answerPlaceholder')
	);
	const who = $derived(item.kind === 'plan' ? null : { kind: item.kind as 'question' | 'review', id: (item.questionID ?? item.reviewID)! });
</script>

<Card role="article" class="flex flex-col gap-3 text-sm" data-testid="decision-card" data-kind={item.kind} data-id={item.id} aria-labelledby="{uid}-title">
	<div class="flex min-w-0 flex-col gap-1" data-swipe-handle>
		<div class="flex flex-wrap items-center justify-between gap-2">
			<Status state="waiting">{t(`forYou.kind.${item.kind}`)}</Status>
			<span class="text-muted-foreground text-xs" data-tabular><Timestamp value={item.createdAt} label={item.kind === 'question' ? 'time.asked' : 'time.requested'} /></span>
		</div>
		<p class="text-muted-foreground text-xs [overflow-wrap:anywhere]">{item.projectName} · {item.taskTitle}</p>
		{#if item.waitingAgents > 0 || item.blocking}
			<p class="text-xs font-semibold" data-testid="decision-waiting">
				{[item.waitingAgents > 0 ? t(item.waitingAgents === 1 ? 'stack.waiting.one' : 'stack.waiting.many', { count: item.waitingAgents }) : '', item.blocking ? t('cc.question.blocking') : ''].filter(Boolean).join(' · ')}
			</p>
		{/if}
		{#if pictures.length}
			<div class="mt-1 flex gap-2 overflow-x-auto" data-testid="decision-pictures">
				{#each pictures as image (image.attachmentID)}
					<Button variant="ghost" class={['surface-well h-auto overflow-hidden rounded-xl p-1', pictures.length > 1 ? 'shrink-0' : 'max-w-full min-w-0']} aria-label="{t('forYou.image')}: {image.label ?? image.filename}" onclick={() => onzoom(image)}>
						<img src={image.previewURL} alt={image.label ?? image.filename} draggable="false" class={['rounded-lg object-contain', pictures.length > 1 ? 'h-40 w-56 max-w-[65vw]' : 'max-h-64 w-full max-sm:max-h-40']} />
					</Button>
				{/each}
			</div>
		{/if}
	</div>

	<!-- A long text scrolls inside the card, so the keys stay close. -->
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<div id="{uid}-title" class="max-h-[40vh] min-w-0 overflow-y-auto leading-snug font-semibold [overflow-wrap:anywhere]" tabindex="0" data-testid="decision-title">
		<Markdown class="text-base!" text={item.title} ordered />
		{#if item.detail}<p class="text-muted-foreground font-normal">{previewText(item.detail)}</p>{/if}
	</div>
	{#if item.recommendation}
		<p class="surface-well rounded-xl px-3 py-2 [overflow-wrap:anywhere]" data-testid="decision-recommendation"><span class="label-mono">{t('stack.recommendation')}</span> {previewText(item.recommendation)}</p>
	{/if}

	{#if who}
		<Responsibility kind={who.kind} id={who.id} projectID={item.projectID} assigneeID={item.assigneeID} assigneeName={item.assigneeName} {onchanged} />
	{/if}
	{#if item.kind === 'review' && item.attachmentIDs?.length}
		<div data-no-swipe><ReviewFiles taskID={item.taskID} ids={item.attachmentIDs} /></div>
	{/if}
	{#if variants.length}
		<div data-no-swipe><ReviewVariants taskID={item.taskID} {variants} {locked} onchoose={onvariant} /></div>
	{/if}
	{#if item.kind === 'question' && item.options.length && !pair}
		<Choices items={item.options.map((o, i) => ({ key: o, label: o, primary: i === 0 }))} onpick={onoption} label={t('cc.question.pick')} testid="decision-option" />
	{/if}
	{#if item.tapOnly}<p class="text-muted-foreground text-xs" data-testid="decision-tap-only">{t('stack.tapOnly')}</p>{/if}

	{#if field}
		<form
			class="flex flex-col gap-1"
			onsubmit={(e) => {
				e.preventDefault();
				onsend();
			}}
		>
			<ChatField bind:value={draft} enterSends={false} maxlength={4000} busy={sending} canSend={draft.trim() !== ''} {onsend} placeholder={fieldLabel} label={fieldLabel} sendLabel={field === 'changes' ? t('cc.review.changes') : t('cc.question.send')} fieldTestid="decision-field" sendTestid="decision-send" />
		</form>
	{/if}

	{#if lockHint}<p id={lockHint} class="text-xs font-medium" role="status">{t('cc.review.lock.hint')}</p>{/if}

	<div class="flex flex-wrap gap-2" data-testid="decision-keys">
		{#if pair}
			<!-- Left is "Nein", right is "Ja", as the swipe. -->
			<Button variant="outline" size="lg" class="h-auto min-h-12 min-w-0 flex-1 whitespace-normal" data-testid="decision-no" aria-keyshortcuts="N" onclick={onno}>{item.kind === 'review' ? t('cc.review.changes') : pair.no}</Button>
		{:else if item.kind !== 'question'}
			<Button variant="outline" size="lg" class="h-auto min-h-12 min-w-0 flex-1 whitespace-normal" data-testid="decision-changes" onclick={() => onmode(mode === 'changes' ? null : 'changes')} aria-expanded={mode === 'changes'}>{t('cc.review.changes')}</Button>
		{/if}
		<Button variant="ghost" size="lg" class="h-auto min-h-12" data-testid="decision-later" aria-keyshortcuts="S" onclick={onlater}><ArrowDown aria-hidden="true" />{t('stack.later')}</Button>
		{#if pair}
			<Button size="lg" class={['h-auto min-h-12 min-w-0 flex-1 whitespace-normal', locked && LOCKED_BUTTON]} disabled={locked} aria-describedby={lockHint} data-testid="decision-yes" aria-keyshortcuts="J" onclick={onyes}>{item.kind === 'review' ? t('cc.review.accept') : pair.yes}</Button>
		{:else if item.kind === 'review' && variants.length === 0}
			<Button size="lg" class={['h-auto min-h-12 min-w-0 flex-1 whitespace-normal', locked && LOCKED_BUTTON]} disabled={locked} aria-describedby={lockHint} data-testid="decision-accept" onclick={onyes}>{t('cc.review.accept')}</Button>
		{:else if item.kind === 'plan'}
			<Button size="lg" class={['h-auto min-h-12 min-w-0 flex-1 whitespace-normal', locked && LOCKED_BUTTON]} disabled={locked} aria-describedby={lockHint} data-testid="decision-approve" onclick={onapprove}>{t('stack.approvePlan')}</Button>
		{/if}
	</div>

	<div class="-mx-4 -mb-4 flex flex-wrap items-center gap-1 border-t px-2.5 py-1.5" data-no-swipe>
		{#if !free}
			<Button variant="ghost" size="sm" data-testid="decision-reply" aria-keyshortcuts="A" aria-expanded={field === (item.kind === 'question' ? 'answer' : 'comment')} onclick={() => onmode(field === (item.kind === 'question' ? 'answer' : 'comment') ? null : item.kind === 'question' ? 'answer' : 'comment')}>{t('stack.reply')}</Button>
		{/if}
		{#if item.kind === 'question' && item.questionID}<PhoneEntryButton variant="card" focus={{ kind: 'question', id: item.questionID }} />{/if}
		<Button variant="ghost" size="sm" class="text-ui-accent-ink ml-auto" data-testid="decision-open" onclick={onopen}>{t('cc.card.open')}</Button>
	</div>
</Card>

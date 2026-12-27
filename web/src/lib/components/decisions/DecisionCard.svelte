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
	import { SwipeDeck } from '#lib/components/ui/swipe-deck/index.js';
	import { Textarea } from '#lib/components/ui/textarea/index.js';
	import Markdown from '../card/Markdown.svelte';
	import ReviewFiles from '../overview/ReviewFiles.svelte';
	import ReviewVariants from '../overview/ReviewVariants.svelte';
	import PhoneEntryButton from '../PhoneEntryButton.svelte';
	import Responsibility from '../Responsibility.svelte';
	import Timestamp from '../Timestamp.svelte';

	/**
	 * One entry of the decision stack, laid out as the design template: the card with its picture and question can be swiped,
	 * the keys that answer it stand below. Nothing inside the card scrolls on its own, so a finger can swipe on text and
	 * picture alike.
	 */
	export type ReplyMode = 'answer' | 'comment' | 'changes';

	interface Props {
		item: DecisionItem;
		draft: string;
		mode: ReplyMode | null;
		/** A comment is on its way. */
		sending?: boolean;
		/** Cards behind this one. */
		behind: number;
		/** What a swipe does; a direction without a word does nothing. */
		labels: { yes?: string; no?: string; later?: string };
		onswipe: (action: 'yes' | 'no' | 'later') => void;
		canUndo: boolean;
		onundo: () => void;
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
		onzoom: (images: ForYouImage[]) => void;
		onchanged: () => void | Promise<void>;
	}
	let { item, draft = $bindable(), mode, sending = false, behind, labels, onswipe, canUndo, onundo, onmode, onyes, onno, onoption, onvariant, onapprove, onsend, onlater, onopen, onzoom, onchanged }: Props = $props();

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
	const replyMode = $derived<ReplyMode>(item.kind === 'question' ? 'answer' : 'comment');
	/** Variants have their own tiles. Files of a review stay as tiles only where the screen cannot show all of them. */
	const covered = $derived((item.attachmentIDs ?? []).every((id) => item.images.some((i) => i.attachmentID === id)));
	const pictures = $derived(variants.length || !covered ? [] : item.images);
	const fieldLabel = $derived(
		field === 'changes' ? t(item.kind === 'plan' ? 'stack.field.planChanges' : 'stack.field.changes') : field === 'comment' ? t('stack.field.comment') : t('stack.field.answer')
	);
	const who = $derived(item.kind === 'plan' ? null : { kind: item.kind as 'question' | 'review', id: (item.questionID ?? item.reviewID)! });
	const options = $derived(item.kind === 'question' && !pair ? item.options : []);
	/** Long option texts take a row each. */
	const stacked = $derived(options.length > 4 || options.some((o) => o.length > 24));

	let expanded = $state(false);
	let textHeight = $state(0);
	/** 10rem: what the collapsed text shows. */
	const long = $derived(textHeight > 164);
	const keyClass = 'h-auto min-h-13.5 min-w-0 gap-1.5 px-2 py-2 whitespace-normal [overflow-wrap:anywhere]';
</script>

{#snippet dot(tone: 'yes' | 'no')}
	<span class={['size-2.5 shrink-0 rounded-full', tone === 'yes' ? 'bg-success-fill' : 'bg-destructive']} aria-hidden="true"></span>
{/snippet}

<div role="article" class="flex min-w-0 flex-col gap-3 text-sm" data-testid="decision-card" data-kind={item.kind} data-id={item.id} aria-labelledby="{uid}-title">
	<SwipeDeck {behind} {labels} {onswipe}>
		<Card class="flex flex-col rounded-[1.625rem] p-2">
			{#if pictures.length}
				<div class="surface-screen relative h-36 overflow-clip rounded-[1.1875rem] sm:h-59" data-testid="decision-pictures">
					<Button variant="ghost" class="block h-full w-full rounded-none p-0 hover:bg-transparent" aria-label="{t('forYou.image')}: {pictures[0].label ?? pictures[0].filename}" onclick={() => onzoom(pictures)}>
						<img src={pictures[0].previewURL} alt={pictures[0].label ?? pictures[0].filename} draggable="false" class="h-full w-full object-contain" />
					</Button>
					{#if pictures.length > 1}
						<span class="surface-screen pointer-events-none absolute right-2 bottom-2 rounded-lg px-2 py-1 text-xs" data-testid="decision-picture-count">{t('stack.pictures', { count: pictures.length })}</span>
					{/if}
				</div>
			{/if}
			<div class="flex min-w-0 flex-col gap-2 px-2 pt-3 pb-1.5 [overflow-wrap:anywhere] pointer-coarse:select-none">
				<div class="flex min-w-0 flex-col gap-1" data-swipe-handle>
					<div class="text-muted-foreground flex flex-wrap items-start justify-between gap-x-2 text-xs">
						<p class="min-w-0">{t(`forYou.kind.${item.kind}`)} · {item.projectName} · {item.taskTitle}</p>
						<span data-tabular><Timestamp value={item.createdAt} label={item.kind === 'question' ? 'time.asked' : 'time.requested'} /></span>
					</div>
					{#if item.alarm}<Status state="late" class="self-start">{t('question.alarm')}</Status>{/if}
					{#if item.waitingAgents > 0 || item.blocking}
						<p class="text-xs font-semibold" data-testid="decision-waiting">
							{[item.waitingAgents > 0 ? t(item.waitingAgents === 1 ? 'stack.waiting.one' : 'stack.waiting.many', { count: item.waitingAgents }) : '', item.blocking ? t('cc.question.blocking') : ''].filter(Boolean).join(' · ')}
						</p>
					{/if}
				</div>
				<div id="{uid}-text" data-testid="decision-text" class={['min-w-0', !expanded && 'max-h-40 overflow-clip']}>
					<div class="flex flex-col gap-2" bind:clientHeight={textHeight}>
						<div id="{uid}-title" class="leading-snug font-medium text-balance" tabindex="-1" data-testid="decision-title">
							<Markdown class="text-[1.3125rem]! leading-snug!" text={item.title} ordered />
						</div>
						{#if item.detail}<p class="text-muted-foreground text-[0.9375rem]">{previewText(item.detail)}</p>{/if}
					</div>
				</div>
				{#if item.recommendation}
					<p class="text-[0.9375rem]" data-testid="decision-recommendation">{t('stack.recommendation')}: {previewText(item.recommendation)}</p>
				{/if}
				<!-- One line where it fits: every row here pushes the keys further down on a phone. -->
				<div class="flex flex-wrap items-center gap-x-3 gap-y-1">
					{#if long}
						<Button variant="link" size="sm" class="px-0" aria-expanded={expanded} aria-controls="{uid}-text" data-testid="decision-more" onclick={() => (expanded = !expanded)}>{t(expanded ? 'stack.less' : 'stack.more')}</Button>
					{/if}
					{#if item.kind === 'question' && item.questionID}<PhoneEntryButton variant="card" focus={{ kind: 'question', id: item.questionID }} />{/if}
					{#if who}
						<Responsibility kind={who.kind} id={who.id} projectID={item.projectID} assigneeID={item.assigneeID} assigneeName={item.assigneeName} {onchanged} />
					{/if}
					<Button variant="link" size="sm" class="text-ui-accent-ink ml-auto px-0" data-testid="decision-open" onclick={onopen}>{t('cc.card.open')}</Button>
				</div>
				{#if item.kind === 'review' && item.attachmentIDs?.length && !pictures.length}
					<div data-no-swipe><ReviewFiles taskID={item.taskID} ids={item.attachmentIDs} /></div>
				{/if}
				{#if variants.length}
					<div data-no-swipe><ReviewVariants taskID={item.taskID} {variants} {locked} onchoose={onvariant} /></div>
				{/if}
			</div>
		</Card>
	</SwipeDeck>

	{#if item.tapOnly}<p class="text-muted-foreground px-1 text-xs" data-testid="decision-tap-only">{t('stack.tapOnly')}</p>{/if}
	{#if lockHint}<p id={lockHint} class="px-1 text-xs font-medium" role="status">{t('cc.review.lock.hint')}</p>{/if}

	<!-- No key is filled with the accent: nothing that uploads, deletes or costs is ever put forward. Left "Nein", right "Ja", as the swipe. -->
	<div class={['grid gap-2', pair || (item.kind !== 'question' && !variants.length) ? 'grid-cols-3' : stacked || item.kind !== 'question' ? 'grid-cols-1' : 'grid-cols-2']} data-testid="decision-keys">
		{#if pair}
			<Button variant="outline" size="lg" class={keyClass} data-testid="decision-no" aria-keyshortcuts="N" onclick={onno}>{@render dot('no')}{item.kind === 'review' ? t('stack.key.changes') : pair.no}</Button>
		{:else if item.kind !== 'question'}
			<Button variant="outline" size="lg" class={keyClass} data-testid="decision-changes" onclick={() => onmode(mode === 'changes' ? null : 'changes')} aria-expanded={mode === 'changes'}>{t('stack.key.changes')}</Button>
		{/if}
		{#each options as option, i (option)}
			<Button variant="outline" size="lg" class={keyClass} data-testid="decision-option" aria-keyshortcuts={item.tapOnly || i > 8 ? undefined : String(i + 1)} onclick={() => onoption(option)}>{option}</Button>
		{/each}
		<Button variant="outline" size="lg" class={[keyClass, options.length > 0 && 'col-span-full']} data-testid="decision-later" aria-keyshortcuts="S" onclick={onlater}>{t('stack.later')}</Button>
		{#if pair}
			<Button variant="outline" size="lg" class={[keyClass, locked && LOCKED_BUTTON]} disabled={locked} aria-describedby={lockHint} data-testid="decision-yes" aria-keyshortcuts="J" onclick={onyes}>{@render dot('yes')}{item.kind === 'review' ? t('cc.review.accept') : pair.yes}</Button>
		{:else if item.kind === 'review' && variants.length === 0}
			<Button variant="outline" size="lg" class={[keyClass, locked && LOCKED_BUTTON]} disabled={locked} aria-describedby={lockHint} data-testid="decision-accept" onclick={onyes}>{t('cc.review.accept')}</Button>
		{:else if item.kind === 'plan'}
			<Button variant="outline" size="lg" class={[keyClass, locked && LOCKED_BUTTON]} disabled={locked} aria-describedby={lockHint} data-testid="decision-approve" onclick={onapprove}>{t('stack.approvePlan')}</Button>
		{/if}
	</div>

	<div class="grid grid-cols-2 gap-2">
		<Button variant="outline" size="lg" class={keyClass} data-testid="stack-undo" disabled={!canUndo} aria-keyshortcuts="Z Meta+Z Control+Z" onclick={onundo}>{t('stack.undo')}</Button>
		<Button variant="talk" size="lg" class={keyClass} data-testid="decision-reply" aria-keyshortcuts="A" aria-expanded={free ? undefined : field === replyMode} onclick={() => onmode(!free && field === replyMode ? null : replyMode)}>{t('stack.reply')}</Button>
	</div>

	{#if field}
		<form
			class="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2"
			onsubmit={(e) => {
				e.preventDefault();
				onsend();
			}}
		>
			<Textarea
				bind:value={draft}
				rows={1}
				maxlength={4000}
				class="field-sizing-content max-h-40 min-h-11.5 resize-none"
				placeholder={fieldLabel}
				aria-label={fieldLabel}
				disabled={sending}
				data-testid="decision-field"
				onkeydown={(e) => {
					if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && !e.isComposing) {
						e.preventDefault();
						onsend();
					}
				}}
			/>
			<Button type="submit" variant="talk" size="lg" class="min-h-11.5" loading={sending} disabled={!draft.trim()} data-testid="decision-send">{t('stack.send')}</Button>
		</form>
	{/if}
</div>

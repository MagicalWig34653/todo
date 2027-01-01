<script lang="ts">
	import Timestamp from '../Timestamp.svelte';
	import { api } from '#lib/api.js';
	import { auth } from '#lib/auth.svelte.js';
	import { decideLock } from '#lib/lockSentences.js';
	import { workspace } from '#lib/workspace.svelte.js';
	import { LockNote } from '#lib/components/ui/lock-note/index.js';
	import { validateAnswer } from '#lib/commandCenter.js';
	import { t } from '#lib/i18n/index.js';
	import { attemptAnswer } from '#lib/notice.svelte.js';
	import { settle, settleKey } from '#lib/settle.svelte.js';
	import ChatField from '../card/ChatField.svelte';
	import Markdown from '../card/Markdown.svelte';
	import { Choices, Question } from '#lib/components/ui/question/index.js';
	import PhoneEntryButton from '../PhoneEntryButton.svelte';
	import Responsibility from '../Responsibility.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';

	/** One open question with its answer controls: options become buttons, otherwise free text. */
	interface Props {
		createdAt?: string | null;
		answeredAt?: string | null;
		id: string;
		prompt: string;
		options: string[];
		blocking?: boolean;
		/** The agent marked it as a security alarm: red, with that word. */
		alarm?: boolean;
		askedBy?: string | null;
		/** Where the question belongs (task and project), shown in aggregate lists. */
		context?: string;
		/** Button size of the options (the large card detail uses `default`). */
		size?: 'sm' | 'default';
		/** Opens the card detail; renders a footer button inside the card. */
		onopen?: () => void;
		/** Only the answer controls (options and own-answer field): the host card already shows the prompt. */
		bare?: boolean;
		projectID?: string | null;
		/** Project whose sidebar mark the answer lowers, where the list offers the handover itself (no `projectID`). */
		countsIn?: string;
		assigneeID?: string | null;
		assigneeName?: string | null;
		/** `answered`: false after a refused answer (the card shows again, the notice says why). */
		onanswered: (answered: boolean) => void | Promise<void>;
		/** In a personal list the card leaves at once when it is handed to somebody else. */
		handoverLeaves?: boolean;
		/** Yellow ring "waits for you", where the card stands among other things (card detail). */
		signal?: boolean;
	}
	let { createdAt, answeredAt, id, prompt, options, blocking = false, alarm = false, askedBy, context, size = 'sm', onopen, bare = false, projectID, countsIn, assigneeID, assigneeName, onanswered, handoverLeaves = false, signal = false }: Props = $props();

	/** Why this account cannot answer ("Kommentieren" is needed): the choices are then text and the sentence stands below. */
	const lock = $derived(decideLock(workspace.projects.find((p) => p.id === (projectID ?? countsIn)), { kind: 'question', meID: auth.user?.id }));

	let text = $state('');
	let busy = $state(false);
	const valid = $derived(validateAnswer(options, text, true));

	/** `own`: the person's own text instead of one of the options. */
	async function send(answer: string, own = false) {
		const value = validateAnswer(options, answer, own || options.length === 0);
		if (!value || busy) return;
		busy = true;
		// Confirmed at once, the card collapses while the server answers; a failure brings it back (card E6895483).
		const key = settleKey.question(id);
		const ok = await settle.run(key, t('settle.answered', { answer: value }), () => attemptAnswer(prompt, value, () => api.answerQuestion(id, value, own && options.length > 0)), undefined, countsIn ?? projectID ?? undefined);
		busy = false;
		if (ok) text = '';
		// Also after a conflict (answered elsewhere first): show the real state.
		await onanswered(ok);
		settle.release(key);
	}
</script>

{#snippet head()}
	{#if askedBy}<p class="text-muted-foreground text-xs">{t('cc.question.title', { who: askedBy })}{blocking ? ` · ${t('cc.question.blocking')}` : ''}</p>{/if}
	<p class="text-muted-foreground text-xs"><Timestamp value={createdAt} label="time.asked" />{#if answeredAt}{' · '}<Timestamp value={answeredAt} label="time.answered" />{/if}</p>
	<div class="mt-1 min-w-0 leading-snug font-semibold" data-testid="question-prompt"><Markdown class="text-base!" text={prompt} ordered /></div>
{/snippet}

{#snippet content()}
	<Responsibility kind="question" {id} {projectID} {assigneeID} {assigneeName} leaveKey={handoverLeaves ? settleKey.question(id) : undefined} onchanged={() => onanswered(true)} />
	{#if lock}
		{#if options.length > 0}
			<ul class="flex list-disc flex-col gap-1 pl-5 [overflow-wrap:anywhere]" aria-label={t('cc.question.choices')} data-testid="question-choices">{#each options as o, i (i)}<li>{o}</li>{/each}</ul>
		{/if}
		<LockNote testid="question-locked" sentence={lock} />
	{:else}
		{#if options.length > 0}
			<Choices {size} items={options.map((o, i) => ({ key: o, label: o, primary: i === 0 }))} onpick={(o) => send(o)} disabled={busy} label={t('cc.question.pick')} testid="question-option" />
		{/if}
		<form
			class="flex"
			onsubmit={(e) => {
				e.preventDefault();
				send(text, true);
			}}
		>
			<ChatField bind:value={text} enterSends={false} maxlength={10000} busy={busy} canSend={!!valid} onsend={() => send(text, true)} placeholder={options.length > 0 ? t('cc.question.ownAnswer') : t('cc.question.answerPlaceholder')} label={t('cc.question.answerLabel')} sendLabel={t('cc.question.send')} fieldTestid="question-answer" sendTestid="question-send" />
		</form>
		<!-- Card 18ADA170: a conversation about exactly this question. -->
		<PhoneEntryButton variant="card" focus={{ kind: 'question', id }} />
	{/if}
	{#if onopen}
		<div class="-mx-4 -mb-4 flex border-t px-2.5 py-1.5">
			<Button variant="ghost" size="sm" class="text-ui-accent-ink ml-auto max-w-full min-w-0 max-sm:w-full max-sm:justify-between" data-testid="card-open" onclick={onopen}><span class="min-w-0 truncate">{t('cc.card.open')}</span><ChevronRight class="size-4 shrink-0" aria-hidden="true" /></Button>
		</div>
	{/if}
{/snippet}

<!-- `bare`: the host is already a card, so only the controls. -->
{#if bare}
	<div class="flex min-w-0 flex-col gap-2 text-sm" data-testid="question" data-question-id={id}>{@render content()}</div>
{:else}
	<Question kind={alarm ? t('question.alarm') : t('forYou.kind.question')} state={alarm ? 'late' : 'waiting'} {context} {head} {signal} data-testid="question" data-question-id={id}>{@render content()}</Question>
{/if}

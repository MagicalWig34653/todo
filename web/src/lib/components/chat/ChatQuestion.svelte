<script lang="ts">
	import type { Question } from '#lib/api.js';
	import { questionHeadText } from '#lib/chat.js';
	import { t } from '#lib/i18n/index.js';
	import { Button } from '#lib/components/ui/button/index.js';

	/** Open question of an agent: its own boxed block. Decided at the card, never by a chat message (concept 10.3). */
	interface Props {
		question: Question;
		forMe: boolean;
		/** Role "Kommentieren" or higher. */
		canAnswer: boolean;
		onopen: () => void;
	}
	let { question, forMe, canAnswer, onopen }: Props = $props();
	const head = $derived(questionHeadText(question.askedByName ?? question.askedByLabel, forMe, question.askedByType === 'Person'));
</script>

<section class="border-ui-accent bg-background rounded-xl border p-3" aria-label={head} data-testid="chat-question">
	<p class="text-ui-accent-ink text-xs font-semibold">{head}</p>
	<p class="mt-1.5 text-sm font-semibold break-words">{question.prompt}</p>
	<p class="text-muted-foreground mt-1 text-xs">{t('chat.question.hint')}</p>
	{#if canAnswer}
		<Button class="mt-2" size="sm" data-testid="chat-question-open" onclick={onopen}>{t('chat.question.answer')}</Button>
	{:else}
		<p class="mt-2 text-sm" data-testid="chat-question-needrole">{t('chat.question.needRole')}</p>
	{/if}
</section>

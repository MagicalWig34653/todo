<script lang="ts">
	import type { Question } from '#lib/api.js';
	import { questionHeadText } from '#lib/chat.js';
	import { t } from '#lib/i18n/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';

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

<section class={['surface-module rounded-2xl p-3', forMe && 'border-signal border-2']} aria-label={head} data-testid="chat-question">
	<p class="flex items-center gap-1.5 text-xs font-semibold">{#if forMe}<i class="bg-signal size-2 shrink-0 rounded-full" aria-hidden="true"></i>{/if}{head}</p>
	{#if question.alarm}<p class="text-destructive mt-1.5 flex items-center gap-1.5 text-xs font-semibold"><TriangleAlert class="size-4 shrink-0" aria-hidden="true" />{t('question.alarm')}</p>{/if}
	<p class="mt-1.5 text-sm font-semibold break-words">{question.prompt}</p>
	<p class="text-muted-foreground mt-1 text-xs">{t('chat.question.hint')}</p>
	{#if canAnswer}
		<Button class="mt-2" size="sm" data-testid="chat-question-open" onclick={onopen}>{t('chat.question.answer')}</Button>
	{:else}
		<p class="mt-2 text-sm" data-testid="chat-question-needrole">{t('chat.question.needRole')}</p>
	{/if}
</section>

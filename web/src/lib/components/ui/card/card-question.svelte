<script lang="ts">
	import MessageCircleQuestion from '@lucide/svelte/icons/message-circle-question-mark';
	import { Button } from '#lib/components/ui/button/index.js';
	import { t } from '#lib/i18n/index.js';
	import { Status } from '#lib/components/ui/status/index.js';

	/** "A question waits here" on a task card: the text and the key to answer, or one line where the card is narrow. */
	let { prompt, onanswer, compact = false, alarm = false }: { prompt: string; onanswer?: () => void; compact?: boolean; alarm?: boolean } = $props();
</script>

{#if alarm}
	<Status state="late" class="self-start">{t('question.alarm')}</Status>
{/if}
{#if compact}
	<p class="flex items-center gap-1.5 text-[0.8125rem] font-semibold" data-testid="card-question"><MessageCircleQuestion class="size-4 shrink-0" aria-hidden="true" />{t('board.waitsForYou')}</p>
{:else}
	<p class="text-text-2 line-clamp-3 text-[0.8125rem] break-words" data-testid="card-question">{prompt}</p>
	<Button size="lg" class="mb-[3px] h-auto min-h-11 w-full px-2 py-1.5 whitespace-normal" onclick={onanswer}>{t('board.answerQuestion')}</Button>
{/if}

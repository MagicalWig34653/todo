<script lang="ts">
	import { previewText } from '#lib/previewText.js';
	import { api } from '#lib/api.js';
	import { cardDetail } from '#lib/cardDetail.svelte.js';
	import { decideLock } from '#lib/lockSentences.js';
	import { workspace } from '#lib/workspace.svelte.js';
	import { LockNote } from '#lib/components/ui/lock-note/index.js';
	import type { ForYouNeed } from '#lib/forYou.js';
	import { t } from '#lib/i18n/index.js';
	import { attemptAnswer } from '#lib/notice.svelte.js';
	import { settle, settleKey } from '#lib/settle.svelte.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Status } from '#lib/components/ui/status/index.js';
	import { EmptyState } from '#lib/components/ui/empty-state/index.js';
	import { Choices } from '#lib/components/ui/question/index.js';
	import Timestamp from '../Timestamp.svelte';

	/**
	 * "Für dich" on the start page: the first two questions and reviews of "Braucht dich", a question with few choices
	 * answerable in place, everything else one click from its card. The full list stays on the page "Für dich".
	 */
	let { items, onchanged, onall }: { items: ForYouNeed[]; onchanged: () => void | Promise<unknown>; onall: () => void } = $props();

	const SHOWN = 2;
	let busy = $state(false);

	async function answer(id: string, value: string) {
		if (busy) return;
		busy = true;
		const key = settleKey.question(id);
		await settle.run(key, t('settle.answered', { answer: value }), () => attemptAnswer(items.find((n) => n.questionID === id)?.title ?? '', value, () => api.answerQuestion(id, value, false)));
		busy = false;
		await onchanged();
		settle.release(key);
	}
</script>

{#if items.length === 0}
	<div data-testid="widget-empty"><EmptyState plain title={t('dash.forYou.empty')} /></div>
{:else}
	<ul class="flex flex-col gap-2">
		{#each items.slice(0, SHOWN) as item (item.id)}
			<li class="surface-well flex min-w-0 flex-col gap-2 rounded-xl p-3" data-testid="dash-for-you-item">
				<p class="text-muted-foreground text-xs [overflow-wrap:anywhere]">{item.projectName}{#if item.createdAt}{' · '}<Timestamp value={item.createdAt} />{/if}</p>
				{#if item.alarm}<Status state="late" class="self-start">{t('question.alarm')}</Status>{/if}
				<p class="line-clamp-3 text-sm font-semibold [overflow-wrap:anywhere]">{previewText((item.kind === 'question' ? item.title : item.taskTitle) ?? '')}</p>
				{#if item.kind === 'question' && item.questionID}
					{@const id = item.questionID}
					{@const lock = decideLock(workspace.projects.find((p) => p.id === item.projectID), { kind: 'question' })}
					{#if item.options.length > 0 && item.options.length <= 3}
						<Choices size="sm" items={item.options.map((o, i) => ({ key: o, label: o, primary: i === 0 }))} onpick={(o) => answer(id, o)} disabled={busy || !!lock} label={t('cc.question.pick')} testid="dash-for-you-option" />
					{/if}
					{#if lock}<LockNote testid="widget-question-lock" sentence={lock} />{/if}
					<Button variant="ghost" size="sm" class="self-start" onclick={() => cardDetail.open({ type: 'question', id })}>{t('dash.forYou.open')}</Button>
				{:else}
					{@const lock = decideLock(workspace.projects.find((p) => p.id === item.projectID), { kind: 'review' })}
					{#if lock}<LockNote testid="widget-review-lock" sentence={lock} />{/if}
					<Button variant="outline" size="sm" class="self-start" onclick={() => cardDetail.open({ type: 'review', id: item.taskID })}>{t('dash.forYou.review')}</Button>
				{/if}
			</li>
		{/each}
	</ul>
	{#if items.length > SHOWN}<Button variant="ghost" size="sm" class="self-start" onclick={onall}>{t('dash.forYou.all', { count: items.length })}</Button>{/if}
{/if}

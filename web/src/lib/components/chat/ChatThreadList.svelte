<script lang="ts">
	import type { ChatThread } from '#lib/api.js';
	import { chatTime, filterThreads, lastLine, orderThreads, questionsOpenText, unreadText, type ThreadFilter } from '#lib/chat.js';
	import { t } from '#lib/i18n/index.js';
	import NewMark from './NewMark.svelte';

	interface Props {
		threads: ChatThread[];
		selectedKey: string;
		filter: ThreadFilter;
		selfName: string | null | undefined;
		onfilter: (f: ThreadFilter) => void;
		onpick: (key: string) => void;
	}
	let { threads, selectedKey, filter, selfName, onfilter, onpick }: Props = $props();

	const shown = $derived(orderThreads(filterThreads(threads, filter)));
	const filters: ThreadFilter[] = ['all', 'unread'];

	const titleOf = (x: ChatThread) => (x.kind === 'project' ? t('chat.projectChat') : x.title);
	/** The whole row as one name for screen readers: title, last message, time, "n neu", question, reading only. */
	function nameOf(x: ChatThread): string {
		return [
			titleOf(x),
			lastLine(x, selfName),
			chatTime(x.lastMessage?.createdAt),
			x.unread > 0 ? unreadText(x.unread) : '',
			x.openQuestions > 0 ? questionsOpenText(x.openQuestions) : '',
			x.canWrite ? '' : t('chat.readOnly')
		].filter(Boolean).join(', ');
	}
</script>

{#snippet row(x: ChatThread)}
	<li>
		<button
			type="button"
			class={['hover:bg-muted/60 focus-visible:ring-ring/60 flex w-full min-w-0 flex-col gap-0.5 rounded-xl px-2.5 py-2 text-left outline-none focus-visible:ring-2', x.key === selectedKey && 'bg-ui-accent-soft']}
			aria-current={x.key === selectedKey ? 'true' : undefined}
			aria-label={nameOf(x)}
			data-testid="chat-thread"
			data-key={x.key}
			onclick={() => onpick(x.key)}
		>
			<span class="flex min-w-0 items-center gap-2" aria-hidden="true">
				<span class="min-w-0 flex-1 truncate text-sm font-semibold">{titleOf(x)}</span>
				<NewMark count={x.unread} testid="chat-thread-new" />
			</span>
			{#if x.lastMessage}
				<span class="text-muted-foreground line-clamp-2 text-xs break-words" aria-hidden="true">{lastLine(x, selfName)}</span>
				<span class="text-muted-foreground text-xs" aria-hidden="true">{chatTime(x.lastMessage.createdAt)}</span>
			{/if}
			{#if x.openQuestions > 0 || !x.canWrite}
				<span class="mt-0.5 flex flex-wrap gap-1" aria-hidden="true">
					{#if x.openQuestions > 0}<span class="bg-warning-soft text-foreground rounded-full px-2 py-0.5 text-xs font-medium" data-testid="chat-thread-question">{questionsOpenText(x.openQuestions)}</span>{/if}
					{#if !x.canWrite}<span class="bg-muted text-muted-foreground rounded-full px-2 py-0.5 text-xs" data-testid="chat-thread-readonly">{t('chat.readOnly')}</span>{/if}
				</span>
			{/if}
		</button>
	</li>
{/snippet}

<div class="flex flex-col gap-2">
	<div class="bg-muted inline-flex w-fit gap-0.5 rounded-xl p-0.5" role="group" aria-label={t('chat.filterLabel')}>
		{#each filters as f (f)}
			<button
				type="button"
				class={['focus-visible:ring-ring/60 min-h-9 rounded-lg px-3 text-sm font-medium outline-none focus-visible:ring-2', filter === f ? 'bg-background shadow-sm' : 'text-muted-foreground']}
				aria-pressed={filter === f}
				data-testid="chat-filter-{f}"
				onclick={() => onfilter(f)}
			>{t(f === 'all' ? 'chat.filter.all' : 'chat.filter.unread')}</button>
		{/each}
	</div>
	<nav aria-label={t('chat.listLabel')}>
		<ul class="flex flex-col">
			{#if shown.project}{@render row(shown.project)}{/if}
		</ul>
		<h3 class="text-muted-foreground px-2.5 pt-3 pb-1 text-xs font-semibold tracking-wide uppercase">{t('chat.cards')}</h3>
		{#if shown.cards.length === 0 && filter === 'unread'}
			<p class="text-muted-foreground px-2.5 py-1 text-sm">{t('chat.noUnread')}</p>
		{/if}
		<ul class="flex flex-col">
			{#each shown.cards as x (x.key)}{@render row(x)}{/each}
		</ul>
	</nav>
</div>

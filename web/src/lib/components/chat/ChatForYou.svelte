<script lang="ts">
	import { chatTime, lastLine } from '#lib/chat.js';
	import { auth } from '#lib/auth.svelte.js';
	import { t } from '#lib/i18n/index.js';
	import { workspace } from '#lib/workspace.svelte.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Card } from '#lib/components/ui/card/index.js';
	import NewMark from './NewMark.svelte';

	/** "Neue Nachrichten an dich (n)": conversations where the person was named or takes part (concept 10.10). */
	let { onopen }: { onopen: (projectID: string, key: string) => void } = $props();
	const items = $derived(workspace.chatUnread?.forYou ?? []);
</script>

{#if items.length > 0}
	<section class="mt-2 flex flex-col gap-2" aria-labelledby="chat-for-you-title" data-testid="chat-for-you">
		<h4 id="chat-for-you-title" class="text-sm font-semibold">{t('chat.forYou.title', { count: items.length })}</h4>
		<p class="text-muted-foreground -mt-1 text-xs">{t('chat.forYou.explain')}</p>
		{#each items as e (`${e.projectID}:${e.key}`)}
			<Card class="flex flex-wrap items-center gap-x-3 gap-y-2" data-testid="chat-for-you-item">
				<div class="min-w-0 flex-1">
					<p class="flex flex-wrap items-center gap-2 text-sm font-semibold">
						<span class="min-w-0 break-words">{e.title}</span>
						<NewMark count={e.unread} testid="chat-for-you-new" />
					</p>
					<p class="text-muted-foreground text-xs">{t('chat.forYou.in', { project: e.projectName })} · {t(e.reason === 'mention' ? 'chat.forYou.mention' : 'chat.forYou.reply')}</p>
					{#if e.lastMessage}
						<p class="text-muted-foreground line-clamp-2 text-xs break-words">{lastLine(e, auth.user?.displayName)} · {chatTime(e.lastMessage.createdAt)}</p>
					{/if}
				</div>
				<Button size="sm" variant="outline" aria-label={t('chat.forYou.openNamed', { title: e.title, project: e.projectName })} data-testid="chat-for-you-open" onclick={() => onopen(e.projectID, e.key)}>{t('chat.forYou.open')}</Button>
			</Card>
		{/each}
	</section>
{/if}

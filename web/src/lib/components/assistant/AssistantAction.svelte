<script lang="ts">
	import { api, ApiError, type AssistantChatAction, type AssistantChatMessage } from '#lib/api.js';
	import { errorMessage, t } from '#lib/i18n/index.js';
	import { actionView, textTooLong } from '#lib/sideAssistant.js';
	import { Button } from '#lib/components/ui/button/index.js';

	interface Props {
		message: AssistantChatMessage;
		action: AssistantChatAction;
		onchange: (next: AssistantChatMessage) => void;
		onopen: (taskID: string) => void;
	}
	let { message, action, onchange, onopen }: Props = $props();

	/** null = not editing; the wording shown is the wording that goes out. */
	let draft = $state<string | null>(null);
	let busy = $state(false);
	let failure = $state('');

	const view = $derived(actionView(draft === null ? action : { ...action, text: draft }));
	const proposed = $derived(action.state === 'proposed');
	const tap = 'min-h-11 menu:min-h-8';

	async function run(verb: 'send' | 'discard' | 'withdraw') {
		const text = verb === 'send' && draft !== null ? draft.trim() : undefined;
		if (text === '') {
			failure = t('assistantChat.action.empty');
			return;
		}
		if (text && textTooLong(text)) {
			failure = t('assistantChat.tooLong');
			return;
		}
		busy = true;
		failure = '';
		try {
			onchange(await api.assistantAction(message.id, verb, text));
			draft = null;
		} catch (e) {
			failure =
				e instanceof ApiError && e.status >= 400 && e.status < 500 && e.status !== 408 && e.status !== 429
					? t('assistantChat.action.rejected', { reason: errorMessage(e.reason) })
					: t(verb === 'send' ? 'assistantChat.action.failed' : 'assistantChat.action.failedOther');
		} finally {
			busy = false;
		}
	}
</script>

<section
	class={['flex flex-col gap-2 rounded-2xl border p-3 text-sm', proposed ? 'border-ui-accent' : action.state === 'sent' ? 'bg-success-soft border-transparent' : 'bg-muted border-transparent']}
	aria-label={view.title}
	data-testid="assistant-action"
	data-kind={action.kind}
	data-state={action.state}
>
	<p class={['font-bold', proposed && 'text-ui-accent-ink']} role="status" data-testid="assistant-action-title">{view.title}</p>
	{#if draft !== null}
		<textarea
			bind:value={draft}
			class="bg-background focus-visible:ring-ring/60 min-h-24 w-full rounded-lg border p-2 text-base outline-none focus-visible:ring-2"
			aria-label={t('assistantChat.action.field')}
			data-testid="assistant-action-field"
		></textarea>
	{:else}
		<p class={['whitespace-pre-line text-base [overflow-wrap:anywhere]', proposed || action.state === 'sent' ? 'font-bold' : 'text-muted-foreground line-through']} data-testid="assistant-action-text">{view.wording}</p>
	{/if}
	<p class="text-muted-foreground text-xs [overflow-wrap:anywhere]" data-testid="assistant-action-where">{view.where}</p>
	{#if failure}<p class="text-destructive text-xs" role="alert" data-testid="assistant-action-failed">{failure}</p>{/if}
	<div class="flex flex-wrap gap-2">
		{#if proposed}
			{#if action.canSend}
				<Button size="sm" class={tap} disabled={busy} data-testid="assistant-action-send" onclick={() => run('send')}>{busy ? t('assistantChat.action.sending') : view.sendLabel}</Button>
				{#if draft === null}
					<Button size="sm" variant="outline" class={tap} disabled={busy} data-testid="assistant-action-edit" onclick={() => (draft = action.text)}>{t('assistantChat.action.edit')}</Button>
				{:else}
					<Button size="sm" variant="outline" class={tap} disabled={busy} data-testid="assistant-action-cancel" onclick={() => ((draft = null), (failure = ''))}>{t('assistantChat.action.cancelEdit')}</Button>
				{/if}
			{:else}
				<Button size="sm" variant="outline" class={tap} data-testid="assistant-action-open" onclick={() => onopen(action.taskID)}>{t('assistantChat.action.openCard')}</Button>
			{/if}
			<Button size="sm" variant="outline" class={tap} disabled={busy} data-testid="assistant-action-discard" onclick={() => run('discard')}>{t('assistantChat.action.discard')}</Button>
		{:else if action.state === 'sent'}
			<Button size="sm" variant="outline" class={tap} data-testid="assistant-action-open" onclick={() => onopen(action.taskID)}>{t('assistantChat.action.openCard')}</Button>
			<Button size="sm" variant="outline" class={tap} disabled={busy} data-testid="assistant-action-withdraw" onclick={() => run('withdraw')}>{t('assistantChat.action.withdraw')}</Button>
		{/if}
	</div>
</section>

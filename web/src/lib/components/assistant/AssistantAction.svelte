<script lang="ts">
	import { api, ApiError, type AssistantChatAction, type AssistantChatMessage, type ChatRoleAsk } from '#lib/api.js';
	import { filterCards } from '#lib/chatRefs.js';
	import { errorMessage, t } from '#lib/i18n/index.js';
	import { actionView, textTooLong } from '#lib/sideAssistant.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Textarea } from '#lib/components/ui/textarea/index.js';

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

	// "Andere Karte": the same cards `#` offers in the field below, of the project of the proposal.
	let picking = $state(false);
	let query = $state('');
	let cards = $state<{ id: string; title: string }[] | null>(null);
	let cardsFailed = $state(false);
	const matches = $derived(filterCards((cards ?? []).filter((c) => c.id !== action.taskID), query));
	async function openPicker() {
		picking = true;
		query = '';
		cardsFailed = false;
		try {
			cards = action.projectID ? (await api.listTasks(action.projectID, false, { compact: true })).map((c) => ({ id: c.id, title: c.title })) : [];
		} catch {
			cardsFailed = true;
		}
	}
	async function pick(taskID: string) {
		busy = true;
		failure = '';
		try {
			onchange(await api.assistantActionTarget(message.id, taskID));
			picking = false;
		} catch (e) {
			failure = e instanceof ApiError && e.status < 500 ? errorMessage(e.reason) : t('assistantChat.action.failedOther');
		} finally {
			busy = false;
		}
	}

	// Without the right the way forward is the same role request as in the project chat (concept 10.3).
	let asked = $state<ChatRoleAsk | null>(null);
	let askFailed = $state(false);
	const blocked = $derived(proposed && !action.canSend && !!action.projectID);
	$effect(() => {
		const projectID = blocked ? action.projectID : null;
		asked = null;
		if (projectID) api.chatRoleRequest(projectID).then((r) => (asked = r.role ?? null)).catch(() => undefined);
	});
	async function askRole() {
		if (!action.projectID) return;
		busy = true;
		askFailed = false;
		try {
			asked = (await api.requestChatRole(action.projectID, 'comment')).role ?? 'comment';
		} catch {
			askFailed = true;
		} finally {
			busy = false;
		}
	}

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
	class={['flex flex-col gap-2 rounded-2xl p-3 text-sm', proposed ? 'surface-module border-signal border-2' : action.state === 'sent' ? 'bg-success-soft' : 'surface-well']}
	aria-label={view.title}
	data-testid="assistant-action"
	data-kind={action.kind}
	data-state={action.state}
>
	<p class="flex items-center gap-1.5 font-bold" role="status" data-testid="assistant-action-title">{#if proposed}<i class="bg-signal size-2 shrink-0 rounded-full" aria-hidden="true"></i>{/if}{view.title}</p>
	{#if view.target}
		<div class="flex items-start gap-2">
			<p class="min-w-0 flex-1 [overflow-wrap:anywhere]" data-testid="assistant-action-target">
				<span class="text-muted-foreground block text-xs">{t('assistantChat.action.card')}</span>
				<span class="block text-base font-bold">{view.target.card}</span>
				{#if view.target.project}<span class="text-muted-foreground block text-xs">{view.target.project}</span>{/if}
			</p>
			{#if !picking}
				<Button size="sm" variant="outline" class={tap} disabled={busy} data-testid="assistant-action-other-card" onclick={openPicker}>{t('assistantChat.action.otherCard')}</Button>
			{/if}
		</div>
	{/if}
	{#if picking && proposed}
		<div class="surface-module flex flex-col gap-1 rounded-xl p-2" data-testid="assistant-action-picker">
			<Input type="search" bind:value={query} class="min-h-11 text-base" placeholder={t('assistantChat.action.search')} aria-label={t('assistantChat.action.search')} />
			<ul class="flex max-h-56 flex-col overflow-auto">
				{#each matches as c (c.id)}
					<li><Button variant="ghost" class="h-auto min-h-11 w-full justify-start px-2 text-left font-normal whitespace-normal" disabled={busy} data-testid="assistant-action-card" onclick={() => pick(c.id)}>{c.title}</Button></li>
				{/each}
			</ul>
			{#if cardsFailed}<p class="text-destructive text-xs" role="alert">{t('assistantChat.action.searchFailed')}</p>
			{:else if cards && matches.length === 0}<p class="text-muted-foreground text-xs">{t('assistantChat.action.noMatch')}</p>{/if}
			<Button size="sm" variant="outline" class={[tap, 'self-start']} data-testid="assistant-action-picker-close" onclick={() => (picking = false)}>{t('assistantChat.action.cancelEdit')}</Button>
		</div>
	{/if}
	{#if draft !== null}
		<Textarea
			bind:value={draft}
			class="min-h-24 rounded-lg p-2 text-base"
			aria-label={t('assistantChat.action.field')}
			data-testid="assistant-action-field"
		/>
	{:else}
		<p class={['whitespace-pre-line text-base [overflow-wrap:anywhere]', proposed || action.state === 'sent' ? 'font-bold' : 'text-muted-foreground line-through']} data-testid="assistant-action-text">{view.wording}</p>
	{/if}
	{#if view.where}<p class="text-muted-foreground text-xs [overflow-wrap:anywhere]" data-testid="assistant-action-where">{view.where}</p>{/if}
	{#if blocked && asked}<p class="text-muted-foreground text-xs" role="status" data-testid="assistant-action-role-asked">{t('chat.roleRequest.sent', { role: t(`chat.roleName.${asked}`) })}</p>{/if}
	{#if askFailed}<p class="text-destructive text-xs" role="alert">{t('chat.roleRequest.failed')}</p>{/if}
	{#if failure}<p class="text-destructive text-xs" role="alert" data-testid="assistant-action-failed">{failure}</p>{/if}
	<div class="flex flex-wrap gap-2">
		{#if proposed && !picking}
			{#if action.canSend}
				<Button size="sm" class={tap} disabled={busy} data-testid="assistant-action-send" onclick={() => run('send')}>{busy ? t('assistantChat.action.sending') : view.sendLabel}</Button>
				{#if draft === null}
					<Button size="sm" variant="outline" class={tap} disabled={busy} data-testid="assistant-action-edit" onclick={() => (draft = action.text)}>{t('assistantChat.action.edit')}</Button>
				{:else}
					<Button size="sm" variant="outline" class={tap} disabled={busy} data-testid="assistant-action-cancel" onclick={() => ((draft = null), (failure = ''))}>{t('assistantChat.action.cancelEdit')}</Button>
				{/if}
			{:else}
				{#if blocked && !asked}
					<Button size="sm" class={tap} disabled={busy} data-testid="assistant-action-role" onclick={askRole}>{t('chat.roleRequest.comment')}</Button>
				{/if}
				<Button size="sm" variant="outline" class={tap} data-testid="assistant-action-open" onclick={() => onopen(action.taskID)}>{t('assistantChat.action.openCard')}</Button>
			{/if}
			<!-- While editing only "Abbrechen": two ways to give up side by side could not be told apart. -->
			{#if draft === null}
				<Button size="sm" variant="outline" class={tap} disabled={busy} data-testid="assistant-action-discard" onclick={() => run('discard')}>{t('assistantChat.action.discard')}</Button>
			{/if}
		{:else if action.state === 'sent'}
			<Button size="sm" variant="outline" class={tap} data-testid="assistant-action-open" onclick={() => onopen(action.taskID)}>{t('assistantChat.action.openCard')}</Button>
			<Button size="sm" variant="outline" class={tap} disabled={busy} data-testid="assistant-action-withdraw" onclick={() => run('withdraw')}>{t('assistantChat.action.withdraw')}</Button>
		{/if}
	</div>
</section>

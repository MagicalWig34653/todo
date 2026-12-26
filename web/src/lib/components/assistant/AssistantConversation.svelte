<script lang="ts">
	import LoadFailed from '#lib/components/app/LoadFailed.svelte';
	import LoadingPlaceholder from '#lib/components/LoadingPlaceholder.svelte';
	import { onMount, tick } from 'svelte';
	import { api, ApiError, type AssistantChatMessage, type AssistantChatStatus, type AssistantRouteName, type Question } from '#lib/api.js';
	import { hasRole } from '#lib/access.js';
	import { auth } from '#lib/auth.svelte.js';
	import { cardDetail } from '#lib/cardDetail.svelte.js';
	import { chatTime, questionForMe } from '#lib/chat.js';
	import { plainText } from '#lib/chatRefs.js';
	import { errorMessage, t } from '#lib/i18n/index.js';
	import { sameList, startLiveRefresh } from '#lib/liveRefresh.js';
	import {
		announceAnswers, canWithdraw, composerHint, composerPlaceholder, runnerBox, limitText, messageNotice, needsPolling, pendingQuestion, sendBody, sourceLabel, routeOf, routeLabel, sendBlocked, noticeAtField, canAskOverApi, suggestions, textTooLong,
		type AssistantContext
	} from '#lib/sideAssistant.js';
	import { sideAssistant } from '#lib/sideAssistant.svelte.js';
	import { navigate } from '#lib/navigate.js';
	import { workspace } from '#lib/workspace.svelte.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Ticks } from '#lib/components/ui/ticks/index.js';
	import { RouteMark } from '#lib/components/ui/route-mark/index.js';
	import AssistantAction from './AssistantAction.svelte';
	import AssistantRoutePicker from './AssistantRoutePicker.svelte';
	import Markdown from '../card/Markdown.svelte';
	import ChatBody from '../chat/ChatBody.svelte';
	import ChatComposer from '../chat/ChatComposer.svelte';
	import ChatQuestion from '../chat/ChatQuestion.svelte';

	interface Props {
		status: AssistantChatStatus;
		context: AssistantContext;
		/** Conversation to show; null = a new, empty one (the first question creates it). */
		conversationID: string | null;
		/** The server created or changed a conversation (list order, titles). */
		onchanged: (conversationID: string) => void;
		/** The server says the account has no access (any more): the panel re-reads the status. */
		onunavailable: () => void;
		/** "Zum Projekt-Chat" of the context project. */
		onprojectchat: () => void;
		/** The person chose who answers. */
		onroute: (route: AssistantRouteName) => void;
		choosing: boolean;
		chooseFailed: boolean;
	}
	let { status, context, conversationID: initialID, onchanged, onunavailable, onprojectchat, onroute, choosing, chooseFailed }: Props = $props();

	// The panel mounts this component per conversation ({#key}); the id only changes by the first question.
	// svelte-ignore state_referenced_locally
	let conversationID = $state<string | null>(initialID);
	// svelte-ignore state_referenced_locally
	let messages = $state<AssistantChatMessage[] | null>(initialID ? null : []);
	let loadFailed = $state(false);
	let body = $state('');
	let announcement = $state('');
	let scroller = $state<HTMLElement | null>(null);
	let questions = $state<Question[]>([]);
	/** A question on its way or lost: same `clientUUID` on every retry, so a lost answer never doubles the question. */
	let outgoing = $state<{ text: string; key: string; state: 'sending' | 'failed' | 'rejected'; reason?: string; ctx: AssistantContext; route: AssistantRouteName } | null>(null);
	let actionFailed = $state(false);
	let busyID = $state<string | null>(null);

	const selfID = $derived(auth.user?.id);
	const list = $derived(messages ?? []);
	const open = $derived(pendingQuestion(list));
	const waitsForRunner = $derived(!!open && messageNotice(open)?.kind === 'runnerOffline');
	const away = $derived(runnerBox(status, auth.user?.isAdmin === true));
	const route = $derived(routeOf(status));
	const blocked = $derived(sendBlocked(status));
	const notAtField = $derived(noticeAtField(status, open, auth.user?.isAdmin === true));
	const empty = $derived(messages !== null && messages.length === 0 && !outgoing);
	const project = $derived(context.kind === 'none' ? null : workspace.projects.find((p) => p.id === context.projectID) ?? null);
	const canAnswer = $derived(hasRole(project?.role, 'comment'));

	async function fetchMessages(): Promise<AssistantChatMessage[]> {
		return conversationID ? (await api.assistantConversation(conversationID)).messages : [];
	}
	async function load() {
		try {
			messages = await fetchMessages();
			loadFailed = false;
		} catch {
			loadFailed = true;
		}
	}
	/** Silent refetch: keeps the list when nothing changed; a new answer is announced. */
	async function refresh() {
		if (!messages || !conversationID) return;
		const was = messages;
		const next = await fetchMessages();
		if (messages === was && !sameList(was, next)) {
			announcement = announceAnswers(was, next) ?? '';
			messages = next;
			if (!needsPolling(next)) onchanged(conversationID);
		}
	}
	async function loadQuestions() {
		const projectID = context.kind === 'none' ? null : context.projectID;
		if (!projectID) {
			questions = [];
			return;
		}
		try {
			const open = await api.listQuestions({ projectID, state: 'open', limit: 100 });
			const mine = open.filter((q) => (context.kind === 'task' ? q.taskID === context.id : !q.assigneeID || questionForMe(q, selfID)));
			if (!sameList(mine, questions)) questions = mine;
		} catch {
			/* the box is a help, the conversation works without it */
		}
	}
	onMount(() => {
		if (initialID) void load();
		void loadQuestions();
		return startLiveRefresh(async () => {
			await refresh();
			await loadQuestions();
		}, { allowInDialog: true });
	});
	// The server answers later: fall back to asking every 2 seconds while a question is open (spec 10b).
	$effect(() => {
		if (!messages || !conversationID || !needsPolling(messages)) return;
		const timer = setInterval(() => void refresh().catch(() => undefined), 2000);
		return () => clearInterval(timer);
	});
	$effect(() => {
		void list.length;
		void outgoing?.state;
		void open?.state;
		void tick().then(() => scroller && (scroller.scrollTop = scroller.scrollHeight));
	});

	async function deliver(item: NonNullable<typeof outgoing>) {
		outgoing = { ...item, state: 'sending', reason: undefined };
		try {
			const res = await api.sendAssistantMessage(sendBody({ text: item.text, conversationID, clientUUID: item.key, context: item.ctx, route: item.route }));
			conversationID = res.conversationID;
			messages = [...(messages ?? []).filter((m) => m.id !== res.message.id), res.message];
			outgoing = null;
			announcement = t('assistantChat.announce.working');
			onchanged(res.conversationID);
		} catch (e) {
			if (e instanceof ApiError && e.status === 403) {
				outgoing = null;
				onunavailable();
			} else if (e instanceof ApiError && e.status === 409 && e.reason?.startsWith('api_')) {
				// The API stopped being usable in between: the text goes back into the field, the status says why.
				outgoing = null;
				body = body || item.text;
				onunavailable();
			} else if (e instanceof ApiError && e.status >= 400 && e.status < 500 && e.status !== 408 && e.status !== 429) {
				outgoing = { ...item, state: 'rejected', reason: errorMessage(e.reason) };
			} else {
				outgoing = { ...item, state: 'failed' };
			}
		}
	}
	function send(text = body) {
		const value = text.trim();
		if (!value || outgoing?.state === 'sending') return;
		if (blocked) {
			body = value;
			return;
		}
		if (textTooLong(value)) {
			outgoing = { text: value, key: crypto.randomUUID(), state: 'rejected', reason: t('assistantChat.tooLong'), ctx: context, route };
			return;
		}
		body = '';
		void deliver({ text: value, key: crypto.randomUUID(), state: 'sending', ctx: context, route });
	}
	function discard() {
		if (outgoing && !body) body = outgoing.text;
		outgoing = null;
	}

	async function act(m: AssistantChatMessage, action: 'withdraw' | 'retry') {
		busyID = m.id;
		actionFailed = false;
		try {
			const next = action === 'withdraw' ? await api.withdrawAssistantMessage(m.id) : await api.retryAssistantMessage(m.id);
			messages = (messages ?? []).map((x) => (x.id === next.id ? next : x));
			if (conversationID) onchanged(conversationID);
		} catch (e) {
			actionFailed = true;
			if (e instanceof ApiError && e.reason?.startsWith('api_')) onunavailable();
		} finally {
			busyID = null;
		}
	}

	/** The waiting runner question is withdrawn and asked over the API, this once; the stored choice stays. */
	async function askOverApi(m: AssistantChatMessage) {
		await act(m, 'withdraw');
		if (!actionFailed) void deliver({ text: m.text, key: crypto.randomUUID(), state: 'sending', ctx: context, route: 'api' });
	}
	function openApiSettings() {
		if (!window.matchMedia('(min-width: 1024px)').matches) sideAssistant.close();
		navigate({ view: 'account', area: 'verwaltung-claude-api' });
	}

	/** Phone: the panel covers the screen, so it steps aside for the card the person asked to see. */
	function openCard(id: string) {
		if (!window.matchMedia('(min-width: 1024px)').matches) sideAssistant.close();
		cardDetail.open({ type: 'task', id });
	}
	const openQuestionCard = (q: Question) => q.taskID && openCard(q.taskID);
	const taskCandidates = async () => {
		const projectID = context.kind === 'none' ? undefined : (context.projectID ?? undefined);
		return projectID ? (await api.listTasks(projectID, false, { compact: true })).map((x) => ({ id: x.id, title: x.title })) : [];
	};
	function ask(text: string) {
		send(text);
	}
	const mine = (m: AssistantChatMessage) => m.role === 'user';
</script>

<div class="flex min-h-0 flex-1 flex-col" data-testid="assistant-conversation">
	<div class="sr-only" aria-live="polite" role="log" aria-label={t('assistantChat.messages')} data-testid="assistant-live">{announcement}</div>

	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<div bind:this={scroller} class="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-3" role="region" aria-label={t('assistantChat.messages')} tabindex="0">
		{#if loadFailed}
			<LoadFailed text={t('assistantChat.loadFailed')} onretry={load} testid="assistant-load-failed" />
		{:else if messages === null}
			<LoadingPlaceholder label={t('assistantChat.loading')} testid="assistant-conversation-loading" blocks={['col-span-2 h-10']} />
		{:else if empty}
			<div class="m-auto flex w-full max-w-sm flex-col items-stretch gap-3 text-center" data-testid="assistant-empty">
				<h4 class="text-lg font-bold">{t('assistantChat.empty.title')}</h4>
				<p class="text-muted-foreground text-sm">{t('assistantChat.empty.body')}</p>
				<ul class="flex flex-col gap-2" aria-label={t('assistantChat.suggestions')}>
					{#each suggestions(context) as s (s)}
						<li>
							<Button
								variant="outline"
								class="h-auto min-h-11 w-full py-2 whitespace-normal [overflow-wrap:anywhere]"
								data-testid="assistant-suggestion"
								onclick={() => ask(s)}>{s}</Button
							>
						</li>
					{/each}
				</ul>
			</div>
		{/if}

		{#each list as m (m.id)}
			{#if m.text || !m.action}
			<div class={['flex max-w-[88%] flex-col gap-1 rounded-2xl px-3 py-2', mine(m) ? 'surface-well self-end' : ['self-start', m.route === 'api' ? 'bg-route-api-soft' : 'bg-route-runner-soft']]} data-testid="assistant-message" data-role={m.role} data-state={m.state} data-route={m.route ?? 'runner'}>
				{#if mine(m)}
					<span class="text-muted-foreground text-xs font-semibold">{t('assistantChat.me')} · {chatTime(m.createdAt)}</span>
				{:else}
					<span class={['inline-flex items-center gap-1.5 text-xs font-bold', m.route === 'api' ? 'text-route-api' : 'text-route-runner']}>
						<RouteMark route={m.route ?? 'runner'} /><span data-testid="assistant-route-label">{routeLabel(m.route)}</span>
						<span class="text-muted-foreground font-semibold">· {chatTime(m.createdAt)}</span>
					</span>
				{/if}
				{#if mine(m)}
					<ChatBody body={m.text} />
				{:else}
					<!-- The bubble is muted itself: code stands on the page colour. -->
					<Markdown text={plainText(m.text)} ordered breaks class="[&_code]:bg-background [&_pre]:bg-background" />
				{/if}
				{#if m.role === 'assistant' && m.sources?.length}
					<p class="text-muted-foreground flex flex-wrap items-center gap-1 text-xs" data-testid="assistant-sources">
						<span>{t('assistantChat.sources')}</span>
						{#each m.sources as s (`${s.kind}:${s.id}:${s.date ?? ''}`)}
							{#if s.kind === 'task'}
								<Button
									variant="outline"
									size="xs"
									class="h-auto min-h-7 max-w-full shrink rounded-tag py-0.5 text-left font-medium whitespace-normal [overflow-wrap:anywhere]"
									data-testid="assistant-source"
									onclick={() => openCard(s.id)}>{sourceLabel(s)}</Button
								>
							{:else}
								<span class="bg-background max-w-full rounded-tag border px-2 py-0.5 [overflow-wrap:anywhere]" data-testid="assistant-source">{sourceLabel(s)}</span>
							{/if}
						{/each}
					</p>
				{/if}
			</div>
			{/if}
			{#if m.action}
				<AssistantAction message={m} action={m.action} onchange={(next) => (messages = (messages ?? []).map((x) => (x.id === next.id ? next : x)))} onopen={openCard} />
			{/if}
			{#if open && open.id === m.id}
				{@const notice = messageNotice(m)}
				{#if notice?.kind === 'working'}
					<div class={['flex max-w-[88%] flex-col gap-2 self-start rounded-2xl px-3 py-2', m.route === 'api' ? 'bg-route-api-soft' : 'bg-route-runner-soft']} role="status" data-testid="assistant-working">
						<span class={['inline-flex items-center gap-1.5 text-xs font-bold', m.route === 'api' ? 'text-route-api' : 'text-route-runner']}><RouteMark route={m.route ?? 'runner'} />{routeLabel(m.route)}</span>
						<p class="text-sm [overflow-wrap:anywhere]">{notice.text}</p>
						<Ticks percent={0} count={20} loading aria-hidden="true" />
						{#if canWithdraw(m)}
							<div><Button size="sm" variant="outline" class="min-h-11 menu:min-h-8" disabled={busyID === m.id} data-testid="assistant-cancel" onclick={() => act(m, 'withdraw')}>{t('assistantChat.cancel')}</Button></div>
						{/if}
					</div>
				{:else if notice?.kind === 'runnerOffline'}
					<div class="bg-warning-soft text-foreground flex flex-col gap-2 rounded-xl p-3 text-sm" role="status" data-testid="assistant-runner-offline">
						<p class="font-bold">{away.title}</p>
						<p>{away.body}</p>
						<p class="text-muted-foreground text-xs">{t('assistantChat.runnerOffline.note')}</p>
						<div class="flex flex-wrap gap-2">
							{#if canAskOverApi(status)}
								<Button size="sm" variant="outline" class="min-h-11 menu:min-h-8" disabled={busyID === m.id} data-testid="assistant-ask-api" onclick={() => askOverApi(m)}>{t('assistantChat.route.askApi')}</Button>
							{/if}
							<Button size="sm" variant="outline" class="min-h-11 menu:min-h-8" disabled={busyID === m.id} data-testid="assistant-withdraw" onclick={() => act(m, 'withdraw')}>{t('assistantChat.withdraw')}</Button>
							<Button size="sm" variant="outline" class="min-h-11 menu:min-h-8" data-testid="assistant-to-chat" onclick={onprojectchat}>{t('assistantChat.toProjectChat')}</Button>
						</div>
					</div>
				{:else if notice?.kind === 'limit'}
					<div class="bg-warning-soft text-foreground flex flex-col gap-2 rounded-xl p-3 text-sm" role="status" data-testid="assistant-limit">
						<p>{limitText(notice.time)}</p>
						{#if canWithdraw(m)}
							<div><Button size="sm" variant="outline" class="min-h-11 menu:min-h-8" disabled={busyID === m.id} data-testid="assistant-withdraw" onclick={() => act(m, 'withdraw')}>{t('assistantChat.withdraw')}</Button></div>
						{/if}
					</div>
				{:else if notice?.kind === 'apiFailed'}
					<!-- With a reason at the field, the older failure would only repeat it without a way out. -->
					{#if !notAtField}
						<div class="bg-warning-soft text-foreground flex flex-col gap-2 rounded-xl p-3 text-sm" role="alert" data-testid="assistant-api-failed">
							<p class="font-bold">{notice.title}</p>
							<div class="flex flex-wrap gap-2">
								<Button size="sm" variant="outline" class="min-h-11 menu:min-h-8" disabled={busyID === m.id || blocked} data-testid="assistant-retry" onclick={() => act(m, 'retry')}>{t('assistantChat.retry')}</Button>
								{#if route === 'api'}
									<Button size="sm" variant="outline" class="min-h-11 menu:min-h-8" disabled={choosing} data-testid="assistant-to-runner" onclick={() => onroute('runner')}>{t('assistantChat.route.switchToRunner')}</Button>
								{/if}
							</div>
						</div>
					{/if}
				{:else if notice?.kind === 'failed'}
					<div class="bg-destructive/10 text-foreground flex flex-col gap-2 rounded-xl p-3 text-sm" role="alert" data-testid="assistant-failed">
						<p>{notice.runner ? t('assistantChat.failed.runner') : t('assistantChat.failed.body')}</p>
						<div><Button size="sm" variant="outline" class="min-h-11 menu:min-h-8" disabled={busyID === m.id} data-testid="assistant-retry" onclick={() => act(m, 'retry')}>{t('assistantChat.retry')}</Button></div>
					</div>
				{/if}
			{/if}
		{/each}

		{#if outgoing}
			<div class="flex max-w-[88%] flex-col gap-1 self-end" data-testid="assistant-outgoing" data-state={outgoing.state}>
				<div class="surface-well rounded-2xl px-3 py-2"><ChatBody body={outgoing.text} /></div>
				{#if outgoing.state === 'sending'}
					<p class="text-muted-foreground text-xs" role="status">{t('chat.sending')}</p>
				{:else}
					<div class="bg-destructive/10 flex flex-wrap items-center gap-2 rounded-lg px-2 py-1.5 text-xs" role="alert">
						<span>{outgoing.state === 'rejected' ? t('assistantChat.sendRejected', { reason: outgoing.reason ?? '' }) : t('assistantChat.sendFailed')}</span>
						{#if outgoing.state === 'failed'}<Button size="xs" variant="outline" data-testid="assistant-resend" onclick={() => outgoing && deliver(outgoing)}>{t('chat.resend')}</Button>{/if}
						<Button size="xs" variant="ghost" data-testid="assistant-discard" onclick={discard}>{t('chat.discard')}</Button>
					</div>
				{/if}
			</div>
		{/if}
		{#if actionFailed}<p class="text-destructive text-xs" role="alert">{t('assistantChat.actionFailed')}</p>{/if}

		{#each questions as q (q.id)}
			<ChatQuestion question={q} forMe={questionForMe(q, selfID)} {canAnswer} onopen={() => openQuestionCard(q)} />
		{/each}
	</div>

	<div class="flex flex-col gap-2 border-t p-3 pb-[max(0.75rem,var(--safe-bottom))]">
		{#if notAtField}
			<div class="bg-warning-soft text-foreground flex flex-col gap-2 rounded-xl p-3 text-sm" role="status" data-testid="assistant-route-blocked">
				<p class="font-bold">{notAtField.title}</p>
				<p>{notAtField.body}</p>
				{#if notAtField.kind === 'apiBlocked'}
					<div class="flex flex-wrap gap-2">
						<Button size="sm" variant="outline" class="min-h-11 menu:min-h-8" disabled={choosing} data-testid="assistant-to-runner" onclick={() => onroute('runner')}>{t('assistantChat.route.switchToRunner')}</Button>
						{#if notAtField.settings}
							<Button size="sm" variant="outline" class="min-h-11 menu:min-h-8" data-testid="assistant-api-settings" onclick={openApiSettings}>{notAtField.settings}</Button>
						{/if}
					</div>
				{/if}
			</div>
		{/if}
		{#if chooseFailed}<p class="text-destructive text-xs" role="alert">{t('assistantChat.route.saveFailed')}</p>{/if}
		<ChatComposer
			bind:value={body}
			placeholder={composerPlaceholder(waitsForRunner, blocked)}
			label={t('assistantChat.fieldLabel')}
			hint={composerHint(status, waitsForRunner)}
			onsend={() => send()}
			{blocked}
			tone={route}
			loadCards={taskCandidates}
			loadPeople={async () => []}
		>
			{#snippet leading()}<AssistantRoutePicker {status} busy={choosing} onchoose={onroute} />{/snippet}
		</ChatComposer>
	</div>
</div>

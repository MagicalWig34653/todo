<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { api, ApiError, type ChatThread, type Project, type Question, type Role } from '#lib/api.js';
	import { announceNew, chatTime, clockTime, classifySendError, fromProjectComment, fromTaskComment, senderName, taskIDOfKey, threadHint, type ChatMessage, type Outgoing } from '#lib/chat.js';
	import { auth } from '#lib/auth.svelte.js';
	import { cardDetail } from '#lib/cardDetail.svelte.js';
	import { can } from '#lib/access.js';
	import { directory } from '#lib/assignees.svelte.js';
	import { errorMessage, t } from '#lib/i18n/index.js';
	import { sameList, startLiveRefresh } from '#lib/liveRefresh.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import ChatBody from './ChatBody.svelte';
	import ChatComposer from './ChatComposer.svelte';
	import ChatQuestion from './ChatQuestion.svelte';

	interface Props {
		project: Project;
		thread: ChatThread;
		role: Role;
		online: boolean;
		/** A message was stored: the list refetches (last message, order). */
		onsent: () => void;
		/** Phone: back to the list. */
		onback?: () => void;
	}
	let { project, thread, role, online, onsent, onback }: Props = $props();

	const taskID = $derived(thread.kind === 'card' ? taskIDOfKey(thread.key) : null);
	const selfID = $derived(auth.user?.id);
	let messages = $state<ChatMessage[] | null>(null);
	let loadFailed = $state(false);
	let outbox = $state<Outgoing[]>([]);
	let questions = $state<Question[]>([]);
	let body = $state('');
	let announcement = $state('');
	let scroller = $state<HTMLElement | null>(null);

	async function fetchMessages(): Promise<ChatMessage[]> {
		return taskID ? (await api.listComments(taskID)).map(fromTaskComment) : (await api.listProjectComments(project.id)).map(fromProjectComment);
	}
	async function fetchQuestions() {
		if (!taskID || thread.openQuestions === 0) return [];
		return (await api.listQuestions({ projectID: project.id, state: 'open', limit: 100 })).filter((q) => q.taskID === taskID);
	}
	async function load() {
		try {
			messages = await fetchMessages();
			loadFailed = false;
			questions = await fetchQuestions().catch(() => questions);
		} catch {
			loadFailed = true;
		}
	}
	/** Silent refetch: keeps the list when nothing changed; new messages of others are announced. */
	async function refresh() {
		if (!messages) return;
		const was = messages;
		const next = await fetchMessages();
		if (messages === was && !sameList(was, next)) {
			announcement = announceNew(was, next, selfID) ?? '';
			messages = next;
		}
		const q = await fetchQuestions().catch(() => questions);
		if (!sameList(q, questions)) questions = q;
	}
	onMount(() => {
		void load();
		return startLiveRefresh(refresh, { allowInDialog: true });
	});
	$effect(() => {
		void thread.openQuestions;
		if (messages) void fetchQuestions().then((q) => !sameList(q, questions) && (questions = q)).catch(() => undefined);
	});
	$effect(() => {
		void messages?.length;
		void outbox.length;
		void tick().then(() => scroller && (scroller.scrollTop = scroller.scrollHeight));
	});

	// ---- sending -----------------------------------------------------------------------------------------------
	const patch = (id: string, change: Partial<Outgoing>) => (outbox = outbox.map((o) => (o.id === id ? { ...o, ...change } : o)));
	/** Card comments carry no idempotency key: before a resend, look whether the first try arrived after all. */
	const arrived = (o: Outgoing) => !!messages?.some((m) => m.authorID === selfID && m.body === o.text && Date.parse(m.createdAt ?? '') >= o.at - 60_000);
	async function deliver(item: Outgoing) {
		patch(item.id, { state: 'sending', reason: undefined });
		try {
			if (taskID && item.state === 'failed') {
				messages = await fetchMessages().catch(() => messages);
				if (arrived(item)) {
					outbox = outbox.filter((o) => o.id !== item.id);
					return;
				}
			}
			const sent = taskID ? fromTaskComment(await api.createComment(taskID, item.text)) : fromProjectComment(await api.createProjectComment(project.id, item.text, item.key));
			messages = [...(messages ?? []).filter((m) => m.id !== sent.id), sent];
			outbox = outbox.filter((o) => o.id !== item.id);
			onsent();
		} catch (e) {
			const state = classifySendError(e, navigator.onLine);
			patch(item.id, { state, reason: state === 'rejected' ? errorMessage(e instanceof ApiError ? e.reason : undefined) : undefined });
		}
	}
	function send() {
		const text = body.trim();
		if (!text || !thread.canWrite) return;
		body = '';
		const item: Outgoing = { id: crypto.randomUUID(), text, at: Date.now(), key: crypto.randomUUID(), state: 'sending' };
		outbox = [...outbox, item];
		if (online) void deliver(item);
		else patch(item.id, { state: 'waiting' });
	}
	// Back online: waiting messages go out by themselves.
	$effect(() => {
		if (online) for (const o of outbox) if (o.state === 'waiting') void deliver(o);
	});
	function discard(o: Outgoing) {
		outbox = outbox.filter((x) => x.id !== o.id);
		if (!body) body = o.text;
	}

	const hint = $derived(threadHint(thread, role));
	const lastOwn = $derived.by(() => {
		const last = messages?.at(-1);
		return last && last.authorID === selfID && outbox.length === 0 ? last : null;
	});
	const openCard = () => taskID && cardDetail.open({ type: 'task', id: taskID });
	const title = $derived(thread.kind === 'project' ? t('chat.projectChat') : thread.title);
	const selfName = $derived(auth.user?.displayName);
</script>

<div class="flex h-full min-h-0 flex-col" data-testid="chat-conversation" data-thread={thread.key}>
	<header class="flex items-center gap-2 border-b px-3 py-2.5">
		{#if onback}
			<button type="button" class="hover:bg-muted focus-visible:ring-ring/60 -ml-1 min-h-11 shrink-0 rounded-lg px-2 text-sm font-medium outline-none focus-visible:ring-2" aria-label={t('chat.backLabel')} data-testid="chat-back" onclick={onback}>{t('chat.back')}</button>
		{/if}
		<div class="min-w-0 flex-1">
			<h3 class="truncate text-base font-bold" data-testid="chat-title">{title}</h3>
			<p class="text-muted-foreground truncate text-xs">{thread.kind === 'card' ? t('chat.cardSub') : t('chat.projectSub')}</p>
		</div>
		{#if taskID}<Button variant="outline" size="sm" data-testid="chat-open-card" onclick={openCard}>{t('chat.openCard')}</Button>{/if}
	</header>

	<div class="sr-only" aria-live="polite" role="log" aria-label={t('chat.liveRegion')} data-testid="chat-live">{announcement}</div>

	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<div bind:this={scroller} class="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-3" role="region" aria-label={t('chat.messages')} tabindex="0">
		{#if loadFailed}
			<div class="flex flex-col items-start gap-2 text-sm" role="alert" data-testid="chat-load-failed">
				<p>{t('chat.loadFailed')}</p>
				<Button variant="outline" size="sm" onclick={load}>{t('chat.retry')}</Button>
			</div>
		{:else if messages === null}
			<p class="text-muted-foreground text-sm" role="status">{t('chat.messagesLoading')}</p>
		{:else if messages.length === 0 && outbox.length === 0}
			<p class="text-muted-foreground max-w-md text-sm" data-testid="chat-empty">{thread.kind === 'project' ? t('chat.empty') : t('chat.emptyThread')}</p>
		{/if}
		{#each messages ?? [] as m (m.id)}
			{@const mine = m.authorID === selfID && m.authorKind === 'person'}
			<div class={['flex max-w-[85%] flex-col gap-0.5 rounded-2xl px-3 py-2', mine ? 'bg-ui-accent-soft self-end' : 'bg-muted self-start']} data-testid="chat-message" data-mine={mine}>
				<span class="text-muted-foreground text-xs font-semibold" data-testid="chat-author">{senderName(m, selfName)}<span class="font-normal"> · {chatTime(m.createdAt)}</span></span>
				<ChatBody body={m.body} />
			</div>
		{/each}
		{#if lastOwn}
			<p class="text-muted-foreground self-end text-xs" data-testid="chat-sent">{t(thread.kind === 'card' ? 'chat.sentHint' : 'chat.sentHintProject', { time: clockTime(lastOwn.createdAt) })}</p>
		{/if}
		{#each outbox as o (o.id)}
			<div class="flex max-w-[85%] flex-col gap-1 self-end" data-testid="chat-outgoing" data-state={o.state}>
				<div class="bg-ui-accent-soft rounded-2xl px-3 py-2"><ChatBody body={o.text} /></div>
				{#if o.state === 'waiting'}
					<p class="text-muted-foreground text-xs" role="status">{t('chat.waiting')}</p>
				{:else if o.state === 'sending'}
					<p class="text-muted-foreground text-xs" role="status">{t('chat.sending')}</p>
				{:else}
					<div class="border-destructive/40 text-foreground flex flex-wrap items-center gap-2 rounded-lg border px-2 py-1.5 text-xs" role="alert">
						<span>{o.state === 'rejected' ? t('chat.rejected', { reason: o.reason ?? '' }) : t('chat.failed')}</span>
						{#if o.state === 'failed'}<Button size="xs" variant="outline" data-testid="chat-resend" onclick={() => deliver(o)}>{t('chat.resend')}</Button>{/if}
						<Button size="xs" variant="ghost" data-testid="chat-discard" onclick={() => discard(o)}>{t('chat.discard')}</Button>
					</div>
				{/if}
			</div>
		{/each}
		{#each questions as q (q.id)}
			<ChatQuestion question={q} forMe={thread.openQuestionForMe} canAnswer={can(role, 'comment')} onopen={openCard} />
		{/each}
	</div>

	<div class="border-t p-3 pb-[max(0.75rem,var(--safe-bottom))]">
		{#if hint}
			<p class="bg-muted/60 rounded-xl p-3 text-sm" data-testid="chat-hint">{hint}</p>
		{:else}
			<ChatComposer
				bind:value={body}
				placeholder={t(thread.kind === 'card' ? 'chat.placeholder.card' : 'chat.placeholder.project')}
				label={t(thread.kind === 'card' ? 'chat.fieldLabel.card' : 'chat.fieldLabel.project')}
				hint={t(thread.kind === 'card' ? 'chat.fieldHint.card' : 'chat.fieldHint.project')}
				onsend={send}
				loadCards={async () => (await api.listTasks(project.id)).map((x) => ({ id: x.id, title: x.title }))}
				loadPeople={async () => {
					await directory.load(project.id);
					return directory.people(project.id);
				}}
			/>
		{/if}
	</div>
</div>

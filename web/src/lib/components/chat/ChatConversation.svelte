<script lang="ts">
	import { whoSentence } from '#lib/lockSentences.js';
	import LoadFailed from '#lib/components/app/LoadFailed.svelte';
	import LoadingPlaceholder from '#lib/components/LoadingPlaceholder.svelte';
	import { onMount, tick } from 'svelte';
	import { api, ApiError, type ChatRoleAsk, type ChatThread, type FeedItem, type Project, type Question, type Role } from '#lib/api.js';
	import { announceNew, chatTime, classifySendError, fromProjectComment, fromTaskComment, questionForMe, roleRequestFor, senderLine, taskIDOfKey, threadHint, timeline, type ChatMessage, type Outgoing } from '#lib/chat.js';
	import { clockTime } from '#lib/clockTime.js';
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
		/** The role the person asked for already (from the server), if any. */
		roleRequest?: ChatRoleAsk | null;
		/** Everybody who can read the project; the directory only lists people for those who may assign. */
		readerCount?: number;
		/** A message was stored: the list refetches (last message, order). */
		onsent: () => void;
		/** Phone: back to the list. */
		onback?: () => void;
	}
	let { project, thread, role, online, roleRequest = null, readerCount = 0, onsent, onback }: Props = $props();

	const taskID = $derived(thread.kind === 'card' ? taskIDOfKey(thread.key) : null);
	const selfID = $derived(auth.user?.id);
	let messages = $state<ChatMessage[] | null>(null);
	let loadFailed = $state(false);
	let outbox = $state<Outgoing[]>([]);
	let questions = $state<Question[]>([]);
	let body = $state('');
	let announcement = $state('');
	let scroller = $state<HTMLElement | null>(null);
	/** Project chat only: review, question and done lines of the project between the messages (concept 10.3). */
	let events = $state<FeedItem[]>([]);
	let doneTasks = $state<ReadonlySet<string>>(new Set());

	async function fetchMessages(): Promise<ChatMessage[]> {
		return taskID ? (await api.listComments(taskID)).map(fromTaskComment) : (await api.listProjectComments(project.id)).map(fromProjectComment);
	}
	async function fetchEvents() {
		if (taskID) return;
		const items = (await api.feed({ projectID: project.id, limit: 50 })).items.filter((e) => ['review.requested', 'question.asked', 'task.status_changed'].includes(e.kind));
		if (items.some((e) => e.kind === 'task.status_changed')) {
			const done = new Set((await api.listTasks(project.id, false, { compact: true })).filter((x) => x.status === 'done').map((x) => x.id));
			if (!sameList([...done], [...doneTasks])) doneTasks = done;
		}
		if (!sameList(items, events)) events = items;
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
			void fetchEvents().catch(() => undefined);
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
		await fetchEvents().catch(() => undefined);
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
	const entries = $derived(timeline(messages ?? [], events, doneTasks));
	const people = $derived(Math.max(readerCount, directory.people(project.id).length));
	const sub = $derived(thread.kind === 'card' ? t('chat.cardSub') : people > 1 ? t('chat.projectSubMany', { count: people }) : people === 1 ? t('chat.projectSubOne') : t('chat.projectSub'));

	// Blocked by the role: the way forward is asking for it (concept 10.3).
	const ask = $derived(roleRequestFor(thread, role));
	let asked = $state<ChatRoleAsk | null>(null);
	let askFailed = $state(false);
	let asking = $state(false);
	const alreadyAsked = $derived(asked ?? roleRequest);
	async function requestRole() {
		if (!ask || asking) return;
		asking = true;
		askFailed = false;
		try {
			asked = (await api.requestChatRole(project.id, ask)).role ?? ask;
		} catch {
			askFailed = true;
		} finally {
			asking = false;
		}
	}
	onMount(() => void directory.load(project.id).catch(() => undefined));
</script>

<div class="flex h-full min-h-0 flex-col" data-testid="chat-conversation" data-thread={thread.key}>
	<header class="flex items-center gap-2 border-b px-3 py-2.5">
		{#if onback}
			<Button variant="ghost" class="-ml-1 min-h-11 shrink-0 px-2 font-medium" aria-label={t('chat.backLabel')} data-testid="chat-back" onclick={onback}>{t('chat.back')}</Button>
		{/if}
		<div class="min-w-0 flex-1">
			<h3 class="truncate text-lg font-medium" data-testid="chat-title">{title}</h3>
			<p class="text-muted-foreground truncate text-xs">{sub}</p>
		</div>
		{#if taskID}<Button variant="outline" size="sm" data-testid="chat-open-card" onclick={openCard}>{t('chat.openCard')}</Button>{/if}
	</header>

	<!-- On the phone the conversation covers the list, which carries the notice on the desktop: say it here as well. -->
	{#if !online && onback}
		<p class="bg-muted/60 border-b px-3 py-2 text-xs" role="status" data-testid="chat-offline-conversation">{t('chat.offline')}</p>
	{/if}

	<div class="sr-only" aria-live="polite" role="log" aria-label={t('chat.liveRegion')} data-testid="chat-live">{announcement}</div>

	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<div bind:this={scroller} class="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-3" role="region" aria-label={t('chat.messages')} tabindex="0">
		{#if loadFailed}
			<LoadFailed text={t('chat.loadFailed')} onretry={load} testid="chat-load-failed" />
		{:else if messages === null}
			<LoadingPlaceholder label={t('chat.messagesLoading')} testid="chat-conversation-loading" blocks={['col-span-2 h-10']} />
		{:else if messages.length === 0 && outbox.length === 0}
			<p class="text-muted-foreground max-w-md text-sm" data-testid="chat-empty">{thread.kind === 'project' ? t('chat.empty') : t('chat.emptyThread')}</p>
		{/if}
		{#each entries as entry (entry.type === 'message' ? entry.message.id : `event:${entry.id}`)}
			{#if entry.type === 'event'}
				<p class="text-muted-foreground self-center px-2 text-center text-xs [overflow-wrap:anywhere]" data-testid="chat-event">{entry.text}</p>
			{:else}
				{@const m = entry.message}
				{@const mine = m.authorID === selfID && m.authorKind === 'person'}
				<div class={['flex max-w-[85%] flex-col gap-0.5 rounded-2xl px-3 py-2', mine ? 'surface-well self-end' : 'surface-module self-start']} data-testid="chat-message" data-mine={mine}>
					<span class="text-muted-foreground text-xs font-semibold" data-testid="chat-author">{senderLine(m, selfName, chatTime(m.createdAt))}</span>
					<ChatBody body={m.body} />
				</div>
				{#if lastOwn && lastOwn.id === m.id}
					<p class="text-muted-foreground self-end text-xs" data-testid="chat-sent">{t(thread.kind === 'card' ? 'chat.sentHint' : 'chat.sentHintProject', { time: clockTime(lastOwn.createdAt) })}</p>
				{/if}
			{/if}
		{/each}
		{#each outbox as o (o.id)}
			<div class="flex max-w-[85%] flex-col gap-1 self-end" data-testid="chat-outgoing" data-state={o.state}>
				<div class="surface-well rounded-2xl px-3 py-2"><ChatBody body={o.text} /></div>
				{#if o.state === 'waiting'}
					<p class="text-muted-foreground text-xs" role="status">{t('chat.waiting')}</p>
				{:else if o.state === 'sending'}
					<p class="text-muted-foreground text-xs" role="status">{t('chat.sending')}</p>
				{:else}
					<div class="bg-destructive/10 text-foreground flex flex-wrap items-center gap-2 rounded-lg px-2 py-1.5 text-xs" role="alert">
						<span>{o.state === 'rejected' ? t('chat.rejected', { reason: o.reason ?? '' }) : t('chat.failed')}</span>
						{#if o.state === 'failed'}<Button size="xs" variant="outline" data-testid="chat-resend" onclick={() => deliver(o)}>{t('chat.resend')}</Button>{/if}
						<Button size="xs" variant="ghost" data-testid="chat-discard" onclick={() => discard(o)}>{t('chat.discard')}</Button>
					</div>
				{/if}
			</div>
		{/each}
		{#each questions as q (q.id)}
			<ChatQuestion question={q} forMe={questionForMe(q, selfID)} canAnswer={can(role, 'comment')} onopen={openCard} />
		{/each}
	</div>

	<div class="border-t p-3 pb-[max(0.75rem,var(--safe-bottom))]">
		{#if hint}
			<div class="surface-well flex flex-col items-start gap-2 rounded-xl p-3 text-sm">
				<p data-testid="chat-hint">{hint} {whoSentence('lock.managedBy', project)}</p>
				{#if ask}
					{#if alreadyAsked && (alreadyAsked === 'edit' || alreadyAsked === ask)}
						<p class="text-muted-foreground text-xs" role="status" data-testid="chat-role-asked">{t('chat.roleRequest.sent', { role: t(`chat.roleName.${alreadyAsked}`) })}</p>
					{:else}
						<Button size="sm" variant="outline" disabled={asking} data-testid="chat-role-request" onclick={requestRole}>{t(`chat.roleRequest.${ask}`)}</Button>
					{/if}
					{#if askFailed}<p class="text-destructive text-xs" role="alert">{t('chat.roleRequest.failed')}</p>{/if}
				{/if}
			</div>
		{:else}
			<ChatComposer
				bind:value={body}
				placeholder={t(thread.kind === 'card' ? 'chat.placeholder.card' : 'chat.placeholder.project')}
				label={t(thread.kind === 'card' ? 'chat.fieldLabel.card' : 'chat.fieldLabel.project')}
				hint={t(thread.kind === 'card' ? 'chat.fieldHint.card' : 'chat.fieldHint.project')}
				onsend={send}
				loadCards={async () => (await api.listTasks(project.id, false, { compact: true })).map((x) => ({ id: x.id, title: x.title }))}
				loadPeople={async () => {
					await directory.load(project.id);
					return directory.people(project.id);
				}}
			/>
		{/if}
	</div>
</div>

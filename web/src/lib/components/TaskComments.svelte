<script lang="ts">
	import LoadFailed from './app/LoadFailed.svelte';
	import { rememberView, seenView, viewStamp } from '#lib/viewCache.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { onMount, tick, untrack } from 'svelte';
	import { api, type Comment, type CommentThread } from '#lib/api.js';
	import Timestamp from './Timestamp.svelte';
	import { auth } from '#lib/auth.svelte.js';
	import { t } from '#lib/i18n/index.js';
	import { assistantNote } from '#lib/assistantUsage.js';
	import { instant, isTemporary, temporaryID } from '#lib/instant.svelte.js';
	import { attempt, attemptLoad } from '#lib/notice.svelte.js';
	import { personName } from '#lib/people.js';
	import { sameList, startLiveRefresh } from '#lib/liveRefresh.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Textarea } from '#lib/components/ui/textarea/index.js';
	import { AttachProblem, attachFile } from '#lib/attachFile.js';
	import type { MessageKey } from '#lib/i18n/index.js';
	import Avatar from './app/Avatar.svelte';
	import UnsentText from './UnsentText.svelte';
	import ChatField from './card/ChatField.svelte';
	import ReactionMarks from './card/ReactionMarks.svelte';
	import type { Reaction, ReactionKind } from '#lib/reactions.js';
	import Lock from '@lucide/svelte/icons/lock';
	import Bot from '@lucide/svelte/icons/bot';
	import Paperclip from '@lucide/svelte/icons/paperclip';
	import FileViewer from './files/FileViewer.svelte';
	import FoldToggle from './files/FoldToggle.svelte';
	import { isImage, type ViewedFile } from '#lib/attachments.js';

	/**
	 * `chat` (card detail): message bubbles by author (you right, others and agents left), relative time, the rounded
	 * composer with a paperclip below the history; `onattached` runs after a file was uploaded.
	 * `thread` selects whose chat it is: the task's own (default) or one question's / review's.
	 */
	/** `readOnlyReason`: without the role to comment the history stays, the composer is replaced by this reason. */
	let { taskID, onchanged, chat = false, onattached, thread = 'task', readOnlyReason, foldFiles }: { taskID: string; onchanged?: () => unknown; chat?: boolean; onattached?: () => unknown; thread?: CommentThread; readOnlyReason?: string; foldFiles?: string[] } = $props();
	/**
	 * `foldFiles`: the files a pending review names (card 4667F414). File messages carrying only other files start folded
	 * away behind the same row as under "Anhänge"; the count is of those other files, so both rows agree.
	 */
	let showFiles = $state(false);
	let viewing = $state<ViewedFile | null>(null);
	const keep = $derived(new Set((foldFiles ?? []).map((id) => id.toLowerCase())));
	/** A file message that is folded away: folding is on and none of its files is one the review names. */
	const folds = (c: Comment) => !!foldFiles?.length && c.kind === 'attachment' && !(c.attachments ?? []).some((a) => keep.has(a.id.toLowerCase()));
	const threadKey = $derived(JSON.stringify(thread));
	let fileInput = $state<HTMLInputElement | null>(null);
	let attaching = $state(false);
	let attachProblem = $state<string | null>(null);
	async function attach() {
		const file = fileInput?.files?.[0];
		if (!file) return;
		attachProblem = null;
		attaching = true;
		showFiles = true;
		try {
			await attempt(async () => {
				try {
					await attachFile(taskID, file, 'reference', thread);
				} catch (e) {
					if (e instanceof AttachProblem) {
						attachProblem = t(`attachments.problem.${e.problem}` as MessageKey);
						return;
					}
					throw e;
				}
				if (onattached) instant.refresh([onattached]);
			});
		} finally {
			attaching = false;
			if (fileInput) fileInput.value = '';
		}
	}
	const initials = $derived(auth.user?.displayName ?? '?');

	const listKey = $derived(`comments:${taskID}:${threadKey}`);
	/** As read from the server; `items` shows the changes of this tab over it. */
	let read = $state.raw<Comment[]>([]);
	const items = $derived(instant.show(listKey, read));
	/** What the chat shows now; the viewer walks through its pictures in this order (card 992DDF0D). */
	const visible = $derived(items.filter((c) => showFiles || !folds(c)));
	const chatImages = $derived(visible.flatMap((c) => c.attachments ?? []).filter((a) => isImage(a.mediaType)));
	let body = $state('');
	let editingID = $state<string | null>(null);
	let draft = $state('');
	let loaded = $state(false);
	let loadFailed = $state(false);
	let scroller = $state<HTMLElement | null>(null);
	let stickToEnd = true;
	function onscroll() {
		if (scroller) stickToEnd = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 48;
	}
	/** New messages scroll into view only when the reader was already at the end. */
	$effect(() => {
		void items.length;
		if (!chat || !stickToEnd) return;
		tick().then(() => {
			if (scroller) scroller.scrollTop = scroller.scrollHeight;
		});
	});
	const isMine = (c: Comment) => c.authorKind !== 'agent' && c.authorID === auth.user?.id;
	const authorOf = (c: Comment) =>
		c.authorKind === 'agent' ? c.authorLabel?.trim() || t('comments.agent') : isMine(c) ? t('comments.mine') : personName(c.authorName, t('comments.other'));

	/** Kept for the chats of a question or review only: a task's own chat can hold hundreds of files, too much to draw at once. */
	const viewKey = () => `comments:${taskID}:${threadKey}`;
	const keepView = (key: string, value: Comment[], stamp: number) => thread !== 'task' && rememberView(key, value, stamp);
	async function load() {
		const stamp = viewStamp();
		const key = viewKey();
		try {
			const next = await api.listComments(taskID, thread);
			keepView(key, next, stamp);
			if (key !== viewKey()) return;
			read = next;
			loadFailed = false;
		} catch (e) {
			loadFailed = true;
			throw e;
		} finally {
			loaded = true;
		}
	}
	/** Silent refetch (focus, visibility, interval): keeps the list when nothing changed and never interrupts an edit. */
	async function refresh() {
		if (editingID) return;
		const before = read;
		const key = viewKey();
		const stamp = viewStamp();
		const next = await api.listComments(taskID, thread);
		keepView(key, next, stamp);
		if (key !== viewKey()) return;
		if (!editingID && read === before && !sameList(read, next)) read = next;
	}
	// The chat lives in the card window (a dialog); it must keep refreshing there. Refresh never touches the draft.
	onMount(() => startLiveRefresh(refresh, { allowInDialog: chat }));
	/** Primitive on purpose: `taskID={task.id}` reads `task`, so a reloaded task list would rerun the effect (a needless refetch). */
	const taskKey = $derived(taskID);
	$effect(() => {
		void taskKey;
		void threadKey;
		editingID = null;
		// A chat seen before is there at once, also when its block is drawn anew (the answered question, card 2ECC9F8C).
		const seen = untrack(() => seenView<Comment[]>(viewKey()));
		read = seen ?? [];
		loaded = seen !== undefined;
		untrack(() => attemptLoad(load));
	});

	const behind = () => (onchanged ? [onchanged] : []);
	function add(e: Event) {
		e.preventDefault();
		const v = body.trim();
		if (!v) return;
		// The field is free for the next message at once; a refused one comes back into it.
		body = '';
		stickToEnd = true;
		const line: Comment = { id: temporaryID(), taskID, authorID: auth.user?.id ?? '', authorName: auth.user?.displayName, body: v, version: 0, createdAt: new Date().toISOString() };
		const [to, where, shownAt] = [taskID, thread, listKey];
		void instant.run<Comment[], Comment>(listKey, {
			what: v,
			patch: (list) => [...list, line],
			send: () => api.createComment(to, v, where),
			adopt: (made) => (read = [...read.filter((x) => x.id !== made.id), made]),
			refresh: behind(),
			text: { key: listKey, value: v },
			// Without a read list there is nothing to compare with: a lost answer stays "unclear" then.
			created: !loaded || loadFailed ? undefined : {
				title: v,
				known: read.map((c) => c.id),
				list: async () => {
					const next = await api.listComments(to, where);
					if (shownAt === listKey) read = next;
					return next.filter((c) => c.authorID === auth.user?.id).map((c) => ({ id: c.id, title: c.body, createdAt: c.createdAt }));
				}
			}
		});
	}
	const editKey = (c: Comment) => `comment:${c.id}`;
	const put = (saved: Comment) => (read = read.map((x) => (x.id === saved.id ? saved : x)));
	const newest = (c: Comment) => read.find((x) => x.id === c.id) ?? c;
	function save(c: Comment) {
		const v = draft.trim();
		editingID = null;
		if (!v || v === c.body) return;
		void instant.run<Comment[], Comment>(listKey, {
			what: c.body,
			queue: editKey(c),
			patch: (list) => list.map((x) => (x.id === c.id ? { ...x, body: v } : x)),
			send: () => api.updateComment(newest(c), v),
			adopt: put,
			refresh: behind(),
			text: { key: editKey(c), value: v }
		});
	}
	function editAgain(c: Comment, text: string) {
		draft = text;
		editingID = c.id;
	}
	function react(c: Comment, kind: ReactionKind, on: boolean) {
		const me = auth.user;
		const own = (r: Reaction) => r.kind === kind && r.actorKind === 'person' && r.actorID === me?.id;
		void instant.run<Comment[], Reaction[]>(listKey, {
			what: c.body,
			queue: editKey(c),
			patch: (list) =>
				list.map((x) => {
					if (x.id !== c.id) return x;
					const others = (x.reactions ?? []).filter((r) => !own(r));
					return { ...x, reactions: on ? [...others, { kind, actorKind: 'person', actorID: me?.id, actorName: me?.displayName }] : others };
				}),
			send: () => (on ? api.reactToComment(c, kind) : api.removeReaction(c, kind)),
			adopt: (reactions) => put({ ...newest(c), reactions })
		});
	}
	/** Gone for good: this one waits for the server, the key shows it. */
	let deletingID = $state<string | null>(null);
	async function remove(c: Comment) {
		if (deletingID) return;
		deletingID = c.id;
		const ok = await attempt(() => api.deleteComment(newest(c)), load);
		deletingID = null;
		if (!ok) return;
		read = read.filter((x) => x.id !== c.id);
		instant.refresh(behind());
	}
</script>

{#snippet composer()}
	{#if readOnlyReason}
		<p class="text-muted-foreground flex items-start gap-2 text-xs" data-testid="comments-readonly"><Lock class="mt-px size-3.5 shrink-0" aria-hidden="true" />{readOnlyReason}</p>
	{:else}
	<UnsentText name={listKey} empty={!body.trim()} onrestore={(text) => (body = text)} />
	<form class="flex items-start gap-3" onsubmit={add} data-testid="comment-composer">
		<Avatar name={initials} userID={auth.user?.id} class="mt-0.5 size-9 text-xs ring-0" />
		<ChatField bind:value={body} placeholder={t('card.comment.placeholder')} label={t('comments.new')} sendLabel={t('comments.add')} onsend={() => add(new Event('submit'))} sendTestid="comment-send">
			{#snippet actions()}
				<Input {@attach (node: HTMLInputElement) => { fileInput = node; }} bind:value={() => '', () => {}} type="file" class="hidden" tabindex={-1} aria-hidden="true" accept="image/png,image/jpeg,image/webp,application/pdf" data-testid="comment-file" onchange={attach} />
				<Button variant="ghost" size="icon" class="text-muted-foreground hit-area rounded-full" aria-label={t('card.comment.attach')} title={t('card.comment.attach')} disabled={attaching} onclick={() => fileInput?.click()}>
					<Paperclip class="size-4.5" aria-hidden="true" />
				</Button>
			{/snippet}
		</ChatField>
	</form>
	{#if attachProblem}<p role="alert" class="text-destructive text-xs">{attachProblem}</p>{/if}
	{/if}
{/snippet}

{#snippet bubbles()}
	{@const fileCount = items.filter(folds).reduce((n, c) => n + Math.max(1, c.attachments?.length ?? 0), 0)}
	{#if fileCount > 0}
		<FoldToggle bind:open={showFiles} label={t('cc.review.files.chatOthers', { count: fileCount })} testid="chat-files-toggle" />
	{/if}
	<ul class="flex max-h-80 min-h-0 flex-col gap-3 overflow-y-auto py-1" bind:this={scroller} {onscroll} data-testid="chat-history" aria-live="polite">
		{#each visible as c (c.id)}
			{@const mine = isMine(c)}
			{@const agent = c.authorKind === 'agent'}
			<li class="flex items-start gap-2.5 {editingID === c.id ? 'w-full' : 'max-w-[85%]'} {mine ? 'self-end' : 'self-start'}" data-testid="comment" data-author-kind={agent ? 'agent' : 'person'} data-mine={mine} aria-busy={isTemporary(c.id) || undefined} inert={isTemporary(c.id)}>
				<!-- A person's picture stands left of name and text; an agent keeps its symbol in the name line. -->
				{#if !agent}<Avatar name={(mine ? auth.user?.displayName : c.authorName)?.trim() || '?'} userID={c.authorID} class="size-9 text-xs ring-0" />{/if}
				<div class="flex min-w-0 flex-col items-start gap-0.5 {editingID === c.id ? 'flex-1' : ''}">
					<div class="text-muted-foreground flex items-center gap-1.5 text-xs">
						{#if agent}<Bot class="size-3.5" aria-hidden="true" />{/if}
						<span data-testid="comment-author">{authorOf(c)}</span>
						{#if c.createdAt}<Timestamp value={c.createdAt} testid="comment-time" />{/if}
					</div>
					{#if editingID === c.id}
						<div class="w-full">
							<Textarea bind:value={draft} aria-label={t('comments.edit')} />
							<div class="mt-1 flex gap-1">
								<Button size="sm" onclick={() => save(c)}>{t('common.save')}</Button>
								<Button size="sm" variant="ghost" onclick={() => (editingID = null)}>{t('common.cancel')}</Button>
							</div>
						</div>
					{:else}
						{#if c.kind === 'attachment' && c.attachments?.length}
							<div class="flex flex-col gap-1" data-testid="comment-attachment">
								{#each c.attachments as a (a.id)}
									<Button variant="ghost" onclick={() => (viewing = a)} aria-label={`${t('files.view')}: ${a.filename}`} class={['h-auto max-w-full shrink justify-start gap-2 overflow-hidden rounded-2xl p-1.5 pe-3 text-start font-medium whitespace-normal [overflow-wrap:anywhere]', mine ? 'bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground rounded-br-md' : 'surface-module rounded-bl-md'].join(' ')}>
										{#if a.mediaType.startsWith('image/')}
											<img src={api.attachmentThumbURL(a.id)} alt={a.filename} loading="lazy" class="size-16 shrink-0 rounded-lg object-cover" />
										{:else}
											<Paperclip class="size-4 shrink-0" aria-hidden="true" />
										{/if}
										<span class="min-w-0">{a.filename}</span>
									</Button>
								{/each}
							</div>
						{:else}
							<p class="rounded-2xl px-3.5 py-2 text-sm [overflow-wrap:anywhere] whitespace-pre-wrap {mine ? 'bg-primary text-primary-foreground rounded-br-md' : agent ? 'surface-module rounded-bl-md' : 'surface-well rounded-bl-md'}">{c.body}</p>
						{/if}
						<UnsentText name={editKey(c)} onrestore={(text) => editAgain(c, text)} />
						{#if assistantNote(c)}<span class="text-muted-foreground text-xs" data-testid="comment-assistant-state">{t(assistantNote(c)!)}</span>{/if}
						<ReactionMarks reactions={c.reactions} mineID={auth.user?.id} ontoggle={readOnlyReason ? undefined : (kind, on) => react(c, kind, on)} />
						{#if mine}
							<span class="flex gap-1">
								<Button size="xs" variant="ghost" onclick={() => ((editingID = c.id), (draft = c.body))}>{t('comments.edit')}</Button>
								<Button size="xs" variant="ghost" loading={deletingID === c.id} onclick={() => remove(c)}>{t('common.delete')}</Button>
							</span>
						{/if}
					{/if}
				</div>
			</li>
		{/each}
	</ul>
{/snippet}

{#if chat}
	<div class="flex flex-col gap-2">
		{#if !loaded}
			<!-- As high as the line of an empty chat: most chats are empty, and nothing below may move when that arrives. -->
			<div class="surface-well h-4 animate-pulse rounded-full" role="status" aria-label={t('common.loading')} data-testid="comments-loading"></div>
		{:else if loadFailed && items.length === 0}
			<LoadFailed text={t('common.loadFailed')} onretry={() => attempt(load)} testid="comments-error" />
		{:else if items.length === 0}<p class="text-muted-foreground text-xs" data-testid="comments-empty">{t(readOnlyReason ? 'card.chat.emptyRead' : 'card.chat.empty')}</p>{/if}
		{#if items.length > 0}{@render bubbles()}{/if}
		{@render composer()}
	</div>
{:else}
<div class="flex flex-col gap-2">
	{#if !loaded}
		<div class="surface-well h-16 animate-pulse rounded-2xl" role="status" aria-label={t('common.loading')} data-testid="comments-loading"></div>
	{:else if loadFailed && items.length === 0}
		<LoadFailed text={t('common.loadFailed')} onretry={() => attempt(load)} testid="comments-error" />
	{:else if items.length === 0}<p class="text-muted-foreground text-xs">{t('comments.empty')}</p>{/if}
	<ul class="flex flex-col gap-2">
		{#each items as c (c.id)}
			{@const mine = c.authorID === auth.user?.id}
			<li class="bg-muted/40 rounded-md p-2 text-sm" data-testid="comment" aria-busy={isTemporary(c.id) || undefined} inert={isTemporary(c.id)}>
				<div class="text-muted-foreground mb-1 flex items-center justify-between text-xs">
					<span><span data-testid="comment-author">{mine ? t('comments.mine') : personName(c.authorName, t('comments.other'))}</span> · <Timestamp value={c.createdAt} testid="comment-time" /></span>
					{#if mine && editingID !== c.id}
						<span class="flex gap-1">
							<Button size="xs" variant="ghost" onclick={() => ((editingID = c.id), (draft = c.body))}>{t('comments.edit')}</Button>
							<Button size="xs" variant="ghost" loading={deletingID === c.id} onclick={() => remove(c)}>{t('common.delete')}</Button>
						</span>
					{/if}
				</div>
				{#if editingID === c.id}
					<Textarea bind:value={draft} aria-label={t('comments.edit')} />
					<div class="mt-1 flex gap-1">
						<Button size="sm" onclick={() => save(c)}>{t('common.save')}</Button>
						<Button size="sm" variant="ghost" onclick={() => (editingID = null)}>{t('common.cancel')}</Button>
					</div>
				{:else}
					<p class="whitespace-pre-wrap">{c.body}</p>
					<UnsentText name={editKey(c)} onrestore={(text) => editAgain(c, text)} />
					{#each c.attachments ?? [] as a (a.id)}
						<Button variant="link" size="sm" class="h-auto justify-start p-0 whitespace-normal" onclick={() => (viewing = a)}>{a.filename}</Button>
					{/each}
				{/if}
			</li>
		{/each}
	</ul>
	<UnsentText name={listKey} empty={!body.trim()} onrestore={(text) => (body = text)} />
	<form class="flex flex-col gap-1" onsubmit={add}>
		<Textarea bind:value={body} placeholder={t('comments.new')} aria-label={t('comments.new')} />
		<div><Button type="submit" size="sm" disabled={!body.trim()}>{t('comments.add')}</Button></div>
	</form>
</div>
{/if}
<FileViewer bind:file={viewing} siblings={chatImages} />

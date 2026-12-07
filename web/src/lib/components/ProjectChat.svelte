<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { api, type ChatThreads, type Project } from '#lib/api.js';
	import { applyRead, PROJECT_KEY, pickThread, type ThreadFilter } from '#lib/chat.js';
	import { auth } from '#lib/auth.svelte.js';
	import { t } from '#lib/i18n/index.js';
	import { sameList, startLiveRefresh } from '#lib/liveRefresh.js';
	import { attempt } from '#lib/notice.svelte.js';
	import { workspace } from '#lib/workspace.svelte.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Checkbox } from '#lib/components/ui/checkbox/index.js';
	import ChatConversation from './chat/ChatConversation.svelte';
	import ChatThreadList from './chat/ChatThreadList.svelte';

	/** Tab "Chat" of a project (concept 10.3): conversation list left, the chosen conversation right; on the phone one after the other. */
	let { project, thread: wanted }: { project: Project; thread?: string } = $props();

	const initialKey = untrack(() => wanted);
	let data = $state<ChatThreads | null>(null);
	let failed = $state(false);
	let filter = $state<ThreadFilter>('all');
	let selectedKey = $state<string | null>(initialKey ?? null);
	/** Phone: the conversation fills the screen. */
	let opened = $state(!!initialKey);
	let width = $state(1024);
	let online = $state(typeof navigator === 'undefined' ? true : navigator.onLine);
	let visible = $state(typeof document === 'undefined' ? true : document.visibilityState === 'visible');
	const twoPane = $derived(width >= 640);
	const projectID = $derived(project.id);

	const selected = $derived(data ? (data.threads.find((x) => x.key === selectedKey) ?? pickThread(data.threads, wanted)) : null);
	/** The conversation is on screen right now. */
	const showing = $derived(!!selected && (twoPane || opened) && visible);

	async function load() {
		try {
			const next = await api.chatThreads(projectID);
			data = next;
			failed = false;
		} catch {
			if (!data) failed = true;
		}
	}
	async function refresh() {
		const next = await api.chatThreads(projectID);
		if (!data || !sameList([data], [next])) data = next;
	}
	onMount(() => {
		void load();
		const up = () => (online = true);
		const down = () => (online = false);
		const vis = () => (visible = document.visibilityState === 'visible');
		window.addEventListener('online', up);
		window.addEventListener('offline', down);
		document.addEventListener('visibilitychange', vis);
		const stop = startLiveRefresh(refresh, { allowInDialog: true });
		return () => {
			stop();
			window.removeEventListener('online', up);
			window.removeEventListener('offline', down);
			document.removeEventListener('visibilitychange', vis);
		};
	});

	// ---- read state: opening or showing a conversation reads it; new messages in the open conversation read at once ----
	const reading = new Set<string>();
	$effect(() => {
		const key = selected?.key;
		const unread = selected?.unread ?? 0;
		if (!showing || !key || unread === 0 || reading.has(key)) return;
		reading.add(key);
		api.markChatRead(projectID, key)
			.then(() => {
				if (data) data = applyRead(data, key);
				workspace.noteChatRead(projectID, key, unread);
			})
			.catch(() => undefined)
			.finally(() => reading.delete(key));
	});

	// Phone: the back button of the browser leads from the conversation to the list.
	let pushed = false;
	function pick(key: string) {
		selectedKey = key;
		if (!twoPane && !opened) {
			opened = true;
			history.pushState({ todoChat: true }, '');
			pushed = true;
		}
	}
	function back() {
		if (pushed) history.back();
		else opened = false;
	}
	onMount(() => {
		const pop = () => {
			if (pushed) {
				pushed = false;
				opened = false;
			}
		};
		window.addEventListener('popstate', pop);
		return () => window.removeEventListener('popstate', pop);
	});

	// ---- notifications of this project: all messages of the project chat, @ mentions, replies -----------------------------
	type Switch = 'notifyProjectChat' | 'notifyMentions' | 'notifyReplies';
	let override = $state<Partial<Record<Switch, boolean>>>({});
	const switches = [
		{ key: 'notifyMentions', label: 'chat.prefs.mentions', id: 'chat-notify-mentions' },
		{ key: 'notifyReplies', label: 'chat.prefs.replies', id: 'chat-notify-replies' },
		{ key: 'notifyProjectChat', label: 'chat.prefs.label', id: 'chat-notify' }
	] as const;
	const isOn = (key: Switch): boolean => override[key] ?? data?.[key] ?? key !== 'notifyProjectChat';
	async function setSwitch(key: Switch, on: boolean) {
		const before = isOn(key);
		override = { ...override, [key]: on };
		const ok = await attempt(() => api.setChatPrefs(projectID, { [key]: on }));
		if (!ok) override = { ...override, [key]: before };
	}
</script>

<div bind:clientWidth={width} class="flex flex-col gap-2" data-testid="project-chat">
	{#if !online}
		<p class="bg-muted/60 rounded-xl px-3 py-2 text-sm" role="status" data-testid="chat-offline">{t('chat.offline')}</p>
	{/if}
	{#if failed}
		<div class="flex flex-col items-start gap-2 text-sm" role="alert" data-testid="chat-failed">
			<p>{t('chat.loadFailed')}</p>
			<Button variant="outline" size="sm" onclick={load}>{t('chat.retry')}</Button>
		</div>
	{:else if !data || !selected}
		<div class="skeleton-wait flex flex-col gap-2" role="status" aria-busy="true" data-testid="chat-loading">
			<span class="sr-only">{t('chat.loading')}</span>
			{#each [0, 1, 2] as i (i)}<div class="bg-muted h-14 rounded-xl motion-safe:animate-pulse"></div>{/each}
		</div>
	{:else}
		<div class={['bg-background overflow-hidden rounded-xl border', twoPane ? 'grid h-[min(46rem,calc(100dvh-23rem))] min-h-[22rem] grid-cols-[minmax(15rem,20rem)_1fr]' : '']}>
			{#if twoPane || !opened}
				<aside class={['flex min-h-0 flex-col gap-3 p-2', twoPane ? 'border-r' : 'overflow-y-auto']}>
					<div class={['flex flex-col gap-3', twoPane && 'chat-scroll min-h-0 flex-1 overflow-y-auto']} data-testid="chat-thread-scroll">
					<ChatThreadList threads={data.threads} selectedKey={selected.key} {filter} selfName={auth.user?.displayName} onfilter={(f) => (filter = f)} onpick={pick} />
					</div>
					<fieldset class="mt-auto shrink-0 flex flex-col gap-1 px-2.5 py-2 text-sm">
						<legend class="sr-only">{t('chat.prefs.group')}</legend>
						{#each switches as sw (sw.key)}
							<label class="flex items-start gap-2 py-1">
								<Checkbox checked={isOn(sw.key)} onchange={(e) => setSwitch(sw.key, e.currentTarget.checked)} data-testid={sw.id} />
								<span>{t(sw.label)}</span>
							</label>
						{/each}
						<p class="text-muted-foreground text-xs">{t('chat.prefs.hint')}</p>
					</fieldset>
				</aside>
			{/if}
			{#if twoPane || opened}
				<section class={[twoPane ? 'min-h-0' : 'bg-background fixed inset-0 z-40']} aria-label={t('chat.conversation', { title: selected.key === PROJECT_KEY ? t('chat.projectChat') : selected.title })}>
					{#key selected.key}
						<ChatConversation {project} thread={selected} role={data.role} {online} roleRequest={data.roleRequest ?? null} readerCount={data.readerCount ?? 0} onsent={refresh} onback={twoPane ? undefined : back} />
					{/key}
				</section>
			{/if}
		</div>
	{/if}
</div>

<style>
	/* Scroll hint: a soft shadow at the edge that still has more entries behind it (R2); gone when everything fits. */
	.chat-scroll {
		background:
			linear-gradient(var(--color-background) 30%, transparent) center top / 100% 2rem no-repeat local,
			linear-gradient(transparent, var(--color-background) 70%) center bottom / 100% 2rem no-repeat local,
			radial-gradient(farthest-side at 50% 0, color-mix(in oklab, var(--color-foreground) 22%, transparent), transparent) center top / 100% 0.6rem no-repeat scroll,
			radial-gradient(farthest-side at 50% 100%, color-mix(in oklab, var(--color-foreground) 22%, transparent), transparent) center bottom / 100% 0.6rem no-repeat scroll;
	}
</style>

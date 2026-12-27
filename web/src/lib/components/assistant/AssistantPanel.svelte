<script lang="ts">
	import LoadFailed from '#lib/components/app/LoadFailed.svelte';
	import LoadingPlaceholder from '#lib/components/LoadingPlaceholder.svelte';
	import { onMount, tick, untrack } from 'svelte';
	import { api, type AssistantChatStatus, type AssistantConversationSummary, type AssistantRouteName } from '#lib/api.js';
	import { cardDetail } from '#lib/cardDetail.svelte.js';
	import { t } from '#lib/i18n/index.js';
	import { startLiveRefresh } from '#lib/liveRefresh.js';
	import { runnerGap, contextKey, contextLine, deriveContext, panelView, type AssistantContext } from '#lib/sideAssistant.js';
	import { sideAssistant } from '#lib/sideAssistant.svelte.js';
	import { workspace } from '#lib/workspace.svelte.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import AssistantBlocked from './AssistantBlocked.svelte';
	import AssistantConversation from './AssistantConversation.svelte';
	import AssistantHistory from './AssistantHistory.svelte';
	import X from '@lucide/svelte/icons/x';

	/**
	 * Assistant column (concept 10.4): 380 px on the right from 1024px, full screen below (a tablet has no room for both). One column for the whole app.
	 * The server decides access and answers; this component only shows what the status and the conversation say.
	 */
	interface Props {
		/** Project of the open view, if any: the context of a new question. */
		currentProjectID: string | null;
		/** "Zum Projekt-Chat": the chat of that project, or the project list without a context. */
		onprojectchat: (projectID: string | null) => void;
	}
	let { currentProjectID, onprojectchat }: Props = $props();

	let status = $state<AssistantChatStatus | null>(null);
	let statusFailed = $state(false);
	let mode = $state<'chat' | 'history'>('chat');
	/** Conversation shown; null = new. `epoch` remounts the conversation when another one is chosen. */
	let conversationID = $state<string | null>(null);
	let epoch = $state(0);
	let conversations = $state<AssistantConversationSummary[] | null>(null);
	let historyFailed = $state(false);
	let deleteFailed = $state(false);
	let titleEl = $state<HTMLElement | null>(null);
	let started = $state(false);

	// ---- context: open card wins over the open project (concept 10.4) ---------------------------------------------------
	let card = $state<{ id: string; title: string; projectID: string | null } | null>(null);
	$effect(() => {
		const ref = cardDetail.ref;
		if (!ref || ref.type !== 'task') {
			card = null;
			return;
		}
		if (card?.id === ref.id) return;
		let live = true;
		api.getPlanning(ref.id).then((p) => live && (card = { id: ref.id, title: p.task.title, projectID: p.task.projectID ?? null })).catch(() => live && (card = null));
		return () => (live = false);
	});
	const project = $derived(workspace.projects.find((p) => p.id === currentProjectID) ?? null);
	const viewContext = $derived(deriveContext({ project: project ? { id: project.id, name: project.name } : null, card }));
	/** A context the person detached with × stays detached until the view changes. */
	let detachedKey = $state<string | null>(null);
	const context = $derived<AssistantContext>(detachedKey !== null && detachedKey === contextKey(viewContext) ? { kind: 'none' } : viewContext);
	const chip = $derived(contextLine(viewContext));
	const detached = $derived(detachedKey !== null && detachedKey === contextKey(viewContext));
	// Back to attached when the view changed.
	$effect(() => {
		if (detachedKey !== null && detachedKey !== contextKey(viewContext)) detachedKey = null;
	});

	// ---- status and conversations ----------------------------------------------------------------------------------------
	/** The API state depends on the project the question is about; the newest answer wins. */
	const statusProject = $derived(context.kind === 'none' ? null : context.projectID);
	let statusRun = 0;
	/** The way the person just tapped; it counts at once, even before the server has stored it. */
	let pendingRoute: AssistantRouteName | null = null;
	async function loadStatus() {
		const run = ++statusRun;
		try {
			const next = await api.assistantChatStatus(statusProject);
			// No runner answers: say whether one is paired but unfit (ECBA4F15). Without the list the plain text stays.
			const gap = next.available && !next.paired ? runnerGap(await api.listDevices().catch(() => [])) : null;
			if (run !== statusRun) return;
			status = { ...next, gap, ...(pendingRoute ? { route: pendingRoute } : {}) };
			statusFailed = false;
		} catch {
			if (!status) statusFailed = true;
		}
	}
	$effect(() => {
		void statusProject;
		untrack(() => {
			if (status) void loadStatus();
		});
	});
	let choosing = $state(false);
	let chooseFailed = $state(false);
	/** Only ever on the person's tap; the server stores it per account. */
	async function chooseRoute(route: AssistantRouteName) {
		choosing = true;
		chooseFailed = false;
		const previous = status?.route;
		pendingRoute = route;
		if (status) status = { ...status, route };
		try {
			await api.setAssistantRoute(route);
			pendingRoute = null;
			await loadStatus();
		} catch {
			pendingRoute = null;
			if (status) status = { ...status, route: previous };
			chooseFailed = true;
		} finally {
			choosing = false;
		}
	}
	async function loadConversations() {
		try {
			conversations = await api.assistantConversations();
			historyFailed = false;
		} catch {
			historyFailed = true;
		}
	}
	onMount(() => {
		// Opening continues the newest conversation (the list stays one tap away); only the very first call is empty.
		void loadStatus()
			.then(async () => {
				if (!status?.available) return;
				await loadConversations();
				const newest = conversations?.[0];
				if (newest && conversationID === null) {
					conversationID = newest.id;
					epoch++;
				}
			})
			.finally(() => (started = true));
		void tick().then(() => titleEl?.focus());
		return startLiveRefresh(async () => {
			await loadStatus();
			if (mode === 'history') await loadConversations();
		}, { allowInDialog: true });
	});

	const view = $derived(panelView(status));
	const emptyNew = $derived(conversationID === null);

	function newConversation() {
		conversationID = null;
		mode = 'chat';
		epoch++;
	}
	function openConversation(id: string) {
		conversationID = id;
		mode = 'chat';
		epoch++;
	}
	function showHistory() {
		mode = 'history';
		deleteFailed = false;
		void loadConversations();
	}
	async function remove(id: string) {
		deleteFailed = false;
		try {
			await api.deleteAssistantConversation(id);
			conversations = (conversations ?? []).filter((c) => c.id !== id);
			if (conversationID === id) {
				conversationID = null;
				epoch++;
			}
		} catch {
			deleteFailed = true;
		}
	}
	/** The conversation exists now (first question) or changed: remember it for "+ Neu" and refresh the list. */
	function changed(id: string) {
		conversationID = id;
		if (conversations) void loadConversations();
	}
	function toProjectChat() {
		const id = context.kind === 'none' ? currentProjectID : context.projectID;
		onprojectchat(id);
		// Phone: the chat is the screen behind the panel; desktop keeps the column.
		if (!window.matchMedia('(min-width: 1024px)').matches) sideAssistant.close();
	}
	function onkeydown(e: KeyboardEvent) {
		if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('[aria-modal="true"]')) {
			e.preventDefault(); // beside an open card, Escape closes only the assistant
			sideAssistant.close();
		}
	}
	/** At the end of <body> and marked, so the card window beside it does not make it inert (concept 10.4). */
	function besideCard(node: HTMLElement) {
		document.body.appendChild(node);
		return { destroy: () => node.remove() };
	}
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<aside
	use:besideCard
	data-beside-dialog
	class={['assistant-panel max-lg:bg-background fixed inset-0 flex flex-col pt-[var(--safe-top,0px)] lg:inset-y-2 lg:right-2 lg:left-auto lg:w-[372px] lg:overflow-hidden xl:inset-y-4 xl:right-4 xl:w-[364px]', cardDetail.visible ? 'z-[61]' : 'z-40']}
	aria-label={t('assistantChat.panelLabel')}
	data-testid="assistant-panel"
	{onkeydown}
>
	<header class="flex flex-wrap items-center gap-2 border-b px-3 py-2.5">
		{#if mode === 'history'}
			<Button variant="outline" size="sm" class="min-h-11 menu:min-h-8" data-testid="assistant-history-back" onclick={() => (mode = 'chat')}>{t('assistantChat.history.back')}</Button>
		{:else}
			<Button variant="outline" size="sm" class="min-h-11 lg:hidden" aria-label={t('assistantChat.backLabel')} data-testid="assistant-back" onclick={() => sideAssistant.close()}>{t('assistantChat.back')}</Button>
		{/if}
		{#if mode === 'history'}
			<span class="flex-1"></span>
		{:else}
			<h3 bind:this={titleEl} tabindex="-1" class="min-w-0 flex-1 text-lg font-medium outline-none" data-testid="assistant-title">{t('assistantChat.title')}</h3>
		{/if}
		{#if view === 'ready' && mode === 'chat'}
			<Button variant="outline" size="sm" class="min-h-11 menu:min-h-8" data-testid="assistant-history-open" onclick={showHistory}>{t('assistantChat.history')}</Button>
			{#if !emptyNew}<Button variant="outline" size="sm" class="min-h-11 menu:min-h-8" data-testid="assistant-new" onclick={newConversation}>{t('assistantChat.new')}</Button>{/if}
		{/if}
		<Button variant="outline" size="sm" class="hidden min-h-8 lg:inline-flex" aria-label={t('assistantChat.closeHint')} data-testid="assistant-close" onclick={() => sideAssistant.close()}>
			{t('assistantChat.close')}
		</Button>
	</header>

	{#if view === 'ready' && mode === 'chat'}
		<div class="flex flex-col gap-0.5 border-b px-3 py-2 text-xs" data-testid="assistant-context">
			<div class="flex flex-wrap items-center gap-1.5">
				<span class="label-mono">{t('assistantChat.context.label')}</span>
				{#if chip && !detached}
					<span class="surface-well inline-flex max-w-full items-center gap-1 rounded-tag pl-2.5 font-semibold" data-testid="assistant-context-chip">
						<span class="[overflow-wrap:anywhere]">{chip}</span>
						<Button
							variant="ghost"
							size="icon-xs"
							class="rounded-tag size-7 menu:size-6"
							aria-label={t('assistantChat.context.remove', { name: chip })}
							data-testid="assistant-context-remove"
							onclick={() => (detachedKey = contextKey(viewContext))}
						>
							<X class="size-3.5" aria-hidden="true" />
						</Button>
					</span>
				{:else}
					<span class="text-muted-foreground" data-testid="assistant-context-none">{t('assistantChat.context.none')}</span>
				{/if}
			</div>
			<p class="text-muted-foreground">{t('assistantChat.private')}</p>
		</div>
	{/if}

	{#if statusFailed && !status}
		<LoadFailed text={t('assistantChat.loadFailed')} onretry={loadStatus} testid="assistant-status-failed" />
	{:else if !status || !started}
		<LoadingPlaceholder label={t('assistantChat.loading')} testid="assistant-panel-loading" blocks={['col-span-2 h-10']} />
	{:else if view === 'blocked'}
		<AssistantBlocked {status} onprojectchat={toProjectChat} />
	{:else if mode === 'history'}
		<AssistantHistory
			{conversations}
			failed={historyFailed}
			activeID={conversationID}
			{deleteFailed}
			onopen={openConversation}
			ondelete={remove}
			onnew={newConversation}
			onreload={loadConversations}
		/>
	{:else}
		{#key epoch}
			<AssistantConversation {status} {context} {conversationID} onchanged={changed} onunavailable={loadStatus} onprojectchat={toProjectChat} onroute={chooseRoute} {choosing} {chooseFailed} />
		{/key}
	{/if}
</aside>

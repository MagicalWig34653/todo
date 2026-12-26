<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { api } from '#lib/api.js';
	import { audioUrl, mergePage, oldestFirst, speakerOf, type ChannelMessage } from '#lib/brainChannel.js';
	import { t } from '#lib/i18n/index.js';
	import { startLiveRefresh } from '#lib/liveRefresh.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import PageHeader from './app/PageHeader.svelte';
	import EmptyState from './app/EmptyState.svelte';
	import BrainAudio from './BrainAudio.svelte';
	import LoadingPlaceholder from './LoadingPlaceholder.svelte';
	import ReactionMarks from './card/ReactionMarks.svelte';
	import MessagesSquare from '@lucide/svelte/icons/messages-square';
	import { phoneEntry } from '#lib/phoneEntry.svelte.js';
	import { rememberView, seenView, viewStamp } from '#lib/viewCache.js';

	const seen = seenView<{ items: ChannelMessage[]; nextCursor?: string | null }>('brain');
	let items = $state<ChannelMessage[]>(seen?.items ?? []);
	let nextCursor = $state<string | null>(seen?.nextCursor ?? null);
	let loading = $state(!seen);
	let loadingOlder = $state(false);
	let failed = $state(false);
	let root = $state<HTMLElement>();
	let firstLoad = true;

	const messages = $derived(oldestFirst(items));

	// Conversation (cards C40D42B2, 18ADA170): the button, consent and screen live in the workspace (`PhoneEntryHost`); a finished
	// conversation leaves its summary here, so the list reloads.
	$effect(() => {
		if (phoneEntry.ended > 0) void load();
	});
	const stamp = (iso: string) =>
		new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));

	async function load() {
		const stamp = viewStamp();
		try {
			const page = await api.brainMessages();
			rememberView('brain', page, stamp);
			// The first answer replaces what was kept from the last visit, later ones are merged into the list.
			const wasEmpty = firstLoad || items.length === 0;
			items = wasEmpty ? mergePage([], page.items) : mergePage(items, page.items);
			if (wasEmpty) nextCursor = page.nextCursor ?? null;
			failed = false;
		} catch {
			failed = true;
		} finally {
			loading = false;
		}
		if (firstLoad && !failed) {
			firstLoad = false;
			await tick();
			toNewest();
		}
	}
	async function loadOlder() {
		if (!nextCursor || loadingOlder) return;
		loadingOlder = true;
		try {
			const page = await api.brainMessages(nextCursor);
			items = mergePage(items, page.items);
			nextCursor = page.nextCursor ?? null;
			failed = false;
		} catch {
			failed = true;
		} finally {
			loadingOlder = false;
		}
	}

	/** Newest message at the bottom: start there. */
	const toNewest = () => root?.querySelector('[data-testid="brain-message"]:last-child')?.scrollIntoView({ block: 'end' });
	onMount(() => {
		if (seen) toNewest();
		void load();
		const unsubscribe = startLiveRefresh(load);
		// `play` does not bubble: one recording at a time.
		const only = (e: Event) => root?.querySelectorAll('audio').forEach((a) => a !== e.target && !a.paused && a.pause());
		root?.addEventListener('play', only, true);
		return () => {
			unsubscribe();
			root?.removeEventListener('play', only, true);
		};
	});
</script>

<section bind:this={root} data-testid="brain-view" aria-labelledby="brain-heading">
	<PageHeader title={t('brain.title')} description={t('brain.hint')} testid="view-heading" />
	{#if loading}
		<LoadingPlaceholder label={t('common.loading')} testid="brain-loading" blocks={['col-span-2 h-16', 'col-span-2 h-16', 'col-span-2 h-16']} />
	{:else if failed && items.length === 0}
		<EmptyState title={t('brain.loadFailed')} icon={MessagesSquare}>
			<Button class="mt-2" variant="outline" onclick={load}>{t('brain.retry')}</Button>
		</EmptyState>
	{:else if items.length === 0}
		<div data-testid="brain-empty">
			<EmptyState title={t('brain.empty')} icon={MessagesSquare}><p>{t('brain.emptyHint')} {t('brain.emptyHintCall')}</p></EmptyState>
		</div>
	{:else}
		{#if nextCursor}
			<div class="mb-3 flex justify-center">
				<Button variant="outline" data-testid="brain-load-older" disabled={loadingOlder} onclick={loadOlder}>{t('brain.loadOlder')}</Button>
			</div>
		{/if}
		{#if failed}<p class="text-destructive mb-3 text-sm" role="alert">{t('brain.loadFailed')}</p>{/if}
		<ol class="flex flex-col gap-2.5" aria-label={t('brain.list')}>
			{#each messages as m (m.id)}
				{@const who = speakerOf(m)}
				{@const src = audioUrl(m)}
				<li
					class={[
						'flex max-w-[min(100%,40rem)] flex-col gap-1.5 rounded-2xl px-4 py-3 [overflow-wrap:anywhere]',
						who === 'you' && 'surface-well border-r-4 border-ui-accent self-end',
						who === 'brain' && 'surface-module self-start',
						who === 'status' && 'text-muted-foreground self-center border border-dashed text-[0.8125rem]'
					]}
					data-testid="brain-message"
					data-kind={m.kind}
					data-author={m.author}
				>
					<div class="text-muted-foreground flex flex-wrap items-baseline gap-x-2 text-[0.75rem]">
						<span class="font-mono font-semibold tracking-wide uppercase">{t(`brain.${who}`)}</span>
						{#if src}<span>{t('brain.voice')}</span>{/if}
						<time datetime={new Date(m.createdAt).toISOString()}>{stamp(m.createdAt)}</time>
					</div>
					{#if src}<BrainAudio {src} />{/if}
					{#if m.text}
						<p class="text-sm whitespace-pre-wrap" data-testid={src ? 'brain-transcript' : 'brain-text'}>{m.text}</p>
					{:else if src}
						<p class="text-muted-foreground text-[0.8125rem]" data-testid="brain-transcript">{t('brain.noTranscript')}</p>
					{/if}
					<ReactionMarks reactions={m.reactions} />
				</li>
			{/each}
		</ol>
	{/if}
</section>
